import 'server-only';
import {Prisma} from '@prisma/client';
import {prisma} from '@/lib/prisma';
import type {AccessProfile} from '@/lib/business/access';
import {orderStatus} from '@/lib/business/order-status';
import {issuedPreview} from './commercial';
import {privateIdentityEmails,containsPrivateIdentity} from './identity-privacy';
import {bangladeshMobileNumber} from '@/lib/business/phone';
import {audit,HttpError,serializable} from './security';
export async function grantQuotation(actor:AccessProfile,versionId:string,revoke=false){
 return serializable(async tx=>{
  const version=await tx.quotationVersion.findUnique({where:{id:versionId},include:{quotation:{include:{customer:{select:{userId:true}}}}}});if(version?.quotation.archivedAt||!version?.issuedAt||!['ISSUED','SENT','VIEWED','ACCEPTED'].includes(version.status))throw new HttpError(422,'ISSUED_QUOTATION_REQUIRED');
  if(revoke){await tx.portalGrant.updateMany({where:{quotationVersionId:versionId,revokedAt:null},data:{revokedAt:new Date()}});await audit(tx,actor.id,'quotation.portal.revoke','QuotationVersion',versionId);return {revoked:true};}
  const contact=version.clientSnapshot as {email?:string;phone?:string},email=contact.email?.trim().toLowerCase(),linkedId=version.quotation.customer?.userId;
  if(!linkedId&&!email)throw new HttpError(422,'RECIPIENT_EMAIL_REQUIRED');
  const user=await tx.user.findUnique({where:linkedId?{id:linkedId}:{email:email!},include:{roles:{include:{role:true}}}});
  if(!user||user.disabledAt||!user.roles.length||user.roles.some(r=>r.role.kind!=='CUSTOMER'))throw new HttpError(422,'VERIFIED_CUSTOMER_ACCOUNT_REQUIRED');
  if(linkedId&&email&&user.email.toLowerCase()!==email)throw new HttpError(422,'RECIPIENT_ACCOUNT_MISMATCH');
  if(!user.emailVerified&&(!linkedId||!user.phone||bangladeshMobileNumber(contact.phone||'')!==user.phone))throw new HttpError(422,'VERIFIED_CUSTOMER_ACCOUNT_REQUIRED');
  const existing=await tx.portalGrant.findFirst({where:{userId:user.id,quotationVersionId:versionId,revokedAt:null}});if(existing)return {granted:true};
  const event=await audit(tx,actor.id,'quotation.portal.grant','QuotationVersion',versionId,{recipientUserId:user.id});await tx.portalGrant.create({data:{userId:user.id,quotationVersionId:versionId,auditId:event.id}});return {granted:true};
 });
}
export async function portalQuotations(actor:AccessProfile){
 const grants=await prisma.portalGrant.findMany({where:{userId:actor.id,revokedAt:null,quotationVersion:{issuedAt:{not:null},status:{in:['ISSUED','SENT','VIEWED','ACCEPTED']},quotation:{archivedAt:null}}},select:{id:true,grantedAt:true,quotationVersion:{select:{id:true,status:true,revision:true,documentDate:true,validUntil:true,total:true,quotation:{select:{id:true,number:true,currentIssuedVersionId:true}}}}},orderBy:[{quotationVersion:{revision:'desc'}},{grantedAt:'desc'},{id:'desc'}]});
 // Share volume is operator-controlled; return all authorized metadata so totals are not capped at 100.
 const today=new Date(new Date().toISOString().slice(0,10));
 const seen=new Set<string>();return grants.filter(grant=>{const version=grant.quotationVersion;if(!version||seen.has(version.quotation.id))return false;seen.add(version.quotation.id);return true;}).sort((a,b)=>b.grantedAt.getTime()-a.grantedAt.getTime()).map(grant=>{const version=grant.quotationVersion!;return {...grant,canAccept:version.status!=='ACCEPTED'&&version.quotation.currentIssuedVersionId===version.id&&(!version.validUntil||version.validUntil>=today)};});
}
export async function portalPreview(actor:AccessProfile,versionId:string){
 const grant=await prisma.portalGrant.findFirst({where:{userId:actor.id,quotationVersionId:versionId,revokedAt:null,quotationVersion:{issuedAt:{not:null},status:{in:['ISSUED','SENT','VIEWED','ACCEPTED']},quotation:{archivedAt:null}}}});if(!grant)throw new HttpError(404,'QUOTATION_NOT_AVAILABLE');
 const preview=await issuedPreview('quotations',versionId);const identities=await privateIdentityEmails(prisma);if(containsPrivateIdentity(preview.html,identities))throw new HttpError(403,'PRIVATE_IDENTITY_DOCUMENT_RESTRICTED');return preview;
}

