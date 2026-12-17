import 'server-only';
import type {Prisma} from '@prisma/client';
import type {AccessProfile} from '@/lib/business/access';
import {audit} from './security';

// Complete in the work transaction; cancelled/closed requests and duplicate events stay unchanged.
export async function completeRequestAfterWork(tx:Prisma.TransactionClient,actor:AccessProfile,requestId:string|null,source:{kind:'VISIT'|'DELIVERY';id:string;saleId?:string}){
 if(!requestId)return;
 const changed=await tx.customerRequest.updateMany({where:{id:requestId,archivedAt:null,status:{notIn:['COMPLETED','CANCELLED']}},data:{status:'COMPLETED',updatedAt:new Date()}});
 if(!changed.count)return;
 const event=await audit(tx,actor.id,'request.work.completed','CustomerRequest',requestId,{source});
 await tx.requestStatusEvent.create({data:{requestId,status:'COMPLETED',auditId:event.id}});
}
