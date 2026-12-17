import {createHmac} from "node:crypto";
import {Prisma} from "@prisma/client";
import {z,ZodError} from "zod";
import {getAuth,googleConfigured} from "@/lib/server/auth";
import {authConfiguration,businessEnabled} from "@/lib/server/config";
import {hashPassword,verifyPassword} from "@/lib/server/auth-password";
import {recoveryDigest} from "@/lib/server/auth-recovery";
import {MFA_SETUP_PATH,verifyAndConsumeAdminTotp} from "@/lib/server/administration-step-up";
import {sensitiveSession} from "@/lib/server/sensitive-session";
import {audit,currentIdentity,enforceRateLimit,HttpError,jsonBody,limitPublicRequest,requireOrigin,serializable,trustedClientIp} from "@/lib/server/security";
import {
  EMAIL_MAX,
  FULL_NAME_MAX,
  internalEmailSuffix,
  normalizePhone,
  PASSWORD_MAX,
  PASSWORD_MIN,
  passwordMatchesIdentity,
  validateFullName,
  validateOptionalEmail,
  validateStrongPassword,
} from "@/lib/business/auth-identity.mjs";
import {primaryRole,requiresMfa} from "@/lib/business/access";
import {prisma} from "@/lib/prisma";

const getPaths=new Set(["/get-session","/list-sessions","/callback/google"]);
const postPaths=new Set(["/sign-in/email","/sign-in/social","/register","/bind-phone","/sign-out","/revoke-session","/revoke-other-sessions","/revoke-sessions","/change-password","/two-factor/enable","/two-factor/verify-totp","/two-factor/verify-backup-code","/two-factor/generate-backup-codes"]);
const privateHeaders={"Cache-Control":"private, no-store"};
const password=z.string().min(PASSWORD_MIN).max(128);
const fullName=z.string().max(160).transform((value,ctx)=>{
  const checked=validateFullName(value);
  if(checked.ok)return checked.value;
  ctx.addIssue({code:"custom",message:checked.error});
  return z.NEVER;
});
const strongPassword=z.string().max(PASSWORD_MAX).transform((value,ctx)=>{
  const checked=validateStrongPassword(value);
  if(checked.ok)return checked.value;
  ctx.addIssue({code:"custom",message:checked.error});
  return z.NEVER;
});
const email=z.string().max(EMAIL_MAX).transform((value,ctx)=>{
  const checked=validateOptionalEmail(value);
  if(checked.ok&&checked.value)return checked.value;
  ctx.addIssue({code:"custom",message:checked.ok?"Enter a valid email address.":checked.error});
  return z.NEVER;
});
const phone=z.string().max(40).transform((value,ctx)=>{
  const normalized=normalizePhone(value);
  if(normalized)return normalized;
  ctx.addIssue({code:"custom",message:"Enter a valid Bangladesh (01XXXXXXXXX / +8801XXXXXXXXX) or international phone number."});
  return z.NEVER;
});
const registration=z.object({name:fullName.refine(value=>value.length<=FULL_NAME_MAX),phone,password:strongPassword,email}).strict().superRefine((input,ctx)=>{
  if(passwordMatchesIdentity(input.password,input))ctx.addIssue({code:"custom",path:["password"],message:"Password must be different from your name, phone number, and email address."});
});
const login=z.object({email:z.string().trim().min(1,"Enter your phone number or email.").max(EMAIL_MAX),password:z.string().min(1,"Enter your password.").max(128),rememberMe:z.boolean().optional()}).strict();
const otp=z.object({code:z.string().regex(/^\d{6}$/),trustDevice:z.literal(false).optional()}).strict();
const recovery=z.object({code:z.string().trim().regex(/^[a-zA-Z0-9-]{8,64}$/),trustDevice:z.literal(false).optional()}).strict();
const enrollment=z.object({password:password.optional(),method:z.literal("totp").optional()}).strict();
const basePasswordChange=z.object({
  currentPassword:z.string().min(1).max(128),
  newPassword:password,
  revokeOtherSessions:z.boolean().optional(),
}).strict();

