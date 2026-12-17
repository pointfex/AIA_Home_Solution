// Requires the explicitly approved, newly provisioned target from scripts/bugfix-qa.mjs.
// Real browser login + real API/DB assertions; no intercepted responses or remote writes.
import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {PrismaClient} from '@prisma/client';
import {chromium} from 'playwright-core';
import {amount,decimal,money} from '../lib/business/finance.ts';
const target=JSON.parse(await readFile('.tmp/bugfix-qa/target.json','utf8'));
const url=new URL(target.env.DATABASE_URL),base=target.env.BETTER_AUTH_URL;
assert.equal(url.hostname,'127.0.0.1');assert.equal(url.port,'55439');assert.equal(url.pathname,'/aia_bugfix_qa');assert.equal(base,'http://localhost:3011');
const inspect=spawnSync('docker',['inspect',target.containerId],{encoding:'utf8'});assert.equal(inspect.status,0);
const container=JSON.parse(inspect.stdout)[0];assert.equal(container.Name,'/aia-bugfix-qa');assert.equal(container.Config.Labels['aia.bugfix.qa'],target.label);
const db=new PrismaClient({datasourceUrl:target.env.DATABASE_URL,log:[]}),out='.tmp/bug-report-review/bug-01';
const tag='dashboard-live-'+randomUUID(),checks=[],errors=[],serverErrors=[];
let browser;
async function check(name,fn){await fn();checks.push(name);console.log('PASS',name);}
try{
 await mkdir(out,{recursive:true});
 browser=await chromium.launch({executablePath:process.env.AIA_TEST_CHROME||'/snap/bin/chromium',headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage();page.setDefaultTimeout(15000);
 page.on('pageerror',error=>errors.push(error.message));page.on('console',message=>{if(message.type()==='error'&&!/Failed to load resource/.test(message.text()))errors.push(message.text());});
 page.on('response',response=>{if(response.status()>=500)serverErrors.push({path:new URL(response.url()).pathname,status:response.status()});});
 const api=async(path,body,status=200,method=body?'POST':'GET')=>{
  const response=await context.request.fetch(base+'/api/admin/'+path,{method,headers:{Origin:base},...(body?{data:body}:{})});assert.equal(response.status(),status,path);
  if(method==='GET')assert.match(response.headers()['cache-control']||'',/private.*no-store/);
  return response.json();
 };
 const value=async(label,expected)=>page.waitForFunction(({label,expected})=>[...document.querySelectorAll('.a-kpi')].some(card=>card.querySelector('div > span')?.textContent===label&&card.querySelector('strong')?.textContent===expected),{label,expected});
 await check('Real browser credential sign-in reaches the authenticated dashboard',async()=>{
  await page.goto(base+'/login');await page.locator('[name="identifier"]').fill(target.admin.email);await page.locator('[name="password"]').fill(target.admin.password);await page.locator('form button[type="submit"]').click();
  await page.waitForURL('**/admin/dashboard');await page.locator('.a-workspace[data-workspace-ready]').waitFor();await page.getByRole('button',{name:'Refresh dashboard',exact:true}).waitFor();
 });
 const before=await api('dashboard?days=30'),day=new Date().toISOString().slice(0,10),saleValue='1250.50',partial='250.25';
 const line={id:tag,code:'',description:'Isolated dashboard sale',unit:'pcs',quantity:'1',unitPrice:saleValue};
 let sale,pending,closed;
 await check('Drafts stay out of revenue and persisted committed sales update the real API',async()=>{
  sale=await db.sale.create({data:{reference:tag,idempotencyKey:randomUUID(),saleDate:new Date(day+'T00:00:00Z'),state:'DRAFT',customerSnapshot:{client:'Isolated dashboard customer'},companySnapshot:{name:'Synthetic verification company'},subtotal:saleValue,discount:'0',taxPercent:'0',tax:'0',charges:'0',total:saleValue,items:{create:{position:1,snapshot:line,quantity:'1',unitPrice:saleValue,lineTotal:saleValue}}}});
  assert.equal((await api('dashboard?days=30')).salesTotal,before.salesTotal);
  await db.sale.update({where:{id:sale.id},data:{state:'COMMITTED',committedAt:new Date()}});
  const after=await api('dashboard?days=30');assert.equal(after.salesCount,before.salesCount+1);assert.equal(after.salesTotal,decimal(amount(before.salesTotal)+amount(saleValue)));assert.equal(after.balance,decimal(amount(before.balance)+amount(saleValue)));
  assert.equal(after.series.find(row=>row.date===day).sales,decimal(amount(before.series.find(row=>row.date===day)?.sales||'0')+amount(saleValue)));
 });
 await check('Active request count and API exclude completed and cancelled rows before pagination',async()=>{
  const guest=await db.guestIdentity.create({data:{name:'Isolated dashboard customer',phone:'+8801300000002'}});
  const create=status=>db.customerRequest.create({data:{reference:tag+'-'+status,idempotencyKey:randomUUID(),kind:'ENQUIRY',status,guestId:guest.id,requirements:'Synthetic isolated verification',contactSnapshot:{name:guest.name,phone:guest.phone}}});
  pending=await create('PENDING_REVIEW');closed=await create('COMPLETED');await create('CANCELLED');
  const after=await api('dashboard?days=30');assert.equal(after.requests,before.requests+1);
  const rows=await api('requests?page=1&active=true');assert(rows.some(row=>row.id===pending.id));assert(rows.every(row=>!['COMPLETED','CANCELLED'].includes(row.status)));
  assert((await api('requests?id='+closed.id)).some(row=>row.id===closed.id),'Normal request history remains available');
 });
 await check('Posted payments are idempotent, update totals and move collection status',async()=>{
  const method=await db.paymentMethod.upsert({where:{code:'CASH'},create:{code:'CASH',label:'Isolated cash',active:true,config:{}},update:{}});assert(method.active);
  const payment={saleId:sale.id,methodId:method.id,amount:partial,externalRef:tag,receivedAt:new Date().toISOString(),idempotencyKey:randomUUID(),confirm:true};
  const first=await api('payments',payment);assert.equal((await api('payments',payment)).id,first.id);
  const after=await api('dashboard?days=30');assert.equal(after.paid,decimal(amount(before.paid)+amount(partial)));assert.equal(after.balance,decimal(amount(before.balance)+amount(saleValue)-amount(partial)));assert.equal(after.collection[1],before.collection[1]+1);
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await value('Recorded sales',money(after.salesTotal));await value('Recorded payments',money(after.paid));await value('Outstanding balance',money(after.balance));await value('Customer requests',String(after.requests));
  await api('payments',{...payment,amount:'1000.25',externalRef:tag+'-balance',idempotencyKey:randomUUID()});
  const paid=await api('dashboard?days=30');assert.equal(paid.collection[0],before.collection[0]+1);assert.equal(paid.collection[1],before.collection[1]);assert.equal(paid.balance,before.balance);
  await api('payments',{...payment,amount:'0.01',idempotencyKey:randomUUID()},422);assert.equal((await api('dashboard?days=30')).paid,paid.paid);
  await page.getByRole('button',{name:'Refresh dashboard',exact:true}).click();await value('Recorded payments',money(paid.paid));await value('Outstanding balance',money(paid.balance));
 });
 await check('Request completion refreshes live count/list and reload preserves current totals',async()=>{
  await api('requests',{id:pending.id,status:'COMPLETED',expectedUpdatedAt:pending.updatedAt.toISOString()},200,'PATCH');
  await page.getByRole('button',{name:'Refresh dashboard',exact:true}).click();await value('Customer requests',String(before.requests));
  const after=await api('dashboard?days=30');await page.reload();await value('Recorded sales',money(after.salesTotal));await value('Recorded payments',money(after.paid));await value('Customer requests',String(before.requests));
  assert(!(await api('requests?page=1&active=true')).some(row=>row.id===pending.id));
 });
 await check('Date periods, light/dark layouts, private responses and signed-out denial',async()=>{
  for(const days of ['7','90','30']){await page.getByLabel('Revenue period').selectOption(days);assert.equal((await api('dashboard?days='+days)).series.length,Number(days));}
  for(const theme of ['light','dark'])for(const width of [390,1440]){await page.setViewportSize({width,height:1000});await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);await page.screenshot({path:`${out}/live-${theme}-${width}.png`,fullPage:true});}
  const anonymous=await browser.newContext();assert.equal((await anonymous.request.get(base+'/api/admin/dashboard')).status(),401);await anonymous.close();
 });
 assert.deepEqual(errors,[]);assert.deepEqual(serverErrors,[]);
 await writeFile(out+'/live-results.json',JSON.stringify({checks,errors,serverErrors,target:{container:target.container,database:target.database,isolated:true},realCredentialLogin:true,apiInterception:false,remoteDatabaseModified:false},null,2));
 console.log(JSON.stringify({passed:checks.length,realCredentialLogin:true,apiInterception:false,isolated:true}));
}finally{await browser?.close();await db.$disconnect();}
