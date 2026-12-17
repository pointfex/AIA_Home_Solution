// Real document-to-order UI and Staff refresh/delivery checks on the approved local target.
import assert from 'node:assert/strict';import {readFile,mkdir,writeFile} from 'node:fs/promises';import {randomUUID} from 'node:crypto';import {spawnSync} from 'node:child_process';import {PrismaClient} from '@prisma/client';import {chromium} from 'playwright-core';import {emptyQuotation} from '../lib/business/quotation-draft.ts';
const target=JSON.parse(await readFile('.tmp/bugfix-qa/target.json','utf8')),base=target.env.BETTER_AUTH_URL,url=new URL(target.env.DATABASE_URL);assert.equal(base,'http://localhost:3011');assert.equal(url.hostname,'127.0.0.1');assert.equal(url.port,'55439');assert.equal(url.pathname,'/aia_bugfix_qa');const inspected=spawnSync('docker',['inspect',target.containerId],{encoding:'utf8'});assert.equal(inspected.status,0);assert.equal(JSON.parse(inspected.stdout)[0].Config.Labels['aia.bugfix.qa'],target.label);
const db=new PrismaClient({datasourceUrl:target.env.DATABASE_URL,log:[]}),tag='order-'+randomUUID(),out='.tmp/bug-report-review/bug-10',checks=[],errors=[];let browser,admin,staff,adminPage,staffPage;
async function api(path,body,status=200,method=body?'POST':'GET',context=admin){const response=await context.request.fetch(base+'/api/admin/'+path,{method,headers:{Origin:base},...(body?{data:body}:{})});const result=await response.json();assert.equal(response.status(),status,path+': '+(result.error||''));return result;}
const draft={...emptyQuotation(),client:tag,phone:'01300000007',date:new Date().toISOString().slice(0,10),items:[{id:randomUUID(),code:'',description:'Isolated order work',unit:'pcs',quantity:'2',unitPrice:'100'}]};
const saveDoc=(extra={})=>api('documents',{expectedRevision:0,kind:'INVOICE',sourceQuotationVersionId:null,draft,issuer:'QA',...extra});
const commit=(versionId,key=randomUUID(),status=200,context=admin)=>api('sales/sale/commit',{versionId,idempotencyKey:key,confirm:true},status,'POST',context);
async function check(label,fn){await fn();checks.push(label);console.log('PASS',label);}
async function orderVisible(reference,status){await staffPage.waitForFunction(({reference,status})=>[...document.querySelectorAll('tbody tr')].some(row=>row.textContent.includes(reference)&&row.textContent.includes(status)),{reference,status},{timeout:35000});}
try{await mkdir(out,{recursive:true});browser=await chromium.launch({executablePath:'/snap/bin/chromium',headless:true,args:['--no-sandbox']});admin=await browser.newContext({storageState:'.tmp/bugfix-qa/browser-state.json',viewport:{width:1440,height:1000}});staff=await browser.newContext({storageState:'.tmp/bugfix-qa/staff-browser-state.json',viewport:{width:1440,height:1000}});adminPage=await admin.newPage();staffPage=await staff.newPage();for(const page of [adminPage,staffPage]){page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('Failed to load resource'))errors.push(m.text());});page.on('response',r=>{if(r.status()>=500)errors.push('HTTP '+r.status()+' '+new URL(r.url()).pathname);});}
await staffPage.goto(base+'/admin/orders');await staffPage.getByRole('button',{name:'Refresh orders',exact:true}).waitFor();
const parent=await db.customerRequest.create({data:{reference:tag,idempotencyKey:randomUUID(),kind:'PRODUCT_QUOTATION',status:'IN_REVIEW',requirements:'Isolated order workflow',contactSnapshot:{name:tag,phone:'+8801300000007'},guest:{create:{name:tag,phone:'+8801300000007'}}}}),before=await api('dashboard?days=30'),payments=await db.paymentRecord.count(),stock=await db.stockMovement.count(),doc=await saveDoc({requestId:parent.id});let sale;
await check('Saving an invoice automatically records one order without approval or another click',async()=>{
 const link=await db.commercialDocument.findFirstOrThrow({where:{documentVersionId:doc.versionId}});
 sale=await db.sale.findUniqueOrThrow({where:{id:link.saleId}});
 assert.equal(sale.state,'COMMITTED');assert.equal(Number(sale.total),200);
 await adminPage.goto(base+'/admin/sales-documents?kind=invoice&tab=documentation');const row=adminPage.locator('tbody tr').filter({hasText:tag});await row.getByText('Order recorded',{exact:true}).waitFor();assert.equal(await row.getByRole('button',{name:'Record order',exact:true}).count(),0);assert.equal(await row.getByRole('button',{name:/Delete/}).count(),1);
 assert.equal(await db.approvalRecord.count({where:{documentVersionId:doc.versionId}}),0);assert.equal(await db.paymentRecord.count(),payments);assert.equal(await db.stockMovement.count(),stock);assert.equal((await db.customerRequest.findUnique({where:{id:parent.id}})).status,'IN_REVIEW');assert.equal((await api('dashboard?days=30')).salesCount,before.salesCount+1);
});
await check('Staff sees the new order on focus with safe fields; duplicate commits cannot duplicate sales',async()=>{
 await staffPage.evaluate(()=>window.dispatchEvent(new Event('focus')));await orderVisible(sale.reference,'Awaiting delivery');const rows=await api('sales?id='+sale.id,undefined,200,'GET',staff);assert.equal(rows.length,1);assert.equal(rows[0].fulfilmentStatus,'Awaiting delivery');assert(!('items' in rows[0]));assert(!('customerSnapshot' in rows[0]));assert(!('allocations' in rows[0]));await commit(doc.versionId,randomUUID(),409);await commit(doc.versionId,randomUUID(),403,staff);assert.equal(await db.sale.count({where:{documents:{some:{documentVersionId:doc.versionId}}}}),1);
});
await check('Recorded invoice cannot be edited or recorded again',async()=>{
 await api('documents',{id:doc.id,expectedRevision:1,kind:'INVOICE',sourceQuotationVersionId:null,draft,issuer:'QA'},409,'PUT');
 await commit(doc.versionId,randomUUID(),409);
});
await check('Actual partial/full delivery updates Staff status and closes the linked request only on fulfillment',async()=>{
 const item=await db.saleItem.findFirstOrThrow({where:{saleId:sale.id}}),deliver=quantity=>api('sales/'+sale.id+'/deliver',{saleId:sale.id,idempotencyKey:randomUUID(),confirm:true,deliveredAt:new Date().toISOString(),evidenceRef:tag,items:[{saleItemId:item.id,quantity}]});
 await deliver('1');await staffPage.getByRole('button',{name:'Refresh orders',exact:true}).click();await orderVisible(sale.reference,'Partially delivered');assert.equal((await db.customerRequest.findUnique({where:{id:parent.id}})).status,'IN_REVIEW');await deliver('1');await staffPage.evaluate(()=>window.dispatchEvent(new Event('focus')));await orderVisible(sale.reference,'Delivered');assert.equal((await db.customerRequest.findUnique({where:{id:parent.id}})).status,'COMPLETED');const row=staffPage.locator('tbody tr').filter({hasText:sale.reference});assert(!/Net recorded payments|Unpaid|Partially paid/.test(await row.innerText()));
});
await check('Another real order appears automatically while the Staff page remains open',async()=>{
 await staffPage.bringToFront();const ready=staffPage.waitForResponse(r=>new URL(r.url()).pathname==='/api/admin/sales'&&r.request().method()==='GET');await staffPage.getByRole('button',{name:'Refresh orders',exact:true}).click();assert.equal((await ready).status(),200);const other=await saveDoc({kind:'MEMO'}),link=await db.commercialDocument.findFirstOrThrow({where:{documentVersionId:other.versionId}}),recorded=await db.sale.findUniqueOrThrow({where:{id:link.saleId}});await orderVisible(recorded.reference,'Awaiting delivery');
});
await check('Reload, manual refresh, both themes/mobile and signed-out access preserve current order state',async()=>{
 await staffPage.reload();await orderVisible(sale.reference,'Delivered');for(const theme of ['light','dark'])for(const width of [390,1440]){await staffPage.setViewportSize({width,height:1000});await staffPage.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);assert.equal(await staffPage.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);await staffPage.locator('[data-brand-preloader]').waitFor({state:'detached'});await staffPage.screenshot({path:`${out}/staff-${theme}-${width}.png`});}const anonymous=await browser.newContext();assert.equal((await anonymous.request.get(base+'/api/admin/sales')).status(),401);await anonymous.close();
});
await check('Deleting recorded documents voids orders and removes them from Staff orders',async()=>{
 const deletable=await saveDoc({draft:{...draft,client:'delete-'+tag}}),link=await db.commercialDocument.findFirstOrThrow({where:{documentVersionId:deletable.versionId}});
 await api('documents/'+deletable.id+'/archive',{confirm:true,reason:'Customer cancelled the unpaid order'});
 assert.equal((await db.sale.findUniqueOrThrow({where:{id:link.saleId}})).state,'VOIDED');
 assert((await db.businessDocument.findUniqueOrThrow({where:{id:deletable.id}})).archivedAt);
 assert.equal((await api('sales?id='+link.saleId,undefined,200,'GET',staff)).length,0);
 await api('documents/'+doc.id+'/archive',{confirm:true,reason:'Customer cancelled the delivered order'});
 assert.equal((await db.sale.findUniqueOrThrow({where:{id:sale.id}})).state,'VOIDED');
 assert.equal((await api('sales?id='+sale.id,undefined,200,'GET',staff)).length,0);
});
assert.deepEqual(errors,[]);await writeFile(out+'/live-results.json',JSON.stringify({checks,errors,apiInterception:false,approvalRecordsAdded:0,isolated:true},null,2));}catch(error){await staffPage?.screenshot({path:out+'/failure.png'}).catch(()=>{});throw error;}finally{await browser?.close();await db.$disconnect();}
