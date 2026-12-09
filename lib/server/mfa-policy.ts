import 'server-only';
import {prisma} from '@/lib/prisma';
export async function mfaProof(sessionId:string,userId:string,recent=false){
 if(process.env.AIA_MFA_ENABLED!=='true')return false;
 const enrolled=await prisma.twoFactor.findFirst({where:{userId,verified:true,user:{twoFactorEnabled:true}},select:{id:true}});
 if(!enrolled)return false;
 const proof=await prisma.verification.findFirst({where:{identifier:`aia-mfa:${sessionId}`,value:userId,expiresAt:{gt:new Date()}},orderBy:{updatedAt:'desc'}});
 return !!proof&&(!recent||Date.now()-proof.updatedAt.getTime()<5*60*1000);
}
