import "server-only";
import {createHash,createHmac,randomUUID} from "node:crypto";
import {effectiveScopes,hasAccess} from '@/lib/business/access';
import {hasRequestStock,syncAvailabilityWithStock,type AvailabilityStatus} from "@/lib/business/policy";
import {inquiryInput} from "@/lib/business/validation";
import {validPreferredDate} from "@/lib/request-validation";
import {serializable,HttpError,audit,trustedClientIp,enforceRateLimit} from "./security";
import {authConfiguration} from "./config";
import {getAuth} from './auth';
import {prisma} from '@/lib/prisma';
export async function submitInquiry(request:Request,raw:unknown,guestReceiptHash?:string) {
  const input=inquiryInput.parse(raw);
  if(input.preferredDate&&!validPreferredDate(input.preferredDate))throw new HttpError(422,"INVALID_PREFERRED_DATE");
  const secret=authConfiguration().secret;
  const client=trustedClientIp(request);
  const key="inquiry:"+createHmac("sha256",secret).update(client).digest("hex");
  const hash=createHash("sha256").update(JSON.stringify(input)).digest("hex");
  const session=await getAuth().api.getSession({headers:request.headers,query:{disableCookieCache:true}});
  const member=session?await prisma.user.findUnique({where:{id:session.user.id},include:{roles:{include:{role:true}}}}):null;
  const isCustomerAccount=Boolean(member&&!member.disabledAt&&member.roles.length&&member.roles.every(r=>r.role.kind==='CUSTOMER'));
  const registered=isCustomerAccount?member:null;
  const recipients=await prisma.user.findMany({where:{disabledAt:null,roles:{some:{role:{kind:{not:'CUSTOMER'}}}}},include:{roles:{include:{role:{include:{permissions:true}}}},overrides:true},take:200});
  return serializable(async tx=>{
    const previous=await tx.customerRequest.findUnique({where:{idempotencyKey:input.idempotencyKey}});
    if(previous){const snapshot=previous.contactSnapshot as {requestHash?:string};if(snapshot.requestHash!==hash)throw new HttpError(409,"IDEMPOTENCY_CONFLICT");return {reference:previous.reference,status:previous.status};}
    await enforceRateLimit(tx,key,10,15*60*1000,"REQUEST_LIMIT_REACHED");
    const products=await tx.product.findMany({where:{slug:{in:input.items.map(i=>i.slug)},status:"PUBLISHED",archivedAt:null,category:{status:"PUBLISHED",OR:[{parentId:null},{parent:{status:"PUBLISHED"}}]}},select:{id:true,slug:true,publicData:true,inventory:{select:{quantity:true}}}});
    if(products.length!==new Set(input.items.map(i=>i.slug)).size)throw new HttpError(422,"SHORTLIST_PRODUCT_UNAVAILABLE");
    for(const product of products){
      const requested=input.items.filter(item=>item.slug===product.slug).reduce((total,item)=>total+item.quantity,0);
      if(requested>99)throw new HttpError(422,'INSUFFICIENT_STOCK');
      const rawStatus=((product.publicData as {availabilityStatus?:string}|null)?.availabilityStatus||"in-stock") as AvailabilityStatus;
      const qty=Number(product.inventory?.quantity??0);
      const wholeStock=Math.max(0,Math.floor(Number.isFinite(qty)?qty:0));
      const status=syncAvailabilityWithStock(rawStatus,wholeStock);
      if(status==='out-of-stock')throw new HttpError(422,'PRODUCT_OUT_OF_STOCK');
      if(status==='in-stock'&&!hasRequestStock(wholeStock,requested))throw new HttpError(422,'INSUFFICIENT_STOCK');
    }
    const serviceSlugs=[...new Set([...(input.serviceSlugs||[]),...(input.serviceSlug?[input.serviceSlug]:[])])];
    const services=await tx.service.findMany({where:{slug:{in:serviceSlugs},status:"PUBLISHED",category:{status:"PUBLISHED"}},select:{id:true,publicData:true}});
    if(services.length!==serviceSlugs.length)throw new HttpError(422,"SERVICE_UNAVAILABLE");
    const guest=await tx.guestIdentity.create({data:{name:input.name,email:input.email||null,phone:input.phone}});
    let customerId:string|undefined;
    if(registered){const customer=await tx.customer.findUnique({where:{userId:registered.id}});if(!customer?.archivedAt){if(customer)customerId=customer.id;else{const created=await tx.customer.create({data:{userId:registered.id,name:input.name,email:input.email,phone:input.phone,...(input.address?{addresses:{create:{label:'Submitted address',address:input.address}}}:{})}});customerId=created.id;await audit(tx,registered.id,'customer.create','Customer',created.id,{source:'authenticated_inquiry'});}}}
    const row=await tx.customerRequest.create({data:{reference:`REQ-${new Date().getUTCFullYear()}-${randomUUID().replaceAll("-","").slice(0,12).toUpperCase()}`,idempotencyKey:input.idempotencyKey,kind:input.kind,status:"PENDING_REVIEW",customerId,guestId:guest.id,contactSnapshot:{...(guestReceiptHash?{guestReceiptHash}:{}),name:input.name,email:input.email,phone:input.phone,address:input.address,preferredCommunication:input.preferredCommunication,requestHash:hash,consentAt:new Date().toISOString()},requirements:input.requirements,preferredAt:input.preferredDate?new Date(input.preferredDate+"T00:00:00Z"):null,items:{create:[...input.items.map(i=>{const p=products.find(p=>p.slug===i.slug)!;return {productId:p.id,quantity:i.quantity,descriptionSnapshot:p.publicData||{slug:p.slug}};}),...services.map(service=>({serviceId:service.id,quantity:1,descriptionSnapshot:service.publicData||{}}))]}}});
    const event=await audit(tx,null,"request.created","CustomerRequest",row.id,{reference:row.reference});
    await tx.requestStatusEvent.create({data:{requestId:row.id,status:"PENDING_REVIEW",auditId:event.id}});
    const notifications=recipients.filter(user=>hasAccess({id:user.id,active:true,root:user.roles.some(r=>r.role.kind==='SUPER_ADMIN'),customerOnly:false,roles:[],...effectiveScopes(user.roles.flatMap(r=>r.role.permissions.map(p=>p.scope)),user.overrides)},'requests.view')).map(user=>({userId:user.id,kind:'New '+row.kind.toLowerCase().replaceAll('_',' ')+' '+String.fromCharCode(183)+' '+row.reference,entityId:row.id}));
    if(notifications.length)await tx.notification.createMany({data:notifications});
    return {reference:row.reference,status:row.status};
  });
}