async function limit(request:Request,operation:string,identity=trustedClientIp(request)){
  const key=createHmac("sha256",authConfiguration().secret).update(identity).digest("hex");
  await serializable(tx=>enforceRateLimit(tx,`auth:${operation}:${key}`,10,15*60*1000));
}

async function register(raw:unknown){
  const input=registration.parse(raw);
  const credential=await hashPassword(input.password);
  const address=input.email;
  await serializable(async tx=>{
    const existingPhone=await tx.user.findUnique({where:{phone:input.phone},select:{id:true}});
    if(existingPhone)throw new HttpError(409,"IDENTITY_UNAVAILABLE");
    const existingEmail=await tx.user.findFirst({where:{email:{equals:address,mode:"insensitive"}},select:{id:true}});
    if(existingEmail)throw new HttpError(409,"IDENTITY_UNAVAILABLE");
    const role=await tx.role.upsert({where:{name:"Customer"},create:{name:"Customer",kind:"CUSTOMER"},update:{}});
    if(role.kind!=="CUSTOMER")throw new HttpError(503,"REGISTRATION_UNAVAILABLE");
    const user=await tx.user.create({data:{
      displayName:input.name,phone:input.phone,email:address,
      roles:{create:{roleId:role.id}},
      customer:{create:{name:input.name,email:address,phone:input.phone}},
    }});
    await tx.account.create({data:{providerId:"credential",accountId:user.id,userId:user.id,password:credential}});
  }).catch(error=>{
    const target=error instanceof Prisma.PrismaClientKnownRequestError&&error.code==="P2002"?error.meta?.target:undefined;
    if(Array.isArray(target)&&target.some(field=>field==="phone"||field==="email"))throw new HttpError(409,"IDENTITY_UNAVAILABLE");
    throw error;
  });
  return Response.json({registered:true},{status:201,headers:privateHeaders});
}

