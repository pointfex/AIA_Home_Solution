import {verifyPassword} from 'better-auth/crypto';
import {z} from 'zod';
import {getAuth} from '@/lib/server/auth';
import {prisma} from '@/lib/prisma';
import {jsonBody,requireOrigin,HttpError,serializable,enforceRateLimit} from '@/lib/server/security';
export async function POST(request:Request){
 const headers={'Cache-Control':'private, no-store'};
 try{
  requireOrigin(request);const input=z.object({password:z.string().min(12).max(128),code:z.string().regex(/^\d{6}$/)}).strict().parse(await jsonBody(request));
  const session=await getAuth().api.getSession({headers:request.headers,query:{disableCookieCache:true}});if(!session)throw new HttpError(401,'AUTHENTICATION_REQUIRED');
  const user=await prisma.user.findUnique({where:{id:session.user.id},select:{disabledAt:true}});
  if(!user||user.disabledAt)throw new HttpError(403,'ACCOUNT_SUSPENDED');
  await serializable(tx=>enforceRateLimit(tx,`reauth:${session.user.id}`,5,900000,'TRY_AGAIN_LATER'));
  const account=await prisma.account.findUnique({where:{providerId_accountId:{providerId:'credential',accountId:session.user.id}}});
  if(!account?.password||!await verifyPassword({hash:account.password,password:input.password}))throw new HttpError(403,'VERIFICATION_FAILED');
  const forwarded=new Headers(request.headers);forwarded.delete('content-length');
  const result=await getAuth().handler(new Request(new URL('/api/auth/two-factor/verify-totp',request.url),{method:'POST',headers:forwarded,body:JSON.stringify({code:input.code,trustDevice:false})}));
  if(!result.ok)throw new HttpError(403,'VERIFICATION_FAILED');
  await prisma.verification.deleteMany({where:{identifier:`aia-sensitive:${session.session.id}`}});
  await prisma.verification.create({data:{identifier:`aia-sensitive:${session.session.id}`,value:session.user.id,expiresAt:new Date(Date.now()+300000)}});
  await prisma.auditLog.create({data:{actorId:session.user.id,action:'auth.sensitive.reauthenticated',entityType:'Session',entityId:session.session.id,metadata:{}}});
  return Response.json({verified:true},{headers});
 }catch(error){return Response.json({error:error instanceof HttpError?error.code:'VERIFICATION_FAILED'},{status:error instanceof HttpError?error.status:403,headers});}
}