export async function acceptQuotation(actor:AccessProfile,versionId:string){
 return serializable(async tx=>{
  const grant=await tx.portalGrant.findFirst({where:{userId:actor.id,quotationVersionId:versionId,revokedAt:null,quotationVersion:{issuedAt:{not:null},status:{in:['ISSUED','SENT','VIEWED','ACCEPTED']},quotation:{archivedAt:null}}},include:{quotationVersion:{include:{quotation:true}}}});
  const version=grant?.quotationVersion;if(!version)throw new HttpError(404,'QUOTATION_NOT_AVAILABLE');
  if(version.quotation.currentIssuedVersionId!==version.id)throw new HttpError(409,'QUOTATION_REPLACED');
  if(version.status==='ACCEPTED')return {accepted:true};
  if(version.validUntil&&version.validUntil<new Date(new Date().toISOString().slice(0,10)))throw new HttpError(409,'QUOTATION_EXPIRED');
  await tx.quotationVersion.update({where:{id:version.id},data:{status:'ACCEPTED'}});
  const event=await audit(tx,actor.id,'quotation.portal.accept','QuotationVersion',version.id,{contentHash:version.contentHash});
  await tx.quotationStatusEvent.create({data:{versionId:version.id,status:'ACCEPTED',auditId:event.id}});return {accepted:true};
 });
}

function itemLabel(snapshot: unknown): string {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) return 'Requested item';
  const rec = snapshot as Record<string, unknown>;
  for (const key of ['name', 'title', 'description', 'slug']) {
    const val = rec[key];
    if (typeof val === 'string' && val.trim()) return val.trim();
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      const en = (val as Record<string, unknown>).en;
      if (typeof en === 'string' && en.trim()) return en.trim();
    }
  }
  return 'Requested item';
}

export async function portalHistory(actor: AccessProfile) {
  const customer = await prisma.customer.findUnique({
    where: { userId: actor.id },
    select: { id: true, archivedAt: true },
  });
  if (!customer || customer.archivedAt) {
    return { orders: [], requests: [] };
  }
  const [sales, requests] = await Promise.all([
    prisma.sale.findMany({
      where: { OR:[{customerId:customer.id},{AND:[{sourceQuotationVersion:{quotation:{request:{customerId:customer.id}}}},{OR:[{customerId:null},{customer:{userId:null,archivedAt:null}}]}]}], demoScope: null, state: { in: ['COMMITTED', 'VOIDED'] } },
      orderBy: [{ saleDate: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        reference: true,
        state: true,
        saleDate: true,
        currency: true,
        total: true,
        items: {
          orderBy: { position: 'asc' },
          select: {
            id: true,
            snapshot: true,
            quantity: true,
            unitPrice: true,
            lineTotal: true,
            deliveries: { select: { quantity: true } },
          },
        },
      },
    }),
    prisma.customerRequest.findMany({
      where: { customerId: customer.id, archivedAt: null },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        reference: true,
        kind: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        preferredAt: true,
        requirements: true,
        items: { select: { id: true, quantity: true, descriptionSnapshot: true } },
      },
    }),
  ]);

  return {
    orders: sales.map((sale) => ({
      id: sale.id,
      reference: sale.reference,
      state: sale.state,
      fulfilmentStatus: orderStatus(sale.state, sale.items),
      saleDate: sale.saleDate.toISOString(),
      currency: sale.currency,
      total: sale.total.toFixed(2),
      items: sale.items.map((item) => {
        const snap = (item.snapshot && typeof item.snapshot === 'object' && !Array.isArray(item.snapshot)
          ? item.snapshot
          : {}) as Record<string, unknown>;
        const delivered = item.deliveries.reduce((sum, d) => sum.add(d.quantity), new Prisma.Decimal(0));
        return {
          id: item.id,
          code: typeof snap.code === 'string' && snap.code.trim() ? snap.code.trim() : null,
          description: typeof snap.description === 'string' && snap.description.trim() ? snap.description.trim() : 'Order item',
          unit: typeof snap.unit === 'string' && snap.unit.trim() ? snap.unit.trim() : 'pcs',
          quantity: item.quantity.toString(),
          deliveredQuantity: delivered.toString(),
          unitPrice: item.unitPrice.toFixed(2),
          lineTotal: item.lineTotal.toFixed(2),
        };
      }),
    })),
    requests: requests.map((req) => ({
      id: req.id,
      reference: req.reference,
      kind: req.kind,
      status: req.status,
      createdAt: req.createdAt.toISOString(),
      updatedAt: req.updatedAt.toISOString(),
      preferredAt: req.preferredAt ? req.preferredAt.toISOString() : null,
      requirements: req.requirements,
      items: req.items.map((item) => ({
        id: item.id,
        name: itemLabel(item.descriptionSnapshot),
        quantity: item.quantity,
      })),
    })),
  };
}
