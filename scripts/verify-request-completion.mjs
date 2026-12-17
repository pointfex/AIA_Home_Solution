// Approved isolated target only. Real API and browser workflow; no interception.
import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {PrismaClient} from '@prisma/client';
import {chromium} from 'playwright-core';
import {emptyQuotation} from '../lib/business/quotation-draft.ts';
const target=JSON.parse(await readFile('.tmp/bugfix-qa/target.json','utf8')),base=target.env.BETTER_AUTH_URL,url=new URL(target.env.DATABASE_URL);
assert.equal(url.hostname,'127.0.0.1');assert.equal(url.port,'55439');assert.equal(url.pathname,'/aia_bugfix_qa');assert.equal(base,'http://localhost:3011');
const inspected=spawnSync('docker',['inspect',target.containerId],{encoding:'utf8'});assert.equal(inspected.status,0);assert.equal(JSON.parse(inspected.stdout)[0].Config.Labels['aia.bugfix.qa'],target.label);
const db=new PrismaClient({datasourceUrl:target.env.DATABASE_URL,log:[]}),out='.tmp/bug-report-review/bug-02',tag='qa-completion-'+randomUUID(),checks=[],errors=[];
let browser,page,context;
async function api(path,body,status=200,method=body?'POST':'GET'){
 const response=await context.request.fetch(base+'/api/admin/'+path,{method,headers:{Origin:base},...(body?{data:body}:{})});const result=await response.json();assert.equal(response.status(),status,path+': '+(result.error||''));return result;
}
async function request(status='SCHEDULED',visits=['CONFIRMED']){
 return db.customerRequest.create({data:{reference:tag+'-'+randomUUID().slice(0,8),idempotencyKey:randomUUID(),kind:'SITE_VISIT',status,requirements:'Isolated completion verification',contactSnapshot:{name:'Isolated completion client',phone:'+8801300000003'},guest:{create:{name:'Isolated completion client',phone:'+8801300000003'}},visits:{create:visits.map(status=>({kind:'SITE_VISIT',status,scheduledAt:new Date(),address:'Isolated test site'}))}},include:{visits:true}});
}
async function completeVisit(row,index=0,status='COMPLETED',extra={}){
 const current=await db.customerRequest.findUnique({where:{id:row.id}}),visit=row.visits[index];
 return api('requests/'+row.id+'/visit',{expectedUpdatedAt:current.updatedAt.toISOString(),visit:{id:visit.id,kind:'SITE_VISIT',status,scheduledAt:new Date().toISOString(),address:'Isolated test site'},...extra},200,'PATCH');
}
async function saleFor(versionId,line,sourceQuotationVersionId=null){
 return db.$transaction(async tx=>{
  const saved=await tx.sale.create({data:{reference:tag+'-sale-'+randomUUID(),idempotencyKey:randomUUID(),saleDate:new Date(new Date().toISOString().slice(0,10)+'T00:00:00Z'),sourceQuotationVersionId,customerSnapshot:{client:'Isolated completion client'},companySnapshot:{name:'Synthetic company'},subtotal:'200',discount:'0',taxPercent:'0',tax:'0',charges:'0',total:'200',items:{create:{position:1,snapshot:line,quantity:'2',unitPrice:'100',lineTotal:'200'}}},include:{items:true}});
  await tx.commercialDocument.create({data:{saleId:saved.id,documentVersionId:versionId,kind:'MEMO',financialSnapshot:{total:'200'}}});await tx.sale.update({where:{id:saved.id},data:{state:'COMMITTED',committedAt:new Date()}});return saved;
 });
}
async function check(label,fn){await fn();checks.push(label);console.log('PASS',label);}
try{
 await mkdir(out,{recursive:true});browser=await chromium.launch({executablePath:process.env.AIA_TEST_CHROME||'/snap/bin/chromium',headless:true,args:['--no-sandbox']});context=await browser.newContext({viewport:{width:1440,height:1000}});page=await context.newPage();page.setDefaultTimeout(10000);page.on('pageerror',error=>errors.push(error.message));
 const login=await context.request.post(base+'/api/auth/sign-in/email',{headers:{Origin:base},data:{email:target.admin.email,password:target.admin.password}});assert.equal(login.status(),200);
 await check('Completing the last visit in the browser completes its request and records one status event',async()=>{
  const row=await request();await page.goto(base+'/admin/requests');await page.locator('[name="requestSearch"]').fill(row.reference);
  const card=page.locator('.a-inbox-card').filter({hasText:row.reference});await card.getByRole('button',{name:'History & follow-up',exact:true}).click();await card.getByRole('button',{name:'Edit visit',exact:true}).click();await card.locator('[name="visitStatus"]').selectOption('COMPLETED');
  const response=page.waitForResponse(response=>response.url().endsWith('/api/admin/requests/'+row.id+'/visit')&&response.request().method()==='PATCH');await card.getByRole('button',{name:'Save visit',exact:true}).click();assert.equal((await response).status(),200);
  const changed=await db.customerRequest.findUnique({where:{id:row.id}});assert.equal(changed.status,'COMPLETED');await page.waitForFunction(id=>document.querySelector(`[name="request-status-${id}"]`)?.value==='COMPLETED',row.id);
  assert.equal(await db.requestStatusEvent.count({where:{requestId:row.id,status:'COMPLETED'}}),1);
  await completeVisit(row);assert.equal(await db.requestStatusEvent.count({where:{requestId:row.id,status:'COMPLETED'}}),1);
  await page.locator('[data-brand-preloader]').waitFor({state:'detached'});await page.screenshot({path:out+'/visit-completed-desktop.png',fullPage:true});
 });
 await check('Open visits prevent premature completion; cancelled requests and explicit operator status are preserved',async()=>{
  const row=await request('SCHEDULED',['CONFIRMED','CONFIRMED','CANCELLED']);assert.equal((await completeVisit(row,0)).status,'SCHEDULED');assert.equal((await completeVisit(row,1)).status,'COMPLETED');
  const cancelled=await request('CANCELLED');assert.equal((await completeVisit(cancelled)).status,'CANCELLED');
  const explicit=await request();assert.equal((await completeVisit(explicit,0,'COMPLETED',{status:'IN_REVIEW'})).status,'IN_REVIEW');assert.equal((await completeVisit(explicit)).status,'IN_REVIEW','Resaving resolved work must preserve the operator override');
  const resolved=await request('SCHEDULED',['CONFIRMED','CONFIRMED']);await completeVisit(resolved,0);assert.equal((await completeVisit(resolved,1,'CANCELLED')).status,'COMPLETED');
  const notDone=await request();assert.equal((await completeVisit(notDone,0,'CANCELLED')).status,'SCHEDULED');
  const product=await request();await db.customerRequest.update({where:{id:product.id},data:{kind:'PRODUCT_QUOTATION'}});assert.equal((await completeVisit(product)).status,'SCHEDULED','A site assessment does not finish a product order');
 });
 await check('Full delivery completes only the linked request; partial, invalid and repeated delivery stay safe',async()=>{
  const row=await request('IN_REVIEW',[]),day=new Date().toISOString().slice(0,10),draft={...emptyQuotation(),client:'Isolated completion client',phone:'01300000003',date:day,items:[{id:randomUUID(),code:'',description:'Isolated delivery work',unit:'pcs',quantity:'2',unitPrice:'100'}]};
  const document=await api('documents',{kind:'MEMO',requestId:row.id,expectedRevision:0,sourceQuotationVersionId:null,draft,issuer:'QA'});
  assert.equal((await db.customerRequest.findUnique({where:{id:row.id}})).status,'IN_REVIEW','A saved draft is not completed work');
  const updated=await api('documents',{id:document.id,kind:'MEMO',expectedRevision:1,sourceQuotationVersionId:null,draft:{...draft,notes:'Edited without resending request ID'},issuer:'QA'},200,'PUT');
  const other=await request('SCHEDULED',[]);await api('documents',{id:document.id,kind:'MEMO',requestId:other.id,expectedRevision:2,sourceQuotationVersionId:null,draft,issuer:'QA'},422,'PUT');
  const version=await db.documentVersion.findUnique({where:{id:updated.versionId}});assert.equal(JSON.parse(version.body).requestId,row.id,'Source link survives draft edits');
  const sale=await saleFor(updated.versionId,draft.items[0]);
  const deliver=quantity=>({saleId:sale.id,idempotencyKey:randomUUID(),confirm:true,deliveredAt:new Date().toISOString(),evidenceRef:tag,items:[{saleItemId:sale.items[0].id,quantity}]});
  await api('sales/'+sale.id+'/deliver',deliver('3'),422);assert.equal((await db.customerRequest.findUnique({where:{id:row.id}})).status,'IN_REVIEW');
  await api('sales/'+sale.id+'/deliver',deliver('1'));assert.equal((await db.customerRequest.findUnique({where:{id:row.id}})).status,'IN_REVIEW');
  const final=deliver('1'),first=await api('sales/'+sale.id+'/deliver',final);assert.equal((await db.customerRequest.findUnique({where:{id:row.id}})).status,'COMPLETED');assert.equal((await api('sales/'+sale.id+'/deliver',final)).id,first.id);
  assert.equal(await db.requestStatusEvent.count({where:{requestId:row.id,status:'COMPLETED'}}),1);
  assert(!(await api('requests?active=true')).some(request=>request.id===row.id));
 });
 await check('Legacy audit links and source quotation links also complete the originating request',async()=>{
  for(const mode of ['legacy','legacy-edited','quotation']){
   const legacy=mode!=='quotation';
   const row=await request('IN_REVIEW',[]),draft={...emptyQuotation(),client:'Isolated legacy client',phone:'01300000003',date:new Date().toISOString().slice(0,10),items:[{id:randomUUID(),code:'',description:'Legacy completion fixture',unit:'pcs',quantity:'2',unitPrice:'100'}]};
   let quoteVersion=null;
   if(!legacy){const quote=await api('quotations',{expectedRevision:0,requestId:row.id,draft});quoteVersion=quote.versionId;await db.quotationVersion.update({where:{id:quoteVersion},data:{status:'APPROVED'}});}
   const doc=await api('documents',{kind:'MEMO',...(legacy?{requestId:row.id}:{}),expectedRevision:0,sourceQuotationVersionId:quoteVersion,draft,issuer:'QA'});
   if(legacy){const version=await db.documentVersion.findUnique({where:{id:doc.versionId}}),body=JSON.stringify({draft:JSON.parse(version.body).draft});await db.documentVersion.update({where:{id:version.id},data:{body,contentHash:createHash('sha256').update(JSON.stringify({body,company:version.companySnapshot})).digest('hex')}});}
   if(mode==='legacy-edited'){const updated=await api('documents',{id:doc.id,kind:'MEMO',expectedRevision:1,sourceQuotationVersionId:null,draft,issuer:'QA'},200,'PUT');doc.versionId=updated.versionId;const version=await db.documentVersion.findUnique({where:{id:doc.versionId}});assert.equal(JSON.parse(version.body).requestId,row.id);}
   const sale=await saleFor(doc.versionId,draft.items[0],quoteVersion);
   await api('sales/'+sale.id+'/deliver',{saleId:sale.id,idempotencyKey:randomUUID(),confirm:true,deliveredAt:new Date().toISOString(),evidenceRef:tag,items:[{saleItemId:sale.items[0].id,quantity:'2'}]});
   assert.equal((await db.customerRequest.findUnique({where:{id:row.id}})).status,'COMPLETED');
  }
 });
 await check('Dashboard and mobile request UI show the persisted completion after reload',async()=>{
  const row=await request();const before=await api('dashboard?days=30');await completeVisit(row);assert.equal((await api('dashboard?days=30')).requests,before.requests-1);
  await page.setViewportSize({width:390,height:1000});await page.reload();await page.locator('[name="requestSearch"]').fill(row.reference);await page.waitForFunction(id=>document.querySelector(`[name="request-status-${id}"]`)?.value==='COMPLETED',row.id);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);await page.screenshot({path:out+'/visit-completed-mobile.png',fullPage:true});
 });
 assert.deepEqual(errors,[]);await writeFile(out+'/live-results.json',JSON.stringify({checks,errors,isolated:true,apiInterception:false,remoteDatabaseModified:false},null,2));console.log(JSON.stringify({passed:checks.length}));
}catch(error){if(page)await page.screenshot({path:out+'/failure.png',fullPage:true}).catch(()=>{});throw error;}
finally{await browser?.close();await db.$disconnect();}
