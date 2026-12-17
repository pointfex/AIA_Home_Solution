import {saleAdjustments} from './returns';
import {completeRequestAfterWork} from './request-completion';
import {syncProductAvailability} from './catalog';
import "server-only";
import {createHash} from "node:crypto";
import {Prisma} from "@prisma/client";
import {z} from "zod";

import {commercialDraftSchema,quotationSchema,moneyInput} from "@/lib/business/validation";
import {calculateQuote,lineTotal,amount,decimal} from "@/lib/business/finance";
import {currentCompanySnapshot,type CompanySnapshot} from "@/lib/business/company-settings";
import {prisma} from '@/lib/prisma';
import {documentStamp,renderQuotation,renderSalesDocument,type QuotationDraft} from '@/lib/business/documents';
import type {SalesDraft} from '@/lib/business/sales';
import {serializable,HttpError,audit} from "./security";
import {hasAccess,type AccessProfile} from "@/lib/business/access";
import {findPaymentMethodId,resolvePaymentMethod} from './payment-methods';
const hash=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
function quoteTotals(draft:Parameters<typeof calculateQuote>[0]){try{return calculateQuote(draft);}catch{throw new HttpError(422,'INVALID_QUOTATION_TOTALS');}}
const date=(value:string)=>{const d=new Date(value+'T00:00:00Z');if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==value)throw new HttpError(422,'INVALID_DOCUMENT_DATE');return d;};
function quoteExtras(raw:unknown):CompanySnapshot['quote']{const t=(raw&&typeof raw==='object'?raw:{}) as Record<string,unknown>,loc=(v:unknown)=>v&&typeof v==='object'?{en:String((v as {en?:string}).en||'')}:undefined;return {website:typeof t.website==='string'?t.website:undefined,preparedBy:typeof t.preparedBy==='string'?t.preparedBy:undefined,note:loc(t.quotationNote),badge:loc(t.quotationBadge)};}
async function companySnapshot(tx:Prisma.TransactionClient){const row=await tx.companySettings.findUnique({where:{id:'company'}});if(!row)return currentCompanySnapshot();const contact=row.contact as {address:{en:string};email:string;phone:string},logos=row.logoVariants as {document?:string};return {...currentCompanySnapshot(),name:row.name,address:contact.address.en,email:contact.email,phone:contact.phone,logo:logos.document||currentCompanySnapshot().logo,documentFooter:(row.documentFooter as {en?:string})?.en||'',quote:quoteExtras(row.quotationTerms)};}
async function reference(tx:Prisma.TransactionClient,scope:string){const year=String(new Date().getUTCFullYear());const [row]=await tx.$queryRaw<{value:bigint}[]>`SELECT aia_next_number(${scope},${year}) AS value`;return `${scope}-${year}-${String(row.value).padStart(6,'0')}`;}
export async function documentContext(){
 const company=await companySnapshot(prisma);
 return {...company,stamp:documentStamp(new Date())};
}
export async function recordQuotationDispatch(actor:AccessProfile,id:string,raw:unknown){
 const input=z.object({confirm:z.literal(true),deliveryReference:z.string().trim().min(3).max(500)}).strict().parse(raw);
 return serializable(async tx=>{const version=await tx.quotationVersion.findUnique({where:{id}});if(!version?.issuedAt||version.status!=='ISSUED')throw new HttpError(409,'ISSUED_QUOTATION_REQUIRED');const row=await tx.quotationVersion.update({where:{id},data:{status:'SENT'}});const event=await audit(tx,actor.id,'quotation.manual_dispatch.record','QuotationVersion',id,{deliveryReference:input.deliveryReference,transport:'OWNER_RECORDED_EXTERNAL_DELIVERY',contentHash:version.contentHash});await tx.quotationStatusEvent.create({data:{versionId:id,status:'SENT',auditId:event.id}});return row;});
}
export async function recordDelivery(actor:AccessProfile,raw:unknown){
 const input=z.object({saleId:z.string(),idempotencyKey:z.uuid(),confirm:z.literal(true),deliveredAt:z.iso.datetime(),evidenceRef:z.string().trim().min(3).max(500),items:z.array(z.object({saleItemId:z.string(),quantity:z.string().regex(/^(?:0|[1-9]\d{0,11})(?:\.\d{1,4})?$/)}).strict()).min(1).max(200)}).strict().parse(raw),requestHash=hash(input);
 if(new Set(input.items.map(i=>i.saleItemId)).size!==input.items.length)throw new HttpError(422,'DUPLICATE_DELIVERY_ITEM');
 return serializable(async tx=>{
  const duplicate=await tx.deliveryRecord.findUnique({where:{idempotencyKey:input.idempotencyKey},include:{documents:true}});if(duplicate){if((duplicate.evidence as {requestHash?:string}).requestHash!==requestHash)throw new HttpError(409,'IDEMPOTENCY_CONFLICT');return duplicate;}
  const sale=await tx.sale.findUnique({where:{id:input.saleId},include:{items:{include:{deliveries:true}},documents:{include:{documentVersion:true}},sourceQuotationVersion:{select:{quotation:{select:{requestId:true}}}}}});
  if(!sale||sale.state!=='COMMITTED'||sale.demoScope)throw new HttpError(422,'COMMITTED_SALE_REQUIRED');
  const source=sale.documents.find(d=>['MEMO','INVOICE'].includes(d.kind));if(!source)throw new HttpError(422,'SOURCE_DOCUMENT_REQUIRED');
  const sourceDocIds=[...new Set(sale.documents.filter(d=>['MEMO','INVOICE'].includes(d.kind)).map(d=>d.documentVersion.documentId))];
  const docMovements=sourceDocIds.length?await tx.stockMovement.findMany({where:{OR:sourceDocIds.map(docId=>({idempotencyKey:{startsWith:`doc:${docId}:`}}))},select:{productId:true,quantityDelta:true}}):[];
  const docDeductedByProduct=new Map<string,Prisma.Decimal>();
  for(const m of docMovements){docDeductedByProduct.set(m.productId,(docDeductedByProduct.get(m.productId)||new Prisma.Decimal(0)).sub(m.quantityDelta));}
  const deliveredByProduct=new Map<string,Prisma.Decimal>();
  for(const si of sale.items){if(!si.productId)continue;const prev=si.deliveries.reduce((sum,d)=>sum.add(d.quantity),new Prisma.Decimal(0));deliveredByProduct.set(si.productId,(deliveredByProduct.get(si.productId)||new Prisma.Decimal(0)).add(prev));}
  const delivery=await tx.deliveryRecord.create({data:{saleId:sale.id,reference:await reference(tx,'DLV'),idempotencyKey:input.idempotencyKey,deliveredAt:new Date(input.deliveredAt),evidence:{reference:input.evidenceRef,requestHash}}});
  const lines=[];
  for(const requested of input.items){
   const item=sale.items.find(i=>i.id===requested.saleItemId),quantity=new Prisma.Decimal(requested.quantity);
   if(!item||quantity.lte(0)||item.deliveries.reduce((sum,d)=>sum.add(d.quantity),new Prisma.Decimal(0)).add(quantity).gt(item.quantity))throw new HttpError(422,'DELIVERY_QUANTITY_EXCEEDED');
   const deliveredItem=await tx.deliveryItem.create({data:{deliveryId:delivery.id,saleItemId:item.id,quantity}});
   if(item.productId){
    const docCredit=docDeductedByProduct.get(item.productId)||new Prisma.Decimal(0);
    const alreadyDelivered=deliveredByProduct.get(item.productId)||new Prisma.Decimal(0);
    const remainingCredit=Prisma.Decimal.max(new Prisma.Decimal(0),docCredit.sub(alreadyDelivered));
    const toDeduct=Prisma.Decimal.max(new Prisma.Decimal(0),quantity.sub(remainingCredit));
    deliveredByProduct.set(item.productId,alreadyDelivered.add(quantity));
    if(toDeduct.gt(0)){const inventory=await tx.inventory.findUnique({where:{productId:item.productId},include:{product:{select:{archivedAt:true}}}});if(!inventory||inventory.product.archivedAt||inventory.quantity.lt(toDeduct))throw new HttpError(422,'INSUFFICIENT_STOCK');await tx.stockMovement.create({data:{productId:item.productId,deliveryItemId:deliveredItem.id,idempotencyKey:input.idempotencyKey+':'+item.id,quantityDelta:toDeduct.negated(),reason:'Delivery '+delivery.reference}});const updated=await tx.inventory.update({where:{productId:item.productId},data:{quantity:{decrement:toDeduct}}});await syncProductAvailability(tx,item.productId,updated.quantity);}
   }
   lines.push({...item.snapshot as object,quantity:quantity.toString()});
  }
  const delivered=new Map(input.items.map(item=>[item.saleItemId,new Prisma.Decimal(item.quantity)]));
  if(sale.items.every(item=>item.deliveries.reduce((sum,row)=>sum.add(row.quantity),new Prisma.Decimal(0)).add(delivered.get(item.id)||0).gte(item.quantity))){
   const linked=sale.documents.filter(doc=>['MEMO','INVOICE'].includes(doc.kind)).map(doc=>JSON.parse(doc.documentVersion.body)).find(body=>typeof body.requestId==='string');
   let requestId:string|null=linked?.requestId||sale.sourceQuotationVersion?.quotation.requestId||null;
   if(!requestId){
    const saved=await tx.auditLog.findFirst({where:{action:'document.draft.save',entityType:'DocumentVersion',OR:sale.documents.map(doc=>({metadata:{path:['documentId'],equals:doc.documentVersion.documentId}}))},orderBy:{createdAt:'asc'},select:{metadata:true}});
    const meta=saved?.metadata;if(meta&&typeof meta==='object'&&!Array.isArray(meta)&&typeof meta.sourceRequestId==='string')requestId=meta.sourceRequestId;
   }
   await completeRequestAfterWork(tx,actor,requestId,{kind:'DELIVERY',id:delivery.id,saleId:sale.id});
  }
  const draft={...JSON.parse(source.documentVersion.body).draft,kind:'CHALLAN',date:new Date(input.deliveredAt).toISOString().slice(0,10),items:lines,payments:[],demo:false,notes:input.evidenceRef},body=JSON.stringify({draft}),company=sale.companySnapshot;
  const document=await tx.businessDocument.create({data:{kind:'CHALLAN',customerId:sale.customerId,versions:{create:{revision:1,status:'DRAFT',authorId:actor.id,subject:'Delivery challan',body,locale:'en',recipientSnapshot:sale.customerSnapshot as Prisma.InputJsonValue,companySnapshot:company as Prisma.InputJsonValue,senderSnapshot:{},contentHash:hash({body,company})}}},include:{versions:true}});
  await tx.commercialDocument.create({data:{saleId:sale.id,deliveryId:delivery.id,documentVersionId:document.versions[0].id,kind:'CHALLAN',financialSnapshot:{deliveryReference:delivery.reference}}});await audit(tx,actor.id,'sale.delivery.record','DeliveryRecord',delivery.id,{saleId:sale.id,reference:delivery.reference});return {...delivery,documentId:document.id};
 });
}
export async function issuedPreview(resource:string,id:string){
 if(resource==='quotations'){
  const row=await prisma.quotationVersion.findUnique({where:{id},include:{quotation:true}});
  if(!row?.issuedAt||!row.quotation.number)throw new HttpError(409,'ISSUED_VERSION_REQUIRED');
  return {html:renderQuotation((row.termsSnapshot as {draft:QuotationDraft}).draft,row.companySnapshot as unknown as CompanySnapshot,'',{mode:'issued',number:row.quotation.number,stamp:documentStamp(new Date())}),hash:row.contentHash};
 }
 const row=await prisma.documentVersion.findUnique({where:{id},include:{document:true}});
 if(!row?.issuedAt||!row.document.reference)throw new HttpError(409,'ISSUED_VERSION_REQUIRED');
 const {draft}=JSON.parse(row.body) as {draft:SalesDraft};
 // Issued output is immutable: use only payments captured in the persisted body.
 return {html:renderSalesDocument(draft,row.companySnapshot as unknown as CompanySnapshot,'',{mode:'issued',number:row.document.reference,stamp:documentStamp(new Date())}),hash:row.contentHash};
}
export async function saveQuotation(actor:AccessProfile,raw:unknown) {
  const input=z.object({id:z.string().optional(),expectedRevision:z.number().int().nonnegative(),requestId:z.string().optional(),customerId:z.string().optional(),draft:commercialDraftSchema}).strict().parse(raw),totals=quoteTotals(input.draft);
  const documentDate=date(input.draft.date),validUntil=input.draft.validUntil?date(input.draft.validUntil):null;if(validUntil&&validUntil<documentDate)throw new HttpError(422,'INVALID_VALIDITY');
  return serializable(async tx=>{
    const old=input.id?await tx.quotation.findUnique({where:{id:input.id},include:{versions:{orderBy:{revision:'desc'},take:1}}}):null;
    if(old?.archivedAt)throw new HttpError(409,'QUOTATION_ARCHIVED');
    if(input.id&&(!old||old.versions[0]?.revision!==input.expectedRevision))throw new HttpError(409,'STALE_REVISION');
    const request=input.requestId?await tx.customerRequest.findUnique({where:{id:input.requestId}}):null;
    if(input.requestId&&(!request||request.archivedAt))throw new HttpError(422,'REQUEST_NOT_FOUND');
    if(input.customerId){const customer=await tx.customer.findUnique({where:{id:input.customerId}});if(!customer||customer.archivedAt)throw new HttpError(422,'CUSTOMER_NOT_FOUND');}
    if(old&&((input.requestId&&input.requestId!==old.requestId)||(input.customerId&&input.customerId!==old.customerId)))throw new HttpError(422,'QUOTATION_OWNER_IMMUTABLE');
    const quote=old||await tx.quotation.create({data:{requestId:input.requestId,customerId:input.customerId||request?.customerId}}),company=await companySnapshot(tx);
    const version=await tx.quotationVersion.create({data:{quotationId:quote.id,revision:(old?.versions[0]?.revision||0)+1,status:'DRAFT',authorId:actor.id,...totals,taxPercent:input.draft.taxPercent,clientSnapshot:{client:input.draft.client,attention:input.draft.attention,phone:input.draft.phone||"",email:input.draft.email,address:input.draft.address},companySnapshot:company,termsSnapshot:{draft:input.draft},contentHash:hash({draft:input.draft,company,totals}),documentDate,validUntil,items:{create:input.draft.items.map((i,index)=>({position:index,code:i.code,description:i.description,unit:i.unit,quantity:i.quantity,unitPrice:i.unitPrice,lineTotal:lineTotal(i)}))}}});
    await audit(tx,actor.id,'quotation.draft.save','QuotationVersion',version.id,{quotationId:quote.id,revision:version.revision,sourceRequestId:input.requestId||null});return {id:quote.id,versionId:version.id,revision:version.revision};
  });
}
export async function quoteAction(actor:AccessProfile,id:string,action:'submit'|'approve'|'issue',raw:unknown) {
  z.object({confirm:z.literal(true)}).strict().parse(raw);
  return serializable(async tx=>{
    const version=await tx.quotationVersion.findUnique({where:{id},include:{quotation:true}});if(!version||version.quotation.archivedAt)throw new HttpError(404,'QUOTATION_NOT_FOUND');
    const next=action==='submit'?'PENDING_APPROVAL':action==='approve'?'APPROVED':'ISSUED';
    if(action==='issue'?!['DRAFT','APPROVED'].includes(version.status):version.status!==(action==='submit'?'DRAFT':'PENDING_APPROVAL'))throw new HttpError(409,'INVALID_QUOTATION_TRANSITION');
    if(action==='issue')commercialDraftSchema.parse((version.termsSnapshot as {draft:unknown}).draft);
    const latest=await tx.quotationVersion.findFirst({where:{quotationId:version.quotationId},orderBy:{revision:'desc'},select:{id:true}});if(latest?.id!==id)throw new HttpError(409,'STALE_REVISION');
    if(action==='approve')await tx.approvalRecord.create({data:{quotationVersionId:id,approverId:actor.id,contentHash:version.contentHash,decision:'APPROVED'}});
    let number=version.quotation.number;
    if(action==='issue'){
      number=number||await reference(tx,'QUO');
      await tx.quotation.update({where:{id:version.quotationId},data:{number,currentIssuedVersionId:id}});
    }
    const row=await tx.quotationVersion.update({where:{id},data:{status:next,...(action==='issue'?{issuedAt:new Date()}:{})}});
    const event=await audit(tx,actor.id,`quotation.${action}`,'QuotationVersion',id,{contentHash:version.contentHash,number});
    await tx.quotationStatusEvent.create({data:{versionId:id,status:next,auditId:event.id}});return row;
  });
}
async function aggregateCatalogQuantities(tx:Prisma.TransactionClient,items:readonly {code:string;unit:string;quantity:string}[]){
  const codes=[...new Set(items.map(i=>i.code.trim()).filter(Boolean))];
  const totals=new Map<string,Prisma.Decimal>();
  if(!codes.length)return totals;
  const products=await tx.product.findMany({where:{archivedAt:null,sku:{in:codes}},select:{id:true,sku:true,unit:true}});
  for(const item of items){
    const code=item.code.trim();
    if(!code)continue;
    const match=products.find(p=>p.sku===code&&p.unit===item.unit);
    if(!match)continue;
    totals.set(match.id,(totals.get(match.id)||new Prisma.Decimal(0)).add(new Prisma.Decimal(item.quantity)));
  }
  return totals;
}
async function reconcileDocumentStock(tx:Prisma.TransactionClient,actor:AccessProfile,docId:string,movementPrefix:string,reason:string,nextTotals:Map<string,Prisma.Decimal>){
  const priorMovements=await tx.stockMovement.findMany({where:{idempotencyKey:{startsWith:`doc:${docId}:`}},select:{productId:true,quantityDelta:true}});
  const deducted=new Map<string,Prisma.Decimal>();
  for(const m of priorMovements){deducted.set(m.productId,(deducted.get(m.productId)||new Prisma.Decimal(0)).sub(m.quantityDelta));}
  const productIds=new Set([...deducted.keys(),...nextTotals.keys()]);
  for(const productId of productIds){
    const prev=deducted.get(productId)||new Prisma.Decimal(0);
    const next=nextTotals.get(productId)||new Prisma.Decimal(0);
    const diff=next.sub(prev);
    if(diff.isZero())continue;
    if(!hasAccess(actor,'inventory.update'))throw new HttpError(403,'PERMISSION_DENIED');
    const inventory=await tx.inventory.findUnique({where:{productId},include:{product:{select:{archivedAt:true}}}});
    if(diff.gt(0)){
      if(!inventory||inventory.product.archivedAt||inventory.quantity.lt(diff))throw new HttpError(422,'INSUFFICIENT_STOCK');
      const updated=await tx.inventory.update({where:{productId},data:{quantity:{decrement:diff}}});
      await tx.stockMovement.create({data:{productId,idempotencyKey:`doc:${docId}:${movementPrefix}:${productId}`,quantityDelta:diff.negated(),reason}});
      await syncProductAvailability(tx,productId,updated.quantity);
    }else{
      if(!inventory)continue;
      const restore=diff.abs();
      const updated=await tx.inventory.update({where:{productId},data:{quantity:{increment:restore}}});
      await tx.stockMovement.create({data:{productId,idempotencyKey:`doc:${docId}:${movementPrefix}:${productId}`,quantityDelta:restore,reason}});
      await syncProductAvailability(tx,productId,updated.quantity);
    }
  }
}
const memoInput=z.object({requestId:z.string().min(1).max(200).optional(),id:z.string().optional(),expectedRevision:z.number().int().nonnegative(),kind:z.enum(['MEMO','INVOICE','CHALLAN']),sourceQuotationVersionId:z.string().nullable(),draft:commercialDraftSchema,issuer:z.string().max(160),initialPayment:z.object({amount:moneyInput,methodId:z.string().min(1),fullPayment:z.boolean()}).strict().optional()}).strict();
export async function saveCommercialDraft(actor:AccessProfile,raw:unknown) {
  const input=memoInput.parse(raw),totals=quoteTotals(input.draft);if(input.initialPayment&&(!['MEMO','INVOICE'].includes(input.kind)||input.id||!hasAccess(actor,'payments.create')))throw new HttpError(403,'PERMISSION_DENIED');const documentDate=date(input.draft.date);if(input.draft.validUntil&&date(input.draft.validUntil)<documentDate)throw new HttpError(422,'INVALID_VALIDITY');
  return serializable(async tx=>{
    let sourceCustomerId:string|null=null;
    if(input.sourceQuotationVersionId){const source=await tx.quotationVersion.findUnique({where:{id:input.sourceQuotationVersionId},include:{quotation:true}});sourceCustomerId=source?.quotation.customerId||null;if(!source||!['APPROVED','ISSUED','SENT','VIEWED','ACCEPTED'].includes(source.status))throw new HttpError(422,'APPROVED_SOURCE_REQUIRED');}
    if(input.requestId){
      const request=await tx.customerRequest.findUnique({where:{id:input.requestId}});
      if(!request||request.archivedAt)throw new HttpError(422,'REQUEST_NOT_FOUND');
      if(sourceCustomerId&&request.customerId&&sourceCustomerId!==request.customerId)throw new HttpError(422,'SOURCE_CUSTOMER_MISMATCH');
      sourceCustomerId=sourceCustomerId||request.customerId;
    }
    const old=input.id?await tx.businessDocument.findUnique({where:{id:input.id},include:{versions:{orderBy:{revision:'desc'},take:1}}}):null;
    if(old?.archivedAt)throw new HttpError(409,'DOCUMENT_ARCHIVED');
    if(input.id&&(!old||old.versions[0]?.revision!==input.expectedRevision))throw new HttpError(409,'STALE_REVISION');
    if(old&&await tx.commercialDocument.findFirst({where:{documentVersion:{documentId:old.id}}}))throw new HttpError(409,'RECORDED_DOCUMENT_IMMUTABLE');
    const doc=old||await tx.businessDocument.create({data:{kind:input.kind,customerId:sourceCustomerId}});if(doc.kind!==input.kind)throw new HttpError(422,'DOCUMENT_KIND_IMMUTABLE');
    const previous=old?.versions[0]?JSON.parse(old.versions[0].body):null;
    let previousRequestId=typeof previous?.requestId==='string'?previous.requestId:null;
    if(old&&!previousRequestId){
      const saved=await tx.auditLog.findFirst({where:{action:'document.draft.save',entityType:'DocumentVersion',metadata:{path:['documentId'],equals:old.id}},orderBy:{createdAt:'asc'},select:{metadata:true}});
      const meta=saved?.metadata;if(meta&&typeof meta==='object'&&!Array.isArray(meta)&&typeof meta.sourceRequestId==='string')previousRequestId=meta.sourceRequestId;
    }
    if(previousRequestId&&input.requestId&&previousRequestId!==input.requestId)throw new HttpError(422,'DOCUMENT_REQUEST_IMMUTABLE');
    const linkedRequestId=input.requestId||previousRequestId||null;
    const nextRev=(old?.versions[0]?.revision||0)+1;
    if(input.kind==='MEMO'||input.kind==='INVOICE'){
      const nextTotals=await aggregateCatalogQuantities(tx,input.draft.items);
      await reconcileDocumentStock(tx,actor,doc.id,`rev:${nextRev}`,`${input.kind} rev ${nextRev} · ${input.draft.client}`.slice(0,500),nextTotals);
    }
    const company=await companySnapshot(tx),body=JSON.stringify({requestId:linkedRequestId,draft:{...input.draft,kind:input.kind,sourceQuotation:input.sourceQuotationVersionId,payments:[],issuer:input.issuer,demo:false}});
    const version=await tx.documentVersion.create({data:{documentId:doc.id,revision:nextRev,status:'DRAFT',authorId:actor.id,subject:`${input.kind} · ${input.draft.client}`,body,locale:'en',recipientSnapshot:{client:input.draft.client,phone:input.draft.phone||'',address:input.draft.address,email:input.draft.email},companySnapshot:company,senderSnapshot:{name:input.issuer},contentHash:hash({body,company})}});
    await audit(tx,actor.id,'document.draft.save','DocumentVersion',version.id,{documentId:doc.id,revision:version.revision,sourceRequestId:linkedRequestId});
    if(input.kind==='MEMO'||input.kind==='INVOICE'){
      const sale=await recordSaleForVersion(tx,actor,version.id,`document:${version.id}`);
      if(input.initialPayment){
        const paid=input.initialPayment.fullPayment?amount(totals.total):amount(input.initialPayment.amount);
        if(paid<=BigInt(0)||paid>amount(totals.total))throw new HttpError(422,'INVALID_INITIAL_PAYMENT');
        const method=await resolvePaymentMethod(tx,actor.id,input.initialPayment.methodId);
        if(!method?.active)throw new HttpError(422,'ACTIVE_PAYMENT_METHOD_REQUIRED');
        const payment=await tx.paymentRecord.create({data:{reference:await reference(tx,'PAY'),idempotencyKey:`document:${version.id}:payment`,methodId:method.id,receivedAt:new Date(),amount:decimal(paid),state:'POSTED',evidence:{recordedBy:actor.id,manualRecord:true,noGatewayTransaction:true,sourceDocumentId:doc.id},allocations:{create:{saleId:sale.id,amount:decimal(paid)}}}});
        const paymentEntry={id:payment.id,amount:decimal(paid),method:method.code,state:'POSTED',date:payment.receivedAt.toISOString().slice(0,10),reference:payment.reference,demo:false};
        const paidBody=JSON.stringify({requestId:linkedRequestId,draft:{...input.draft,kind:input.kind,sourceQuotation:input.sourceQuotationVersionId,payments:[paymentEntry],issuer:input.issuer,demo:false}});
        await tx.documentVersion.update({where:{id:version.id},data:{body:paidBody,contentHash:hash({body:paidBody,company})}});
        await tx.commercialDocument.update({where:{documentVersionId:version.id},data:{financialSnapshot:{...totals,paid:decimal(paid),balance:decimal(amount(totals.total)-paid)}}});
        await audit(tx,actor.id,'payment.record','PaymentRecord',payment.id,{saleId:sale.id,amount:decimal(paid),balance:decimal(amount(totals.total)-paid),gatewayTriggered:false});
      }
    }
    return {id:doc.id,versionId:version.id,revision:version.revision};
  });
}
export async function documentAction(actor:AccessProfile,id:string,action:'submit'|'approve'|'issue',raw:unknown) {
  z.object({confirm:z.literal(true)}).strict().parse(raw);
  return serializable(async tx=>{
    const version=await tx.documentVersion.findUnique({where:{id},include:{document:true,commercial:true}});if(!version)throw new HttpError(404,'DOCUMENT_NOT_FOUND');
    const next=action==='submit'?'PENDING_APPROVAL':action==='approve'?'APPROVED':'ISSUED';
    if(version.status!==(action==='submit'?'DRAFT':action==='approve'?'PENDING_APPROVAL':'APPROVED'))throw new HttpError(409,'INVALID_DOCUMENT_TRANSITION');
    const latest=await tx.documentVersion.findFirst({where:{documentId:version.documentId},orderBy:{revision:'desc'},select:{id:true}});if(latest?.id!==id)throw new HttpError(409,'STALE_REVISION');
    if(action==='approve')await tx.approvalRecord.create({data:{documentVersionId:id,approverId:actor.id,contentHash:version.contentHash,decision:'APPROVED'}});
    if(action==='issue'){
      if(!await tx.approvalRecord.findFirst({where:{documentVersionId:id,contentHash:version.contentHash,decision:'APPROVED'}}))throw new HttpError(409,'APPROVAL_REQUIRED');
      if(['MEMO','INVOICE','RECEIPT','CHALLAN'].includes(version.document.kind)&&!version.commercial)throw new HttpError(422,'RECORDED_SALE_OR_EVENT_REQUIRED');
      const scope:Record<string,string>={MEMO:'MEM',INVOICE:'INV',RECEIPT:'RCT',CHALLAN:'CHL',LETTER:'LTR'};
      await tx.businessDocument.update({where:{id:version.documentId},data:{reference:version.document.reference||await reference(tx,scope[version.document.kind]||'LTR'),currentIssuedVersionId:id}});
    }
    const row=await tx.documentVersion.update({where:{id},data:{status:next,...(action==='issue'?{issuedAt:new Date()}:{})}});
    await audit(tx,actor.id,`document.${action}`,'DocumentVersion',id,{contentHash:version.contentHash});return row;
  });
}
async function recordSaleForVersion(tx:Prisma.TransactionClient,actor:AccessProfile,versionId:string,idempotencyKey:string){
    const duplicate=await tx.sale.findUnique({where:{idempotencyKey}});if(duplicate){if(!await tx.commercialDocument.findFirst({where:{saleId:duplicate.id,documentVersionId:versionId}}))throw new HttpError(409,'IDEMPOTENCY_CONFLICT');return duplicate;}
    const version=await tx.documentVersion.findUnique({where:{id:versionId},include:{document:true,commercial:true}});if(!version||version.document.archivedAt||!['DRAFT','APPROVED'].includes(version.status)||!['MEMO','INVOICE'].includes(version.document.kind))throw new HttpError(422,'SAVED_ORDER_DOCUMENT_REQUIRED');
    const latest=await tx.documentVersion.findFirst({where:{documentId:version.documentId},orderBy:{revision:'desc'},select:{id:true}});if(latest?.id!==version.id)throw new HttpError(409,'STALE_REVISION');
    if(version.commercial)throw new HttpError(409,'SALE_ALREADY_RECORDED');
    if(await tx.commercialDocument.findFirst({where:{documentVersion:{documentId:version.documentId}}}))throw new HttpError(409,'SALE_ALREADY_RECORDED');
    const {draft}=JSON.parse(version.body),parsed=commercialDraftSchema.parse(Object.fromEntries(Object.keys(quotationSchema.shape).map(k=>[k,draft[k]]))),totals=calculateQuote(parsed);
    const productRows=await tx.product.findMany({where:{archivedAt:null,sku:{in:parsed.items.map(i=>i.code.trim()).filter(Boolean)}},select:{id:true,sku:true,unit:true}});
    const sale=await tx.sale.create({data:{reference:await reference(tx,'SALE'),idempotencyKey,saleDate:date(parsed.date),state:'DRAFT',customerId:version.document.customerId,sourceQuotationVersionId:draft.sourceQuotation||null,customerSnapshot:version.recipientSnapshot as Prisma.InputJsonValue,companySnapshot:version.companySnapshot as Prisma.InputJsonValue,...totals,taxPercent:parsed.taxPercent,items:{create:parsed.items.map((i,index)=>({position:index+1,productId:productRows.find(p=>p.sku===i.code.trim()&&p.unit===i.unit)?.id,snapshot:i,quantity:i.quantity,unitPrice:i.unitPrice,lineTotal:lineTotal(i)}))}}});
    await tx.commercialDocument.create({data:{saleId:sale.id,documentVersionId:version.id,kind:version.document.kind as 'MEMO'|'INVOICE',financialSnapshot:{...totals,paid:'0.00',balance:totals.total}}});
    const committed=await tx.sale.update({where:{id:sale.id},data:{state:'COMMITTED',committedAt:new Date()}});
    await audit(tx,actor.id,'sale.commit','Sale',sale.id,{versionId:version.id,total:totals.total,inventoryChanged:false});return committed;
}
export async function commitSale(actor:AccessProfile,raw:unknown) {
  const input=z.object({versionId:z.string(),idempotencyKey:z.uuid(),confirm:z.literal(true)}).strict().parse(raw);
  return serializable(tx=>recordSaleForVersion(tx,actor,input.versionId,input.idempotencyKey));
}
export async function recordPayment(actor:AccessProfile,raw:unknown) {
  if(!hasAccess(actor,'payments.create'))throw new HttpError(403,'PERMISSION_DENIED');
  const input=z.object({saleId:z.string(),methodId:z.string(),amount:moneyInput,externalRef:z.string().trim().min(1).max(200).optional(),receivedAt:z.iso.datetime(),idempotencyKey:z.uuid(),confirm:z.literal(true)}).strict().parse(raw);
  if(amount(input.amount)<=BigInt(0))throw new HttpError(422,'POSITIVE_AMOUNT_REQUIRED');
  return serializable(async tx=>{
    const duplicate=await tx.paymentRecord.findUnique({where:{idempotencyKey:input.idempotencyKey},include:{allocations:true}});
    if(duplicate){
      const expectedMethodId=await findPaymentMethodId(tx,input.methodId);
      if(!duplicate.amount.equals(input.amount)||duplicate.methodId!==expectedMethodId||duplicate.externalRef!==(input.externalRef||null)||!duplicate.allocations.some(a=>a.saleId===input.saleId))throw new HttpError(409,'IDEMPOTENCY_CONFLICT');
      return duplicate;
    }
    const method=await resolvePaymentMethod(tx,actor.id,input.methodId);
    const sale=await tx.sale.findUnique({where:{id:input.saleId},include:{allocations:{where:{payment:{state:'POSTED'}}}}});
    if(!sale||sale.state!=='COMMITTED'||sale.demoScope||!method?.active)throw new HttpError(422,'COMMITTED_SALE_AND_ACTIVE_METHOD_REQUIRED');
    const adjustments=await saleAdjustments(tx,sale.id);const paid=sale.allocations.reduce((sum,a)=>sum+amount(a.amount.toFixed(2)),BigInt(0));if(paid+amount(input.amount)>amount(sale.total.sub(adjustments.credit).add(adjustments.refunded).toFixed(2)))throw new HttpError(422,'OVERPAYMENT_REJECTED');
    const payment=await tx.paymentRecord.create({data:{reference:await reference(tx,'PAY'),idempotencyKey:input.idempotencyKey,methodId:method.id,externalRef:input.externalRef||null,receivedAt:new Date(input.receivedAt),amount:input.amount,state:'POSTED',evidence:{recordedBy:actor.id,manualRecord:true,noGatewayTransaction:true},allocations:{create:{saleId:sale.id,amount:input.amount}}}});
    const documents=await tx.commercialDocument.findMany({where:{saleId:sale.id},include:{documentVersion:{include:{document:true}}}});
    const paidTotal=paid+amount(input.amount);
    const latest=new Map<string,(typeof documents)[number]>();
    for(const linked of documents){
      const documentId=linked.documentVersion.documentId,previous=latest.get(documentId);
      if(!previous||linked.documentVersion.revision>previous.documentVersion.revision)latest.set(documentId,linked);
    }
    for(const linked of latest.values()){
      const version=linked.documentVersion;
      if(!['MEMO','INVOICE'].includes(linked.kind)||version.document.archivedAt)continue;
      const saved=JSON.parse(version.body) as {draft:SalesDraft;requestId?:string|null};
      const payments=[...(saved.draft.payments||[]),{id:payment.id,amount:input.amount,method:method.code,state:'POSTED',date:payment.receivedAt.toISOString().slice(0,10),reference:payment.reference,demo:false}];
      const body=JSON.stringify({...saved,draft:{...saved.draft,payments}});
      const financialSnapshot={total:sale.total.toFixed(2),paid:decimal(paidTotal),balance:decimal(amount(sale.total.toFixed(2))-paidTotal)};
      if(version.issuedAt){
        const revision=await tx.documentVersion.create({data:{documentId:version.documentId,revision:version.revision+1,status:'DRAFT',authorId:actor.id,subject:version.subject,body,locale:version.locale,recipientSnapshot:version.recipientSnapshot as Prisma.InputJsonValue,companySnapshot:version.companySnapshot as Prisma.InputJsonValue,senderSnapshot:version.senderSnapshot as Prisma.InputJsonValue,contentHash:hash({body,company:version.companySnapshot})}});
        await tx.commercialDocument.create({data:{saleId:sale.id,documentVersionId:revision.id,kind:linked.kind,financialSnapshot}});
        await audit(tx,actor.id,'document.payment.revision','DocumentVersion',revision.id,{previousVersionId:version.id,paymentId:payment.id});
      }else{
        await tx.documentVersion.update({where:{id:version.id},data:{body,contentHash:hash({body,company:version.companySnapshot}),status:'DRAFT'}});
        await tx.commercialDocument.update({where:{id:linked.id},data:{financialSnapshot}});
      }
    }
    await audit(tx,actor.id,'payment.record','PaymentRecord',payment.id,{saleId:sale.id,amount:input.amount,balance:decimal(amount(sale.total.toFixed(2))-paid-amount(input.amount)),gatewayTriggered:false});return payment;
  });
}
export async function receiptDraft(actor:AccessProfile,raw:unknown) {
  const input=z.object({paymentId:z.string(),saleId:z.string()}).strict().parse(raw);
  return serializable(async tx=>{
    const payment=await tx.paymentRecord.findUnique({where:{id:input.paymentId},include:{method:true,allocations:{where:{saleId:input.saleId},include:{sale:{include:{items:true}}}}}});
    if(!payment||payment.state!=='POSTED'||payment.demoScope||!payment.allocations.length)throw new HttpError(422,'ALLOCATED_PAYMENT_REQUIRED');
    const sale=payment.allocations[0].sale,company=sale.companySnapshot as unknown as ReturnType<typeof currentCompanySnapshot>,client=sale.customerSnapshot as {client?:string;address?:string;email?:string};
    const body=JSON.stringify({draft:{client:client.client||'',attention:'',email:client.email||'',address:client.address||'',project:'',date:payment.receivedAt.toISOString().slice(0,10),validUntil:'',items:sale.items.map(i=>i.snapshot),discount:sale.discount.toFixed(2),taxPercent:sale.taxPercent.toString(),charges:sale.charges.toFixed(2),terms:'',paymentTerms:'',deliveryTerms:'',notes:'',kind:'RECEIPT',sourceQuotation:null,payments:[{id:payment.id,amount:payment.allocations[0].amount.toFixed(2),method:payment.method.code,state:'POSTED',date:payment.receivedAt.toISOString().slice(0,10),reference:payment.reference,demo:false}],issuer:'',demo:false}});
    const doc=await tx.businessDocument.create({data:{kind:'RECEIPT',customerId:sale.customerId,versions:{create:{revision:1,status:'DRAFT',authorId:actor.id,subject:'Payment receipt',body,locale:'en',recipientSnapshot:sale.customerSnapshot as Prisma.InputJsonValue,companySnapshot:company,senderSnapshot:{},contentHash:hash({body,company})}}},include:{versions:true}});
    await tx.commercialDocument.create({data:{saleId:sale.id,paymentId:payment.id,documentVersionId:doc.versions[0].id,kind:'RECEIPT',financialSnapshot:{amount:payment.allocations[0].amount.toFixed(2),paymentReference:payment.reference}}});
    await audit(tx,actor.id,'receipt.draft.create','DocumentVersion',doc.versions[0].id,{paymentId:payment.id,saleId:sale.id});return doc;
  });
}
export async function documentFromSale(actor:AccessProfile,raw:unknown){
 const input=z.object({saleId:z.string(),kind:z.enum(['MEMO','INVOICE'])}).strict().parse(raw);
 return serializable(async tx=>{
  const sale=await tx.sale.findUnique({where:{id:input.saleId},include:{documents:{include:{documentVersion:true}},allocations:{include:{payment:{include:{method:true}}}}}});
  if(!sale||sale.state!=='COMMITTED'||sale.demoScope)throw new HttpError(422,'COMMITTED_SALE_REQUIRED');
  if((await saleAdjustments(tx,sale.id)).credit.gt(0))throw new HttpError(422,'ADJUSTED_SALE_REQUIRES_ORIGINAL_DOCUMENT_AND_RETURN_RECORD');
  const source=sale.documents.find(doc=>['MEMO','INVOICE'].includes(doc.kind));if(!source)throw new HttpError(422,'SOURCE_DOCUMENT_REQUIRED');
  const payments=sale.allocations.filter(a=>a.payment.state==='POSTED').map(a=>({id:a.payment.id,amount:a.amount.toFixed(2),method:a.payment.method.code,state:'POSTED',date:a.payment.receivedAt.toISOString().slice(0,10),reference:a.payment.reference,demo:false}));
  const paid=payments.reduce((total,p)=>total+amount(p.amount),BigInt(0)),balance=amount(sale.total.toFixed(2))-paid;
  if(input.kind==='MEMO'&&(balance!==BigInt(0)||!payments.length||payments.some(p=>p.method!=='CASH')))throw new HttpError(422,'FULL_CASH_PAYMENT_REQUIRED');
  const draft={...JSON.parse(source.documentVersion.body).draft,kind:input.kind,payments,demo:false},body=JSON.stringify({draft}),company=sale.companySnapshot;
  const doc=await tx.businessDocument.create({data:{kind:input.kind,customerId:sale.customerId,versions:{create:{revision:1,status:'DRAFT',authorId:actor.id,subject:input.kind==='MEMO'?'Cash memo':'Invoice',body,locale:'en',recipientSnapshot:sale.customerSnapshot as Prisma.InputJsonValue,companySnapshot:company as Prisma.InputJsonValue,senderSnapshot:{},contentHash:hash({body,company})}}},include:{versions:true}});
  await tx.commercialDocument.create({data:{saleId:sale.id,documentVersionId:doc.versions[0].id,kind:input.kind,financialSnapshot:{total:sale.total.toFixed(2),paid:decimal(paid),balance:decimal(balance)}}});
  await audit(tx,actor.id,'document.from.sale','DocumentVersion',doc.versions[0].id,{saleId:sale.id,kind:input.kind,saleCreated:false});return doc;
 });
}
export async function archiveQuotation(actor:AccessProfile,id:string,raw:unknown){
 z.object({confirm:z.literal(true)}).strict().parse(raw);
 return serializable(async tx=>{
  const old=await tx.quotation.findUnique({where:{id}});
  if(!old||old.archivedAt)throw new HttpError(404,'QUOTATION_NOT_FOUND');
  await tx.quotation.update({where:{id},data:{archivedAt:new Date()}});
  await audit(tx,actor.id,'quotation.archive','Quotation',id,{number:old.number});
  return {id,archived:true};
 });
}
export async function archiveCommercialDocument(actor:AccessProfile,id:string,raw:unknown){
 const input=z.object({confirm:z.literal(true),reason:z.string().trim().min(5).max(500)}).strict().parse(raw);
 return serializable(async tx=>{
  const old=await tx.businessDocument.findUnique({where:{id}});
  if(!old||old.archivedAt)throw new HttpError(404,'DOCUMENT_NOT_FOUND');
  const linked=await tx.commercialDocument.findFirst({where:{documentVersion:{documentId:id}},select:{saleId:true}});
  let documentIds=[id],saleId:string|null=null,paidAmount='0.00';
  if(linked){
   const sale=await tx.sale.findUnique({where:{id:linked.saleId},include:{items:{include:{deliveries:true}},allocations:{include:{payment:true}}}});
   if(!sale||sale.state!=='COMMITTED'||!['MEMO','INVOICE'].includes(old.kind))throw new HttpError(409,'RECORDED_DOCUMENT_IMMUTABLE');
   const saleDocuments=await tx.commercialDocument.findMany({where:{saleId:sale.id},include:{documentVersion:{include:{document:true}}}});
   documentIds=[...new Set(saleDocuments.map(link=>link.documentVersion.documentId))];
   const delivered=new Map<string,Prisma.Decimal>();
   for(const item of sale.items){
    if(!item.productId)continue;
    const quantity=item.deliveries.reduce((sum,row)=>sum.add(row.quantity),new Prisma.Decimal(0));
    delivered.set(item.productId,(delivered.get(item.productId)||new Prisma.Decimal(0)).add(quantity));
   }
   let stockOwnerFound=false;
   for(const documentId of documentIds){
    const document=saleDocuments.find(link=>link.documentVersion.documentId===documentId)?.documentVersion.document;
    if(!document||document.archivedAt)continue;
    if(document.kind==='MEMO'||document.kind==='INVOICE'){
     const prior=await tx.stockMovement.findFirst({where:{idempotencyKey:{startsWith:`doc:${documentId}:`}},select:{id:true}});
     if(prior){
      await reconcileDocumentStock(tx,actor,documentId,'archive',`Restored from deleted ${document.kind}`,stockOwnerFound?new Map():delivered);
      stockOwnerFound=true;
     }
    }
    await tx.businessDocument.update({where:{id:documentId},data:{archivedAt:new Date()}});
    await audit(tx,actor.id,'document.archive','BusinessDocument',documentId,{kind:document.kind,reference:document.reference,saleId:sale.id,reason:input.reason});
   }
   paidAmount=decimal(sale.allocations.filter(row=>row.payment.state==='POSTED').reduce((sum,row)=>sum+amount(row.amount.toFixed(2)),BigInt(0)));
   await tx.sale.update({where:{id:sale.id},data:{state:'VOIDED'}});
   await audit(tx,actor.id,'sale.void','Sale',sale.id,{documentIds,reason:input.reason,excludedPaidAmount:paidAmount});
   saleId=sale.id;
  }else{
   if(old.kind==='MEMO'||old.kind==='INVOICE')await reconcileDocumentStock(tx,actor,id,'archive',`Restored from deleted ${old.kind}`,new Map());
   await tx.businessDocument.update({where:{id},data:{archivedAt:new Date()}});
   await audit(tx,actor.id,'document.archive','BusinessDocument',id,{kind:old.kind,reference:old.reference,reason:input.reason});
  }
  return {id,archived:true,saleId,documentIds,excludedPaidAmount:paidAmount};
 });
}
