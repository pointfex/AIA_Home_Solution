// Exercise real commercial handlers with in-memory persistence; never connect to a database.
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {fileURLToPath} from 'node:url';
import {Prisma} from '@prisma/client';
import {emptyQuotation} from '../lib/business/quotation-draft.ts';

const root=new URL('../',import.meta.url);
const mocks=new Map([
 ['server-only',''],
 [new URL('lib/prisma.ts',root).href,'export const prisma={};'],
 [new URL('lib/business/company-settings.ts',root).href,'export const currentCompanySnapshot=()=>({name:"Synthetic company",address:"Fixture",phone:"",email:"",logo:"",documentFooter:""});'],
 [new URL('lib/server/returns.ts',root).href,'export const saleAdjustments=()=>({});'],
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
 const state={stock:dec(10),documents:[],movements:[],audits:[],availability:[],completed:[],sales:[],links:[],deliveries:[]};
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
   create:async({data})=>{assert(!state.movements.some(row=>row.idempotencyKey===data.idempotencyKey));state.movements.push(data);return data;},
  },
  businessDocument:{
   findUnique:async({where})=>state.documents.find(row=>row.id===where.id),
   create:async({data})=>{const row={...data,id:'document-'+state.documents.length,versions:[]};if(data.versions)row.versions=[{...data.versions.create,id:'challan-version',documentId:row.id}];state.documents.push(row);return row;},
   update:async({where,data})=>Object.assign(state.documents.find(row=>row.id===where.id),data),
  },
  documentVersion:{
   create:async({data})=>{const row={...data,id:'version-'+data.documentId+'-'+data.revision};state.documents.find(doc=>doc.id===data.documentId).versions.unshift(row);return row;},
   findUnique:async({where})=>{const doc=state.documents.find(row=>row.versions.some(version=>version.id===where.id));return doc?{...doc.versions.find(row=>row.id===where.id),document:doc,commercial:state.links.find(row=>row.documentVersionId===where.id)||null}:null;},
   findFirst:async({where})=>latest(where.documentId),
  },
  auditLog:{findFirst:async()=>state.audits.find(row=>row.action==='document.draft.save')||null},
  commercialDocument:{
   findFirst:async({where})=>state.links.find(row=>where.documentVersionId?row.documentVersionId===where.documentVersionId:state.documents.find(doc=>doc.id===where.documentVersion.documentId)?.versions.some(version=>version.id===row.documentVersionId))||null,
   create:async({data})=>{state.links.push(data);return data;},
  },
  sale:{
   create:async({data})=>{const row={...data,id:'sale',demoScope:null,items:data.items.create.map((item,i)=>({...item,id:'item-'+i,quantity:dec(item.quantity),deliveries:[]}))};state.sales.push(row);return row;},
   update:async({where,data})=>Object.assign(state.sales.find(row=>row.id===where.id),data),
   findUnique:async({where})=>{const row=state.sales.find(row=>where.id?row.id===where.id:row.idempotencyKey===where.idempotencyKey);return row?{...row,items:row.items.map(item=>({...item,deliveries:[...item.deliveries]})),documents:state.links.filter(link=>link.saleId===row.id).map(link=>({...link,documentVersion:state.documents.flatMap(doc=>doc.versions).find(version=>version.id===link.documentVersionId)}))}:null;},
  },
  deliveryRecord:{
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
test('memo and invoice edits preserve request links and reconcile only the stock difference; archive restores stock',async()=>{
 for(const kind of ['MEMO','INVOICE']){
  const state=fixture(),payload=input(kind);
  payload.draft.items.push({...payload.draft.items[0],id:'duplicate',code:'QA-1',quantity:'1'});
  const first=await commercial.saveCommercialDraft(actor,payload);
  assert.equal(state.stock.toString(),'7');
  const edited={...input(kind,'1'),id:first.id,expectedRevision:1};delete edited.requestId;
  await commercial.saveCommercialDraft(actor,edited);
  assert.equal(state.stock.toString(),'9');
  assert.equal(JSON.parse(state.documents[0].versions[0].body).requestId,'request-1');
  await assert.rejects(commercial.saveCommercialDraft(actor,{...edited,requestId:'other-request',expectedRevision:2}),/DOCUMENT_REQUEST_IMMUTABLE/);
  assert.equal(state.stock.toString(),'9');
  await commercial.archiveCommercialDocument(actor,first.id,{confirm:true});
  assert.equal(state.stock.toString(),'10');
  assert(state.documents[0].archivedAt instanceof Date);
 }
});
test('strict contact validation, stock limits and inventory permissions all remain enforced',async()=>{
 const state=fixture(),payload=input();
 await assert.rejects(commercial.saveCommercialDraft(actor,{...payload,draft:{...payload.draft,phone:''}}));
 await assert.rejects(commercial.saveCommercialDraft(actor,input('MEMO','11')),/INSUFFICIENT_STOCK/);
 await assert.rejects(commercial.saveCommercialDraft({...actor,kind:'STAFF'},payload),/PERMISSION_DENIED/);
 assert.equal(state.stock.toString(),'10');
});
test('saved draft orders remain recordable; partial and full delivery do not deduct document stock twice',async()=>{
 const state=fixture(),saved=await commercial.saveCommercialDraft(actor,input());
 const order=await commercial.commitSale(actor,{versionId:saved.versionId,idempotencyKey:crypto.randomUUID(),confirm:true});
 assert.equal(order.state,'COMMITTED');assert.equal(order.items[0].productId,'product');
 assert.equal(state.stock.toString(),'8');
 for(let i=0;i<2;i++){
  await commercial.recordDelivery(actor,{saleId:order.id,idempotencyKey:crypto.randomUUID(),confirm:true,deliveredAt:'2026-12-17T12:00:00Z',evidenceRef:'Synthetic delivery',items:[{saleItemId:order.items[0].id,quantity:'1'}]});
  assert.equal(state.stock.toString(),'8');
  assert.deepEqual(state.completed,i?['request-1']:[]);
 }
});
