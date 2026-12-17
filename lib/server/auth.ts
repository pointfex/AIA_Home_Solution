import "server-only";
import {twoFactor} from "better-auth/plugins";
import {createAuthMiddleware} from "better-auth/api";
import {betterAuth} from "better-auth";
import {prismaAdapter} from "@better-auth/prisma-adapter";
import {prisma} from "@/lib/prisma";
import {googleAvatarUrl} from "@/lib/business/administration-avatar";
import {authConfiguration} from "./config";
import {hashPassword,verifyPassword} from "./auth-password";
import {generateRecoveryCodes,readRecoveryDigests,storeRecoveryCodes} from "./auth-recovery";

export function googleConfigured() {
  return Boolean(process.env.GOOGLE_CLIENT_ID&&process.env.GOOGLE_CLIENT_SECRET);
}
function stepUpTwoFactor() {
  const plugin=twoFactor({
    issuer:"AIA Home Solutions BD",skipVerificationOnEnable:false,allowPasswordless:true,
    trustDeviceMaxAge:0,accountLockout:{enabled:true,maxFailedAttempts:5,durationSeconds:900},
    backupCodeOptions:{customBackupCodesGenerate:generateRecoveryCodes,storeBackupCodes:{encrypt:async json=>storeRecoveryCodes(json),decrypt:readRecoveryDigests}},
  });
  // Do not interrupt sign-in with a login-time 2FA redirect; MFA is enforced per Administration/Security action.
  return {...plugin,shouldRequireTwoFactor:async()=>false,hooks:{}};
}
function createAuth() {
  const config=authConfiguration();
  const origin=new URL(config.baseURL);
  const localHttp=origin.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(origin.hostname);
  if(origin.protocol!=="https:"&&!localHttp)throw new Error("HTTPS_REQUIRED");
  return betterAuth({
    ...config,
    appName:"AIA Home Solutions BD",
    logger:{disabled:true},
    plugins:process.env.AIA_MFA_ENABLED==="true"?[stepUpTwoFactor()]:[],
    hooks:{after:createAuthMiddleware(async ctx=>{
      if(['/sign-in/email','/sign-out','/change-password','/two-factor/enable','/two-factor/generate-backup-codes'].includes(ctx.path)){
        const result=ctx.context.returned as {user?:{id:string};code?:string;body?:{code?:string}}|undefined;
        const failed=Boolean(result instanceof Error||result?.code||result?.body?.code);
        await prisma.auditLog.create({data:{actorId:result?.user?.id||ctx.context.session?.user.id||null,action:`auth.${ctx.path.slice(1).replaceAll('/','.')}`,entityType:'Authentication',entityId:'event',metadata:{failed}}});
      }
      if(!["/two-factor/verify-totp","/two-factor/verify-backup-code"].includes(ctx.path))return;
      const result=ctx.context.returned as {token?:string;user?:{id:string}}|undefined;
      const token=ctx.context.newSession?.session.token||result?.token;
      const userId=ctx.context.newSession?.user.id||result?.user?.id;
      if(!token||!userId)return;
      const session=await prisma.session.findUnique({where:{token},include:{user:{select:{twoFactorEnabled:true,disabledAt:true,twoFactors:{where:{verified:true},select:{id:true},take:1}}}}});
      if(!session||session.userId!==userId||session.user.disabledAt||!session.user.twoFactorEnabled||!session.user.twoFactors.length)return;
      await Promise.all([
        prisma.$transaction([
          prisma.verification.deleteMany({where:{identifier:`aia-mfa:${session.id}`}}),
          prisma.verification.create({data:{identifier:`aia-mfa:${session.id}`,value:session.userId,expiresAt:session.expiresAt}}),
        ]),
        prisma.auditLog.create({data:{actorId:session.userId,action:"auth.mfa.verified",entityType:"Session",entityId:session.id,metadata:{method:ctx.path.endsWith("verify-totp")?"TOTP":"RECOVERY_CODE"}}}),
      ]);
    })},
    database:prismaAdapter(prisma,{provider:"postgresql",transaction:true}),
    trustedOrigins:[config.baseURL],
    user:{fields:{name:"displayName"}},
    emailAndPassword:{enabled:true,disableSignUp:true,minPasswordLength:8,maxPasswordLength:128,revokeSessionsOnPasswordReset:true,password:{hash:hashPassword,verify:verifyPassword}},
    socialProviders:googleConfigured()?{google:{
      clientId:process.env.GOOGLE_CLIENT_ID!,clientSecret:process.env.GOOGLE_CLIENT_SECRET!,
      prompt:"select_account",
      overrideUserInfoOnSignIn:true,
      mapProfileToUser:profile=>({image:googleAvatarUrl(profile.picture)??undefined}),
    }}:{},
    account:{accountLinking:{enabled:false},encryptOAuthTokens:true},
    onAPIError:{errorURL:`${config.baseURL}/login?oauth=failed`},
    session:{freshAge:300,expiresIn:60*60*12,updateAge:60*30,cookieCache:{enabled:false}},
    rateLimit:{enabled:true,storage:"database",window:60,max:30,customRules:{"/sign-in/email":{window:60,max:5}}},
    advanced:{useSecureCookies:!localHttp,defaultCookieAttributes:{httpOnly:true,sameSite:"lax"},ipAddress:{ipAddressHeaders:process.env.AIA_TRUSTED_IP_HEADER?[process.env.AIA_TRUSTED_IP_HEADER]:[]}},
    databaseHooks:{
      user:{update:{before:async(data,ctx)=>{
        if(ctx?.path!=="/callback/:id"||ctx.params?.id!=="google"||!Object.hasOwn(data,"image"))return;
        // Sync the picture without importing profile changes into the local identity.
        return {data:{name:undefined,email:undefined,emailVerified:undefined,image:googleAvatarUrl(data.image)}};
      }}},
      session:{create:{before:async session=>{
      const user=await prisma.user.findUnique({where:{id:session.userId},select:{disabledAt:true}});
      if(!user||user.disabledAt)return false;
      return {data:session};
    }}}},
  });
}

let instance:ReturnType<typeof createAuth>|undefined;
export function getAuth(){return instance??=createAuth();}