async function bindPhone(request:Request,raw:unknown){
  const user=await currentIdentity(request.headers);
  if(!user)throw new HttpError(401,"AUTHENTICATION_REQUIRED");
  const input=z.object({phone}).strict().parse(raw);
  await limit(request,"bind-phone",user.id);
  await serializable(async tx=>{
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(32751, 1)`;
    const changed=await tx.user.updateMany({where:{id:user.id,phone:null,disabledAt:null},data:{phone:input.phone}});
    if(!changed.count)throw new HttpError(409,"PHONE_ALREADY_BOUND");
    const row=await tx.user.findUniqueOrThrow({where:{id:user.id},select:{
      email:true,displayName:true,roles:{select:{role:{select:{kind:true}}}},
    }});
    if(primaryRole(row.roles.map(assignment=>assignment.role.kind))==="CUSTOMER"){
      if(!row.roles.length){
        const role=await tx.role.upsert({where:{name:"Customer"},create:{name:"Customer",kind:"CUSTOMER"},update:{}});
        if(role.kind!=="CUSTOMER")throw new HttpError(503,"REGISTRATION_UNAVAILABLE");
        await tx.roleAssignment.create({data:{userId:user.id,roleId:role.id}});
      }
      await tx.customer.upsert({where:{userId:user.id},update:{phone:input.phone},create:{
        userId:user.id,name:row.displayName,email:row.email.endsWith(internalEmailSuffix)?null:row.email,phone:input.phone,
      }});
    }
  });
  return Response.json({bound:true},{headers:privateHeaders});
}

async function changeOwnPassword(request:Request,raw:unknown){
  const user=await currentIdentity(request.headers);
  if(!user)throw new HttpError(401,"AUTHENTICATION_REQUIRED");
  await limit(request,"change-password",user.id);
  if(!raw||typeof raw!=="object"||Array.isArray(raw))throw new HttpError(400,"INVALID_JSON");

  const adminMfa=requiresMfa(user.kind);
  if(adminMfa&&!user.enrolled)throw new HttpError(403,"ADMIN_MFA_SETUP_REQUIRED");
  const {mfaCode,...rest}=raw as Record<string,unknown>;
  if(adminMfa){
    if(typeof mfaCode!=="string"||!/^\d{6}$/.test(mfaCode))throw new HttpError(403,"ADMIN_MFA_CODE_REQUIRED");
  }else if(mfaCode!==undefined){
    throw new HttpError(422,"INVALID_INPUT");
  }
  const input=basePasswordChange.parse(rest);

  const account=await prisma.account.findUnique({
    where:{providerId_accountId:{providerId:"credential",accountId:user.id}},
    select:{id:true,password:true},
  });
  if(!account?.password)throw new HttpError(400,"CREDENTIAL_ACCOUNT_NOT_FOUND");
  if(!await verifyPassword({hash:account.password,password:input.currentPassword})){
    await prisma.auditLog.create({
      data:{actorId:user.id,action:"auth.change-password",entityType:"Authentication",entityId:user.id,metadata:{failed:true}},
    });
    throw new HttpError(403,"INVALID_PASSWORD");
  }

  const nextHash=await hashPassword(input.newPassword);
  const secretKey=adminMfa?(await getAuth().$context).secretConfig:null;

  await serializable(async tx=>{
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(32751, 1)`;
    const liveSession=await tx.session.findFirst({
      where:{id:user.sessionId,userId:user.id,revokedAt:null,expiresAt:{gt:new Date()},user:{disabledAt:null}},
      select:{user:{select:{roles:{select:{role:{select:{kind:true}}}}}}},
    });
    if(!liveSession)throw new HttpError(401,"AUTHENTICATION_REQUIRED");
    const liveKind=primaryRole(liveSession.user.roles.map(({role})=>role.kind));
    if(requiresMfa(liveKind)){
      const key=secretKey??(await getAuth().$context).secretConfig;
      await verifyAndConsumeAdminTotp(tx,{
        userId:user.id,sessionId:user.sessionId,expectedKind:liveKind,mfaCode,secretKey:key,
      });
    }
    const updated=await tx.account.updateMany({
      where:{id:account.id,userId:user.id,password:account.password},
      data:{password:nextHash},
    });
    if(!updated.count)throw new HttpError(409,"CREDENTIAL_CHANGED_RETRY");
    await tx.session.deleteMany({where:{userId:user.id,id:{not:user.sessionId}}});
    await tx.verification.deleteMany({
      where:{value:user.id,identifier:{startsWith:"aia-sensitive:",not:`aia-sensitive:${user.sessionId}`}},
    });
    await audit(tx,user.id,"auth.change-password","Authentication",user.id,{failed:false,otherSessionsRevoked:true});
  });
  return Response.json({status:true},{headers:privateHeaders});
}

