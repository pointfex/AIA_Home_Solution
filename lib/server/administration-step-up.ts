import "server-only";
import type {Prisma} from "@prisma/client";
import {symmetricDecrypt} from "better-auth/crypto";
import {primaryRole,requiresMfa,type AccessProfile,type RoleKind} from "@/lib/business/access";
import {authenticatorStep} from "@/lib/business/totp";
import {getAuth} from "./auth";
import {enforceRateLimit,HttpError,serializable} from "./security";

export const MFA_SETUP_PATH="/en/security/mfa-setup";

export async function verifyAndConsumeAdminTotp(
  tx:Prisma.TransactionClient,
  options:{
    userId:string;
    sessionId:string;
    expectedKind?:RoleKind;
    mfaCode:unknown;
    secretKey:Awaited<typeof getAuth extends ()=>infer A?A extends {$context:Promise<infer C>}?C extends {secretConfig:infer K}?Promise<K>:never:never:never>;
  },
){
  const current=await tx.session.findFirst({
    where:{id:options.sessionId,userId:options.userId,revokedAt:null,expiresAt:{gt:new Date()},user:{disabledAt:null}},
    select:{user:{select:{twoFactorEnabled:true,roles:{select:{role:{select:{kind:true}}}},twoFactors:{where:{verified:true},
      select:{id:true,secret:true,lastAdministrationStep:true}}}}},
  });
  if(!current)throw new HttpError(401,"AUTHENTICATION_REQUIRED");
  const liveKind=primaryRole(current.user.roles.map(({role})=>role.kind));
  if((options.expectedKind&&liveKind!==options.expectedKind)||!requiresMfa(liveKind)){
    throw new HttpError(403,"PERMISSION_DENIED");
  }
  const factor=current.user.twoFactors[0];
  if(!current.user.twoFactorEnabled||!factor)throw new HttpError(403,"ADMIN_MFA_SETUP_REQUIRED");
  if(process.env.AIA_MFA_ENABLED!=="true")throw new HttpError(403,"ADMIN_MFA_UNAVAILABLE");
  if(typeof options.mfaCode!=="string"||!/^\d{6}$/.test(options.mfaCode)){
    throw new HttpError(403,"ADMIN_MFA_CODE_REQUIRED");
  }
  let secret:string;
  try{secret=await symmetricDecrypt({key:options.secretKey,data:factor.secret});}
  catch{throw new HttpError(403,"ADMIN_MFA_UNAVAILABLE");}
  const step=authenticatorStep(secret,options.mfaCode);
  if(step===null)throw new HttpError(403,"ADMIN_MFA_CODE_INVALID");
  if(factor.lastAdministrationStep!==null&&step<=factor.lastAdministrationStep){
    throw new HttpError(403,"ADMIN_MFA_CODE_USED");
  }
  await tx.twoFactor.update({where:{id:factor.id},data:{lastAdministrationStep:step}});
}

export async function administrationMutation<T>(
  actor:AccessProfile,headers:Headers,raw:unknown,
  apply:(tx:Prisma.TransactionClient,body:Record<string,unknown>)=>Promise<T>,
){
  if(!raw||typeof raw!=="object"||Array.isArray(raw))throw new HttpError(400,"INVALID_JSON");
  if(!actor.kind||!requiresMfa(actor.kind))throw new HttpError(403,"PERMISSION_DENIED");
  const {mfaCode,...body}=raw as Record<string,unknown>;
  const auth=getAuth();
  const session=await auth.api.getSession({headers,query:{disableCookieCache:true}});
  if(!session||session.user.id!==actor.id)throw new HttpError(401,"AUTHENTICATION_REQUIRED");
  const secretKey=(await auth.$context).secretConfig;
  await serializable(tx=>enforceRateLimit(tx,`administration-step-up:${actor.id}`,10,5*60_000));

  return serializable(async tx=>{
    // Serialize with role changes, phone binding, password changes, and invitation redemption.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(32751, 1)`;
    await verifyAndConsumeAdminTotp(tx,{
      userId:actor.id,sessionId:session.session.id,expectedKind:actor.kind,mfaCode,secretKey,
    });
    return apply(tx,body);
  });
}
