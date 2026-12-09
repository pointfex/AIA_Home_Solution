import {verifyPassword} from "@/lib/server/auth-password";
import {z} from "zod";
import {requiresMfa} from "@/lib/business/access";
import {getAuth} from "@/lib/server/auth";
import {prisma} from "@/lib/prisma";
import {MFA_SETUP_PATH,verifyAndConsumeAdminTotp} from "@/lib/server/administration-step-up";
import {audit,currentIdentity,jsonBody,requireOrigin,HttpError,serializable,enforceRateLimit} from "@/lib/server/security";
export async function POST(request:Request){
 const headers={"Cache-Control":"private, no-store"};
 try{
  requireOrigin(request);
  const input=z.object({password:z.string().min(12).max(128).optional(),code:z.string().regex(/^\d{6}$/)}).strict().parse(await jsonBody(request));
  const identity=await currentIdentity(request.headers);
  if(!identity)throw new HttpError(401,"AUTHENTICATION_REQUIRED");
  if(!requiresMfa(identity.kind))throw new HttpError(403,"PERMISSION_DENIED");
  if(!identity.enrolled)throw new HttpError(403,"ADMIN_MFA_SETUP_REQUIRED");
  await serializable(tx=>enforceRateLimit(tx,`reauth:${identity.id}`,5,900000,"TRY_AGAIN_LATER"));
  const account=await prisma.account.findUnique({where:{providerId_accountId:{providerId:"credential",accountId:identity.id}}});
  if(account?.password){
   if(!input.password||!await verifyPassword({hash:account.password,password:input.password}))throw new HttpError(403,"VERIFICATION_FAILED");
  }
  const secretKey=(await getAuth().$context).secretConfig;
  await serializable(async tx=>{
   await tx.$executeRaw`SELECT pg_advisory_xact_lock(32751, 1)`;
   await verifyAndConsumeAdminTotp(tx,{
    userId:identity.id,sessionId:identity.sessionId,expectedKind:identity.kind,mfaCode:input.code,secretKey,
   });
   await tx.verification.deleteMany({where:{identifier:`aia-sensitive:${identity.sessionId}`}});
   await tx.verification.create({data:{identifier:`aia-sensitive:${identity.sessionId}`,value:identity.id,expiresAt:new Date(Date.now()+300000)}});
   await audit(tx,identity.id,"auth.sensitive.reauthenticated","Session",identity.sessionId,{});
  });
  return Response.json({verified:true},{headers});
 }catch(error){
  return Response.json({
   error:error instanceof HttpError?error.code:"VERIFICATION_FAILED",
   ...(error instanceof HttpError&&error.code==="ADMIN_MFA_SETUP_REQUIRED"?{redirectTo:MFA_SETUP_PATH}:{}),
  },{status:error instanceof HttpError?error.status:403,headers});
 }
}