async function handle(request:Request) {
  if(!businessEnabled())return Response.json({error:"AUTHENTICATION_NOT_CONFIGURED"},{status:503,headers:privateHeaders});
  try {
    const path=new URL(request.url).pathname.replace(/^\/api\/auth/,"");
    if(!(request.method==="GET"?getPaths:postPaths).has(path))throw new HttpError(404,"ACCOUNT_ACTION_UNAVAILABLE");
    if((path==="/sign-in/social"||path==="/callback/google")&&!googleConfigured())throw new HttpError(404,"GOOGLE_UNAVAILABLE");
    if(path==="/two-factor/generate-backup-codes"&&!await sensitiveSession(request.headers))throw new HttpError(403,"RECENT_PASSWORD_AND_MFA_REQUIRED");
    if(request.method==="POST"){
      requireOrigin(request);
      if(path==="/register")await limitPublicRequest(request,"register",10);
      if(path==="/sign-in/email"||path==="/sign-in/social")await limitPublicRequest(request,"sign-in",20);
      const raw=await jsonBody(request);
      if(path==="/register")return await register(raw);
      if(path==="/bind-phone")return await bindPhone(request,raw);
      if(path==="/change-password")return await changeOwnPassword(request,raw);
      let body:unknown=raw;
      if(path==="/sign-out"||path==="/revoke-sessions"||path==="/revoke-other-sessions")body=z.object({}).strict().parse(raw);
      if(path==="/revoke-session")body=z.object({token:z.string().min(1).max(512)}).strict().parse(raw);
      if(path==="/sign-in/email"){
        const input=login.parse(raw);
        const normalized=normalizePhone(input.email);
        const matched=normalized
          ? await prisma.user.findUnique({where:{phone:normalized},select:{email:true,disabledAt:true}})
          : await prisma.user.findFirst({where:{email:{equals:email.parse(input.email),mode:"insensitive"}},select:{email:true,disabledAt:true}});
        body={...input,email:matched&&!matched.disabledAt?matched.email:"unknown"+internalEmailSuffix};
      }
      if(path==="/sign-in/social"){
        z.object({provider:z.literal("google")}).strict().parse(raw);
        body={provider:"google",callbackURL:"/login",errorCallbackURL:"/login?oauth=failed"};
      }
      if(path==="/two-factor/enable"){
        const user=await currentIdentity(request.headers);
        if(!user?.phone||!requiresMfa(user.kind))throw new HttpError(403,"AUTHENTICATOR_REQUIRED");
        if(user.enrolled)throw new HttpError(403,"TOTP_ALREADY_ENABLED");
        await limit(request,"enroll",user.id);
        body=enrollment.parse(raw);
      }
      if(path==="/two-factor/verify-totp"||path==="/two-factor/verify-backup-code"){
        const verifyBackup=path.endsWith("verify-backup-code");
        const verification=verifyBackup?recovery.parse(raw):otp.parse(raw);
        const user=await currentIdentity(request.headers);
        if(user){
          if(!requiresMfa(user.kind))throw new HttpError(403,"AUTHENTICATOR_NOT_REQUIRED");
          if(verifyBackup&&!user.enrolled)throw new HttpError(403,"TOTP_NOT_ENABLED");
          await limit(request,"verify",user.id);
        }
        body=verifyBackup?{code:recoveryDigest(verification.code)}:verification;
      }
      if(path==="/two-factor/generate-backup-codes")body=z.object({password:password.optional()}).strict().parse(raw);
      const headers=new Headers(request.headers);
      headers.delete("content-length");
      request=new Request(request.url,{method:request.method,headers,body:JSON.stringify(body)});
    }
    const response=await getAuth().handler(request);
    const headers=new Headers(response.headers);
    headers.set("Cache-Control","private, no-store");
    if(response.status>=300&&response.status<400)return new Response(null,{status:response.status,headers});
    if(response.body&&headers.get("content-type")?.includes("application/json")){
      const data=await response.json();
      if(data&&typeof data==="object"){
        delete data.token;
        if(data.session)delete data.session.token;
        if(data.user){delete data.user.email;delete data.user.emailVerified;}
        if(Array.isArray(data))for(const session of data)delete session.token;
        if(!response.ok&&!data.error&&typeof data.code==="string"){
          data.error=data.code;
        }
      }
      headers.delete("content-length");
      return new Response(JSON.stringify(data),{status:response.status,headers});
    }
    return new Response(response.body,{status:response.status,headers});
  }catch(error){
    const duplicate=error instanceof Prisma.PrismaClientKnownRequestError&&error.code==="P2002";
    const status=error instanceof HttpError?error.status:error instanceof ZodError?422:duplicate?409:503;
    const code=error instanceof HttpError?error.code:error instanceof ZodError?"INVALID_INPUT":duplicate?"IDENTITY_UNAVAILABLE":"AUTHENTICATION_UNAVAILABLE";
    const message=error instanceof ZodError?error.issues[0]?.message:undefined;
    return Response.json({
      error:code,
      ...(message?{message}:{}),
      ...(error instanceof HttpError&&error.code==="ADMIN_MFA_SETUP_REQUIRED"?{redirectTo:MFA_SETUP_PATH}:{}),
    },{status,headers:privateHeaders});
  }
}
export const GET=handle;
export const POST=handle;
