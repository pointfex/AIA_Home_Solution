import 'server-only';
import {readSession} from './security';
import {prisma} from '@/lib/prisma';
export async function sensitiveSession(headers:Headers){
 const session=await readSession(headers);if(!session)return false;
 const user=await prisma.user.findUnique({where:{id:session.user.id},select:{disabledAt:true}});
 if(!user||user.disabledAt)return false;
 return !!await prisma.verification.findFirst({where:{identifier:`aia-sensitive:${session.session.id}`,value:session.user.id,expiresAt:{gt:new Date()}}});
}
