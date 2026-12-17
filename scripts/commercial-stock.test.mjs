// Exercise real commercial handlers with in-memory persistence; never connect to a database.
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {fileURLToPath} from 'node:url';
import {Prisma} from '@prisma/client';
import {emptyQuotation} from '../lib/business/quotation-draft.ts';
import {renderSalesDocument} from '../lib/business/documents.ts';
import {paymentMethodOptions} from '../lib/business/payment-methods.ts';

const root=new URL('../',import.meta.url);
const mocks=new Map([
 ['server-only',''],
 [new URL('lib/prisma.ts',root).href,'export const prisma={};'],
 [new URL('lib/business/company-settings.ts',root).href,'export const currentCompanySnapshot=()=>({name:"Synthetic company",address:"Fixture",phone:"",email:"",logo:"",documentFooter:""});'],
 [new URL('lib/server/returns.ts',root).href,'export const saleAdjustments=()=>globalThis.__commercialStock.adjustments;'],
 [new URL('lib/server/catalog.ts',root).href,'export async function syncProductAvailability(_tx,id,quantity){globalThis.__commercialStock.availability.push([id,quantity.toString()]);}'],
 [new URL('lib/server/request-completion.ts',root).href,'export async function completeRequestAfterWork(_tx,_actor,id){globalThis.__commercialStock.completed.push(id);}'],
 [new URL('lib/server/security.ts',root).href,`export class HttpError extends Error{constructor(status,code){super(code);this.status=status;}}
 export async function serializable(fn){return fn(globalThis.__commercialStock.tx);}
 export async function audit(_tx,_actor,action,_type,_id,metadata){globalThis.__commercialStock.audits.push({action,metadata});return {id:'audit'};}`],
]);
const hooks=registerHooks({resolve(specifier,context,next){
 let url=specifier;
 if(specifier.startsWith('@/'))url=new URL(specifier.slice(2),root).href;
 else if(specifier.startsWith('.'))url=new URL(specifier,context.parentURL).href;
 if(url.startsWith('file:')&&!/\.[cm]?[jt]sx?$/.test(url)&&existsSync(fileURLToPath(url)+'.ts'))url+='.ts';
 if(mocks.has(url))return {url:'data:text/javascript,'+encodeURIComponent(mocks.get(url)),shortCircuit:true};
 return next(url,context);
}});
let commercial;
try{commercial=await import('../lib/server/commercial.ts');}finally{hooks.deregister();}
const actor={id:'qa-admin',kind:'ADMIN',active:true,root:false,customerOnly:false,roles:['Admin'],allowed:[],denied:[]};
const dec=value=>new Prisma.Decimal(value);
function fixture(){
 const state={stock:dec(10),documents:[],movements:[],audits:[],availability:[],completed:[],sales:[],links:[],deliveries:[],allocations:[],returns:[],payments:[],methods:[{id:'cash-method',code:'CASH',label:'Cash',active:true}],adjustments:{credit:dec(0),refunded:dec(0)}};
 const latest=id=>state.documents.find(row=>row.id===id)?.versions[0];
 const tx={
  $queryRaw:async()=>[{value:BigInt(1)}],
  companySettings:{findUnique:async()=>null},
  customerRequest:{findUnique:async({where})=>({id:where.id,customerId:null,archivedAt:null})},
  product:{findMany:async()=>[{id:'product',sku:'QA-1',unit:'pcs'}]},
  inventory:{
   findUnique:async()=>({quantity:state.stock,product:{archivedAt:null}}),
   update:async({data})=>{state.stock=data.quantity.decrement?state.stock.sub(data.quantity.decrement):state.stock.add(data.quantity.increment);return {quantity:state.stock};},
  },
  stockMovement:{
   findMany:async({where})=>state.movements.filter(row=>(where.OR||[where]).some(filter=>row.idempotencyKey.startsWith(filter.idempotencyKey.startsWith))),
   findFirst:async({where})=>state.movements.find(row=>row.idempotencyKey.startsWith(where.idempotencyKey.startsWith))||null,
   create:async({data})=>{assert(!state.movements.some(row=>row.idempotencyKey===data.idempotencyKey));state.movements.push(data);return data;},
  },
  businessDocument:{
   findUnique:async({where})=>state.documents.find(row=>row.id===where.id),
   create:async({data})=>{const row={...data,id:'document-'+state.documents.length,versions:[]};if(data.versions)row.versions=[{...data.versions.create,id:'challan-version',documentId:row.id}];state.documents.push(row);return row;},
   update:async({where,data})=>Object.assign(state.documents.find(row=>row.id===where.id),data),
  },
  documentVersion:{
   create:async({data})=>{const row={...data,id:'version-'+data.documentId+'-'+data.revision};state.documents.find(doc=>doc.id===data.documentId).versions.unshift(row);return row;},
   update:async({where,data})=>Object.assign(state.documents.flatMap(doc=>doc.versions).find(row=>row.id===where.id),data),
   findUnique:async({where})=>{const doc=state.documents.find(row=>row.versions.some(version=>version.id===where.id));return doc?{...doc.versions.find(row=>row.id===where.id),document:doc,commercial:state.links.find(row=>row.documentVersionId===where.id)||null}:null;},
   findFirst:async({where})=>latest(where.documentId),
  },
  auditLog:{findFirst:async()=>state.audits.find(row=>row.action==='document.draft.save')||null},
  commercialDocument:{
   findFirst:async({where})=>state.links.find(row=>{
    if(where.saleId&&row.saleId!==where.saleId)return false;
    if(where.documentVersionId)return row.documentVersionId===where.documentVersionId;
    if(where.documentVersion?.documentId?.not)return !state.documents.find(doc=>doc.id===where.documentVersion.documentId.not)?.versions.some(version=>version.id===row.documentVersionId);
    return state.documents.find(doc=>doc.id===where.documentVersion.documentId)?.versions.some(version=>version.id===row.documentVersionId);
   })||null,
   create:async({data})=>{const row={...data,id:'link-'+state.links.length};state.links.push(row);return row;},
   findMany:async({where})=>state.links.filter(row=>row.saleId===where.saleId).map(row=>({...row,documentVersion:(()=>{const doc=state.documents.find(doc=>doc.versions.some(version=>version.id===row.documentVersionId));return {...doc.versions.find(version=>version.id===row.documentVersionId),document:doc};})()})),
   update:async({where,data})=>Object.assign(state.links.find(row=>where.id?row.id===where.id:row.documentVersionId===where.documentVersionId),data),
  },
  paymentMethod:{
   findUnique:async({where})=>state.methods.find(row=>where.id?row.id===where.id:row.code===where.code)||null,
   upsert:async({where,create})=>{let row=state.methods.find(row=>row.code===where.code);if(!row){row={...create,id:'method-'+where.code};state.methods.push(row);}return row;},
  },
  paymentRecord:{findUnique:async({where})=>state.payments.find(row=>row.idempotencyKey===where.idempotencyKey)||null,create:async({data})=>{const row={...data,id:'payment-'+state.payments.length,amount:dec(data.amount),receivedAt:data.receivedAt,allocations:[data.allocations.create]};state.payments.push(row);state.allocations.push({...data.allocations.create,paymentId:row.id});return row;}},
  sale:{
   create:async({data})=>{const row={...data,id:'sale',demoScope:null,total:dec(data.total),items:data.items.create.map((item,i)=>({...item,id:'item-'+i,quantity:dec(item.quantity),deliveries:[]}))};state.sales.push(row);return row;},
   update:async({where,data})=>Object.assign(state.sales.find(row=>row.id===where.id),data),
   findUnique:async({where})=>{const row=state.sales.find(row=>where.id?row.id===where.id:row.idempotencyKey===where.idempotencyKey);return row?{...row,items:row.items.map(item=>({...item,deliveries:[...item.deliveries]})),allocations:state.allocations.filter(a=>a.saleId===row.id).map(a=>({...a,amount:dec(a.amount||'0'),payment:state.payments.find(p=>p.id===a.paymentId)||{state:'POSTED'}})),documents:state.links.filter(link=>link.saleId===row.id).map(link=>({...link,documentVersion:state.documents.flatMap(doc=>doc.versions).find(version=>version.id===link.documentVersionId)}))}:null;},
  },
  paymentAllocation:{findFirst:async({where})=>state.allocations.find(row=>row.saleId===where.saleId)||null},
  saleReturn:{findFirst:async({where})=>state.returns.find(row=>row.saleId===where.saleId)||null},
  deliveryRecord:{
   findFirst:async({where})=>state.deliveries.find(row=>row.saleId===where.saleId)||null,
   findUnique:async({where})=>state.deliveries.find(row=>row.idempotencyKey===where.idempotencyKey),
   create:async({data})=>{const row={...data,id:'delivery-'+state.deliveries.length};state.deliveries.push(row);return row;},
  },
  deliveryItem:{create:async({data})=>{state.sales[0].items.find(row=>row.id===data.saleItemId).deliveries.push(data);return {...data,id:data.deliveryId+':'+data.saleItemId};}},
 };
 state.tx=tx;globalThis.__commercialStock=state;return state;
}
function input(kind='MEMO',quantity='2'){
 return {kind,expectedRevision:0,requestId:'request-1',sourceQuotationVersionId:null,issuer:'QA',draft:{...emptyQuotation(),date:'2026-12-17',client:'Synthetic client',phone:'01712345678',items:[{id:'line',code:' QA-1 ',description:'Test product',unit:'pcs',quantity,unitPrice:'100'}]}};
}
test('standard payment choices work without prior payment method setup',async()=>{
 const choices=paymentMethodOptions([]);
 assert.deepEqual(choices.map(row=>[row.id,row.label]),[['CASH','Cash'],['MOBILE_FINANCE','bKash'],['BANK_TRANSFER','Bank transfer']]);
 assert.equal(paymentMethodOptions([{id:'saved',code:'CASH',label:'Cash register',active:false}])[0].active,false);
 assert.deepEqual(paymentMethodOptions([{id:'custom-1',code:'CARD',label:'Card',active:true}]).map(row=>row.code),['CASH','MOBILE_FINANCE','BANK_TRANSFER','CARD']);
 const state=fixture();state.methods=[];
 await commercial.saveCommercialDraft(actor,{...input('INVOICE','10'),initialPayment:{amount:'500.00',methodId:'CASH',fullPayment:false}});
 assert.deepEqual(state.methods.map(row=>row.code),['CASH']);
 const payment={saleId:state.sales[0].id,methodId:'MOBILE_FINANCE',amount:'250.00',receivedAt:'2026-12-18T10:00:00.000Z',idempotencyKey:crypto.randomUUID(),confirm:true};
 const first=await commercial.recordPayment(actor,payment);
 const auditsBeforeReplay=state.audits.length;
 assert.equal((await commercial.recordPayment(actor,payment)).id,first.id);
 assert.equal(state.audits.length,auditsBeforeReplay);
 await commercial.recordPayment(actor,{...payment,methodId:'BANK_TRANSFER',amount:'250.00',idempotencyKey:crypto.randomUUID()});
 assert.deepEqual(state.methods.map(row=>row.code),['CASH','MOBILE_FINANCE','BANK_TRANSFER']);
 assert.equal(state.audits.filter(row=>row.action==='payment_method.save').length,3);
 assert.equal(state.links[0].financialSnapshot.balance,'0.00');
});
test('memo and invoice saves record one committed order and can void the recorded document',async()=>{
 for(const kind of ['MEMO','INVOICE']){
  const state=fixture(),payload=input(kind);
  payload.draft.items.push({...payload.draft.items[0],id:'duplicate',code:'QA-1',quantity:'1'});
  const first=await commercial.saveCommercialDraft(actor,payload);
  assert.equal(state.stock.toString(),'7');
  assert.equal(state.sales.length,1);
  assert.equal(state.sales[0].state,'COMMITTED');
  assert.equal(state.links[0].documentVersionId,first.versionId);
  assert.equal(JSON.parse(state.documents[0].versions[0].body).requestId,'request-1');
  const edited={...input(kind,'1'),id:first.id,expectedRevision:1};delete edited.requestId;
  await assert.rejects(commercial.saveCommercialDraft(actor,edited),/RECORDED_DOCUMENT_IMMUTABLE/);
  await commercial.archiveCommercialDocument(actor,first.id,{confirm:true,reason:'Customer cancelled the order'});
  assert.equal(state.stock.toString(),'10');
  assert.equal(state.sales[0].state,'VOIDED');
  assert(state.documents[0].archivedAt);
 }
});
test('deleting a paid order removes its payment from active accounts and records the reason',async()=>{
 const state=fixture(),saved=await commercial.saveCommercialDraft(actor,{...input('INVOICE','2'),initialPayment:{amount:'100.00',methodId:'cash-method',fullPayment:false}});
 await assert.rejects(commercial.archiveCommercialDocument(actor,saved.id,{confirm:true,reason:'bad'}));
 const result=await commercial.archiveCommercialDocument(actor,saved.id,{confirm:true,reason:'Customer cancelled the order'});
 assert.equal(result.excludedPaidAmount,'100.00');
 assert.equal(state.sales[0].state,'VOIDED');
 assert.equal(state.stock.toString(),'10');
 assert.equal(state.payments[0].state,'POSTED');
 assert.equal(state.audits.find(row=>row.action==='sale.void').metadata.reason,'Customer cancelled the order');
});
test('deleting a delivered order restores only undelivered stock',async()=>{
 const state=fixture(),saved=await commercial.saveCommercialDraft(actor,input());
 state.sales[0].items[0].deliveries.push({quantity:dec(1)});
 await commercial.archiveCommercialDocument(actor,saved.id,{confirm:true,reason:'Customer cancelled remaining items'});
 assert.equal(state.stock.toString(),'9');
 assert.equal(state.sales[0].state,'VOIDED');
});
test('deleting a sale archives its linked receipt and retains return history',async()=>{
 const state=fixture(),saved=await commercial.saveCommercialDraft(actor,input());
 state.documents.push({id:'receipt-document',kind:'RECEIPT',reference:'RCT-TEST',archivedAt:null,versions:[{id:'receipt-version',documentId:'receipt-document',revision:1}]});
 state.links.push({id:'receipt-link',saleId:state.sales[0].id,documentVersionId:'receipt-version',kind:'RECEIPT'});
 state.returns.push({id:'return',saleId:state.sales[0].id,state:'POSTED'});
 const result=await commercial.archiveCommercialDocument(actor,saved.id,{confirm:true,reason:'Order cancelled after return'});
 assert.deepEqual(new Set(result.documentIds),new Set([saved.id,'receipt-document']));
 assert(state.documents.every(row=>row.archivedAt));
 assert.equal(state.returns.length,1);
 assert.equal(state.sales[0].state,'VOIDED');
});
test('partial and full payments are recorded with the order and reflected in the saved PDF data',async()=>{
 for(const [fullPayment,paid,due] of [[false,'500.00','500.00'],[true,'1000.00','0.00']]){
  const state=fixture(),saved=await commercial.saveCommercialDraft(actor,{...input('INVOICE','10'),initialPayment:{amount:fullPayment?'0':paid,methodId:'cash-method',fullPayment}});
  const draft=JSON.parse(state.documents[0].versions[0].body).draft;
  assert.equal(state.sales[0].state,'COMMITTED');
  assert.equal(state.payments.length,1);
  assert.equal(draft.payments[0].amount,paid);
  assert.equal(state.links[0].financialSnapshot.balance,due);
  const pdf=renderSalesDocument(draft,state.documents[0].versions[0].companySnapshot);
  assert.match(pdf,new RegExp(`BDT ${due}`));
  assert.match(pdf,fullPayment?/>Paid</:/>Partially paid</);
  if(fullPayment)assert.doesNotMatch(pdf,/>Unpaid</);
  await commercial.archiveCommercialDocument(actor,saved.id,{confirm:true,reason:'Customer cancelled the order'});
  assert.equal(state.sales[0].state,'VOIDED');
 }
});
test('a later payment reduces due and changes the saved draft PDF to Paid',async()=>{
 const state=fixture();
 await commercial.saveCommercialDraft(actor,{...input('INVOICE','10'),initialPayment:{amount:'500.00',methodId:'cash-method',fullPayment:false}});
 await commercial.recordPayment(actor,{saleId:state.sales[0].id,methodId:'cash-method',amount:'500.00',receivedAt:'2026-12-18T10:00:00.000Z',idempotencyKey:crypto.randomUUID(),confirm:true});
 const draft=JSON.parse(state.documents[0].versions[0].body).draft;
 assert.equal(draft.payments.length,2);
 assert.equal(state.links[0].financialSnapshot.balance,'0.00');
 assert.equal(state.payments.length,2);
 assert.match(renderSalesDocument(draft,state.documents[0].versions[0].companySnapshot),/>Paid</);
});
test('later payment preserves an issued PDF and creates a current paid draft revision',async()=>{
 const state=fixture();
 await commercial.saveCommercialDraft(actor,{...input('INVOICE','10'),initialPayment:{amount:'500.00',methodId:'cash-method',fullPayment:false}});
 const issued=state.documents[0].versions[0],original=issued.body;issued.issuedAt=new Date();
 await commercial.recordPayment(actor,{saleId:state.sales[0].id,methodId:'cash-method',amount:'500.00',receivedAt:'2026-12-18T10:00:00.000Z',idempotencyKey:crypto.randomUUID(),confirm:true});
 assert.equal(issued.body,original);
 assert.equal(state.documents[0].versions[0].revision,2);
 assert.equal(state.links.length,2);
 assert.match(renderSalesDocument(JSON.parse(state.documents[0].versions[0].body).draft,state.documents[0].versions[0].companySnapshot),/>Paid</);
});
test('strict contact validation, stock limits and inventory permissions all remain enforced',async()=>{
 const state=fixture(),payload=input();
 await assert.rejects(commercial.saveCommercialDraft(actor,{...payload,draft:{...payload.draft,phone:''}}));
 await assert.rejects(commercial.saveCommercialDraft(actor,input('MEMO','11')),/INSUFFICIENT_STOCK/);
 await assert.rejects(commercial.saveCommercialDraft({...actor,kind:'STAFF'},payload),/PERMISSION_DENIED/);
 assert.equal(state.stock.toString(),'10');
});
test('saved orders are available immediately; delivery does not deduct document stock twice',async()=>{
 const state=fixture(),saved=await commercial.saveCommercialDraft(actor,input());
 const order=state.sales[0];
 assert.equal(order.state,'COMMITTED');assert.equal(order.items[0].productId,'product');
 await assert.rejects(commercial.commitSale(actor,{versionId:saved.versionId,idempotencyKey:crypto.randomUUID(),confirm:true}),/SALE_ALREADY_RECORDED/);
 assert.equal(state.stock.toString(),'8');
 for(let i=0;i<2;i++){
  await commercial.recordDelivery(actor,{saleId:order.id,idempotencyKey:crypto.randomUUID(),confirm:true,deliveredAt:'2026-12-17T12:00:00Z',evidenceRef:'Synthetic delivery',items:[{saleItemId:order.items[0].id,quantity:'1'}]});
  assert.equal(state.stock.toString(),'8');
  assert.deepEqual(state.completed,i?['request-1']:[]);
 }
});
