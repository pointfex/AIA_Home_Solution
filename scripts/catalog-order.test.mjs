import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {fileURLToPath} from 'node:url';
import '@prisma/client';

const root=new URL('../',import.meta.url);
const mocks=new Map([
 ['server-only',''],
 [new URL('lib/prisma.ts',root).href,'export const prisma={};'],
 [new URL('lib/business/company-settings.ts',root).href,'export const companySettings={};'],
 [new URL('lib/server/media-validation.ts',root).href,'export async function publicMediaReferences(){}'],
 [new URL('lib/server/security.ts',root).href,`export class HttpError extends Error{constructor(status,code){super(code);this.status=status;}}
 export async function serializable(fn){return fn(globalThis.__catalogOrder.tx);}
 export async function audit(_tx,_actor,action){globalThis.__catalogOrder.audits.push(action);}`],
]);
const hooks=registerHooks({resolve(specifier,context,next){
 let url=specifier;
 if(specifier.startsWith('@/'))url=new URL(specifier.slice(2),root).href;
 else if(specifier.startsWith('.'))url=new URL(specifier,context.parentURL).href;
 if(url.startsWith('file:')&&!/\.[cm]?[jt]sx?$/.test(url)&&existsSync(fileURLToPath(url)+'.ts'))url+='.ts';
 if(mocks.has(url))return {url:'data:text/javascript,'+encodeURIComponent(mocks.get(url)),shortCircuit:true};
 return next(url,context);
}});
let reorderCatalog,saveProductPriceVisibility;
try{({reorderCatalog,saveProductPriceVisibility}=await import('../lib/server/catalog.ts'));}finally{hooks.deregister();}
const actor={id:'qa',kind:'ADMIN',active:true,root:false,customerOnly:false,roles:['Admin'],allowed:[],denied:[]};
function fixture(){
 const category=[
  {id:'b',slug:'alpha',parentId:null,status:'PUBLISHED',sortOrder:0,revision:2},
  {id:'a',slug:'beta',parentId:null,status:'PUBLISHED',sortOrder:0,revision:2},
  {id:'c',slug:'child-a',parentId:'b',status:'DRAFT',sortOrder:0,revision:2},
  {id:'d',slug:'child-b',parentId:'b',status:'PUBLISHED',sortOrder:0,revision:2},
  {id:'e',slug:'other-child',parentId:'a',status:'PUBLISHED',sortOrder:8,revision:2},
  {id:'qa',slug:'local-qa-hidden',parentId:null,status:'PUBLISHED',sortOrder:0,revision:2},
  {id:'z',slug:'archived',parentId:null,status:'ARCHIVED',sortOrder:0,revision:2},
 ];
 const service=['a','b','c'].map(id=>({id,status:'PUBLISHED',sortOrder:0,revision:1,draft:{name:id},publicData:{name:id}}));
 const model=rows=>({
  findUnique:async({where})=>rows.find(row=>row.id===where.id),
  findMany:async({where})=>rows.filter(row=>row.status!=='ARCHIVED'&&(!where.NOT||!row.slug.startsWith(where.NOT.slug.startsWith))&&(!Object.hasOwn(where,'parentId')||where.parentId===row.parentId)).map(row=>({...row})),
  update:async({where,data})=>{const row=rows.find(row=>row.id===where.id);row.sortOrder=data.sortOrder;row.revision+=data.revision.increment;return row;},
 });
 globalThis.__catalogOrder={tx:{category:model(category),service:model(service)},audits:[]};
 return {category,service};
}
test('category arrows resolve tied ranks and keep children with their parent',async()=>{
 const {category}=fixture();
 const result=await reorderCatalog(actor,'categories',{id:'a',revision:2,direction:'up'});
 assert.deepEqual(result.map(row=>row.id),['a','b']);
 assert.equal(category.find(row=>row.id==='b').sortOrder,1);
 assert.deepEqual(category.filter(row=>row.parentId).map(row=>[row.id,row.parentId,row.sortOrder]),[['c','b',0],['d','b',0],['e','a',8]]);
 await reorderCatalog(actor,'categories',{id:'d',revision:2,direction:'up'});
 assert.equal(category.find(row=>row.id==='c').sortOrder,1);
 assert.equal(category.find(row=>row.id==='e').sortOrder,8);
 assert.equal(category.find(row=>row.id==='z').revision,2);
 assert.equal(category.find(row=>row.id==='qa').revision,2);
 assert.deepEqual(globalThis.__catalogOrder.audits,['category.reorder','category.reorder']);
});
test('service arrows persist distinct ranks in both directions without editing content',async()=>{
 const {service}=fixture();
 const content=service.map(({id,draft,publicData,status})=>({id,draft,publicData,status}));
 const first=await reorderCatalog(actor,'services',{id:'a',revision:1,direction:'down'});
 assert.deepEqual(first.map(row=>row.id),['b','a','c']);
 assert.deepEqual(first.map(row=>row.sortOrder),[0,1,2]);
 const second=await reorderCatalog(actor,'services',{id:'a',revision:2,direction:'up'});
 assert.deepEqual(second.map(row=>row.id),['a','b','c']);
 assert.deepEqual(service.map(({id,draft,publicData,status})=>({id,draft,publicData,status})),content);
});
test('ordering rejects stale revisions, boundaries, archived rows, invalid payloads and missing permission',async()=>{
 fixture();
 await assert.rejects(reorderCatalog(actor,'categories',{id:'z',revision:2,direction:'down'}),/STALE_REVISION/);
 await assert.rejects(reorderCatalog(actor,'services',{id:'a',revision:0,direction:'down'}),/STALE_REVISION/);
 await assert.rejects(reorderCatalog(actor,'services',{id:'a',revision:1,direction:'up'}),/ORDER_BOUNDARY/);
 await assert.rejects(reorderCatalog(actor,'services',{id:'c',revision:1,direction:'down'}),/ORDER_BOUNDARY/);
 await assert.rejects(reorderCatalog(actor,'services',{id:'a',revision:1,direction:'down',status:'DRAFT'}));
 await assert.rejects(reorderCatalog({...actor,kind:'STAFF'},'services',{id:'a',revision:1,direction:'down'}),/PERMISSION_DENIED/);
 assert.deepEqual(globalThis.__catalogOrder.audits,[]);
});
test('a product without a unit price cannot enable public price visibility',async()=>{
 fixture();
 const row={id:'product',revision:1,archivedAt:null,draft:{priceVisibility:'hide'},publicData:{priceVisibility:'hide'},privatePrice:null};
 let updates=0;
 globalThis.__catalogOrder.tx.product={
  findUnique:async()=>row,
  update:async({data})=>{updates++;row.revision+=data.revision.increment;row.draft=data.draft;row.publicData=data.publicData;return row;},
 };
 await assert.rejects(saveProductPriceVisibility(actor,row.id,{revision:1,visibility:'show'}),/PRODUCT_PRICE_REQUIRED/);
 assert.equal(updates,0);
 row.privatePrice={unitPrice:'100.00'};
 await saveProductPriceVisibility(actor,row.id,{revision:1,visibility:'show'});
 assert.equal(row.draft.priceVisibility,'show');
 assert.equal(row.publicData.priceVisibility,'show');
 assert.equal(updates,1);
});
