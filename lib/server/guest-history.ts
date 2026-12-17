import 'server-only';
import {canRecoverGuestRequest} from '@/lib/business/guest-receipts';
import {internalEmailSuffix} from '@/lib/business/auth-identity.mjs';
import {serializable,audit,HttpError,enforceRateLimit} from './security';

// A signed browser receipt proves the submission; a contact match alone grants nothing.
export async function recoverGuestHistory(userId:string,receiptHash:string|null,manualReference?:string){
 if(manualReference)await serializable(tx=>enforceRateLimit(tx,'recover-history:'+userId,10,15*60_000));
 return serializable(async tx=>{
  const user=await tx.user.findUnique({where:{id:userId},select:{id:true,email:true,emailVerified:true,phone:true,displayName:true,disabledAt:true,roles:{select:{role:{select:{kind:true}}}},contacts:{where:{revokedAt:null},select:{kind:true,normalized:true}}}});
  if(!user||user.disabledAt||!user.roles.length||user.roles.some(r=>r.role.kind!=='CUSTOMER'))throw new HttpError(403,'CUSTOMER_ACCOUNT_REQUIRED');
  if(!receiptHash&&!manualReference)return {linked:0};
  const customer=await tx.customer.findUnique({where:{userId},select:{id:true,archivedAt:true}});
  if(customer?.archivedAt)throw new HttpError(409,'CUSTOMER_ARCHIVED');
  const requests=await tx.customerRequest.findMany({where:{OR:[...(receiptHash?[{contactSnapshot:{path:['guestReceiptHash'],equals:receiptHash}}]:[]),...(manualReference?[{reference:manualReference}]:[])],archivedAt:null},include:{customer:{select:{userId:true,archivedAt:true}}}});
  let targetId=customer?.id,linked=0,manualFound=false;
  for(const row of requests){
   if(!canRecoverGuestRequest(user,row,receiptHash,manualReference))continue;
   if(row.reference===manualReference)manualFound=true;
   if(row.customerId===targetId)continue;
   if(!targetId){const created=await tx.customer.create({data:{userId,name:user.displayName,email:user.email.endsWith(internalEmailSuffix)?null:user.email,phone:user.phone}});targetId=created.id;}
   const changed=await tx.customerRequest.updateMany({where:{id:row.id,customerId:row.customerId,archivedAt:null},data:{customerId:targetId}});
   if(changed.count){linked++;await audit(tx,userId,'customer.request.recover','CustomerRequest',row.id,{source:receiptHash&&(row.contactSnapshot as {guestReceiptHash?:string}).guestReceiptHash===receiptHash?'browser_receipt':'verified_contact_and_reference',previousCustomerId:row.customerId});}
  }
  if(manualReference&&!manualFound)throw new HttpError(422,'REQUEST_RECOVERY_UNAVAILABLE');
  return {linked};
 });
}
