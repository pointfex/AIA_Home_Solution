// Only the user-approved isolated target. Real browser/API; no interception.
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {PrismaClient} from '@prisma/client';
import {chromium} from 'playwright-core';
import {emptyQuotation} from '../lib/business/quotation-draft.ts';
const target=JSON.parse(await readFile('.tmp/bugfix-qa/target.json','utf8')),base=target.env.BETTER_AUTH_URL,url=new URL(target.env.DATABASE_URL);
assert.equal(base,'http://localhost:3011');assert.equal(url.hostname,'127.0.0.1');assert.equal(url.port,'55439');assert.equal(url.pathname,'/aia_bugfix_qa');
const inspected=spawnSync('docker',['inspect',target.containerId],{encoding:'utf8'});assert.equal(inspected.status,0);assert.equal(JSON.parse(inspected.stdout)[0].Config.Labels['aia.bugfix.qa'],target.label);
const db=new PrismaClient({datasourceUrl:target.env.DATABASE_URL,log:[]}),out='.tmp/bug-report-review/bug-03',tag='report-'+randomUUID(),checks=[],errors=[];
let browser,context,page;
const range='&from=2024-02-29&to=2024-02-29';
async function api(path,body,status=200){const response=await context.request.fetch(base+'/api/admin/'+path,{method:body?'POST':'GET',headers:{Origin:base},...(body?{data:body}:{})});assert.equal(response.status(),status,path);if(!body)assert.match(response.headers()['cache-control'],/private.*no-store/);return response.json();}
async function report(kind,extra=''){return api('reports?kind='+kind+range+extra);}
async function check(name,fn){await fn();checks.push(name);console.log('PASS',name);}
const sum=report=>report.rows.reduce((total,row)=>total+Number(row.at(-1)),0);
try{
 await mkdir(out,{recursive:true});browser=await chromium.launch({executablePath:process.env.AIA_TEST_CHROME||'/snap/bin/chromium',headless:true,downloadsPath:process.cwd()+'/'+out+'/downloads',args:['--no-sandbox']});context=await browser.newContext({viewport:{width:1440,height:1000},...(existsSync('.tmp/bugfix-qa/browser-state.json')?{storageState:'.tmp/bugfix-qa/browser-state.json'}:{})});page=await context.newPage();page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('Failed to load resource'))errors.push(m.text());});page.on('response',r=>{if(r.status()>=500)errors.push('HTTP '+r.status()+' '+new URL(r.url()).pathname);});
 if((await context.request.get(base+'/api/admin/me')).status()!==200){const login=await context.request.post(base+'/api/auth/sign-in/email',{headers:{Origin:base},data:{email:target.admin.email,password:target.admin.password}});assert.equal(login.status(),200);await context.storageState({path:'.tmp/bugfix-qa/browser-state.json'});}
 const beforeSales=sum(await report('sales')),beforePayments=sum(await report('payments'));
 const customer=await db.customer.create({data:{name:tag,phone:'+8801300000004'}}),when=new Date('2024-02-29T23:59:59.999Z');
 const sale=await db.sale.create({data:{reference:tag,idempotencyKey:randomUUID(),state:'DRAFT',customerId:customer.id,saleDate:new Date('2024-02-29T00:00:00Z'),subtotal:'1000',discount:'0',taxPercent:'0',tax:'0',charges:'0',total:'1000',customerSnapshot:{client:tag},companySnapshot:{name:'Isolated QA'},items:{create:{position:1,quantity:'1',unitPrice:'1000',lineTotal:'1000',snapshot:{description:'Isolated report sale'}}}}});
 await db.sale.update({where:{id:sale.id},data:{state:'COMMITTED',committedAt:new Date()}});
 await db.sale.create({data:{reference:tag+'-draft',idempotencyKey:randomUUID(),state:'DRAFT',saleDate:new Date('2024-02-29T00:00:00Z'),subtotal:'5000',discount:'0',taxPercent:'0',tax:'0',charges:'0',total:'5000',customerSnapshot:{client:tag},companySnapshot:{}}});
 const method=await db.paymentMethod.findUniqueOrThrow({where:{code:'CASH'}}),payment=await api('payments',{saleId:sale.id,methodId:method.id,amount:'400',externalRef:tag,receivedAt:when.toISOString(),idempotencyKey:randomUUID(),confirm:true});
 const request=await db.customerRequest.create({data:{reference:tag,idempotencyKey:randomUUID(),kind:'CONSULTATION',status:'COMPLETED',customer:{connect:{id:customer.id}},createdAt:when,requirements:'Isolated report fixture',contactSnapshot:{name:tag},guest:{create:{name:tag,phone:'+8801300000004'}}}});
 const draft={...emptyQuotation(),client:tag,phone:'01300000004',date:'2024-02-29',items:[{id:randomUUID(),description:'Isolated report item',code:'',unit:'pcs',quantity:'1',unitPrice:'100'}]};
 const quote=await api('quotations',{expectedRevision:0,requestId:request.id,customerId:customer.id,draft});await db.quotation.update({where:{id:quote.id},data:{createdAt:when}});
 await api('quotations',{id:quote.id,expectedRevision:1,draft:{...draft,items:[{...draft.items[0],unitPrice:'300'}]}});
 await check('Date-range sales/payments use persisted ledger and include the complete final UTC day',async()=>{assert.equal(sum(await report('sales')),beforeSales+1000);assert.equal(sum(await report('payments')),beforePayments+400);const empty=await api('reports?kind=sales&from=1901-01-01&to=1901-01-02');assert.equal(empty.rows.length,0);});
 await check('Balances account for posted credits/refunds without multiplying allocations',async()=>{
  let row=(await report('balances')).rows.find(row=>row[0]===tag);assert.equal(Number(row.at(-1)),600);
  const item=await db.saleItem.findFirstOrThrow({where:{saleId:sale.id}});
  await db.deliveryRecord.create({data:{saleId:sale.id,reference:tag,idempotencyKey:randomUUID(),deliveredAt:when,evidence:{isolated:true},items:{create:{saleItemId:item.id,quantity:'1'}}}});
  const returned=await db.saleReturn.create({data:{reference:tag,idempotencyKey:randomUUID(),requestHash:tag,saleId:sale.id,reason:'Isolated report credit',evidenceRef:tag,state:'POSTED',credit:'100',postedAt:when,items:{create:{saleItemId:item.id,quantity:'0.1',credit:'100',restock:false}}}});
  await db.refundRecord.create({data:{reference:tag,idempotencyKey:randomUUID(),returnId:returned.id,paymentId:payment.id,amount:'20',reason:'Isolated report refund',recordedAt:when,evidence:{isolated:true}}});
  row=(await report('balances')).rows.find(row=>row[0]===tag);assert.deepEqual(row.slice(3).map(Number),[1000,100,400,20,520]);
 });
 await check('Request/quotation funnels and customers count each linked record and latest quote once',async()=>{const requests=await report('requests');assert(requests.rows.some(row=>row[0]==='CONSULTATION'&&row[1]==='COMPLETED'));const quotes=await report('quotations');assert(quotes.rows.some(row=>row[0]==='CONSULTATION'&&row[1]==='DRAFT'&&Number(row[3])>=300));const customerRow=(await report('customers')).rows.find(row=>row[0]===customer.id);assert.deepEqual(customerRow.slice(2).map(Number),[1,1,1,1000]);for(const kind of ['products','services','inventory'])assert(Array.isArray((await report(kind)).rows));});
 await check('Pagination and full CSV preserve rows beyond the first 100',async()=>{
  const customers=await Promise.all(Array.from({length:101},(_,i)=>db.customer.create({data:{name:tag+'-page-'+i}})));
  await db.customerRequest.createMany({data:customers.map((customer,i)=>({reference:tag+'-page-'+i,idempotencyKey:randomUUID(),kind:'ENQUIRY',status:'IN_REVIEW',customerId:customer.id,guestId:request.guestId,createdAt:when,requirements:'Isolated pagination',contactSnapshot:{name:customer.name}}))});
  let found=new Set(),pageNumber=1,rows;do{rows=await report('customers','&page='+pageNumber++);for(const row of rows.rows)found.add(row[0]);}while(rows.hasNext);assert(customers.every(c=>found.has(c.id)));assert(pageNumber>2);
  const response=await context.request.get(base+'/api/admin/reports?kind=customers'+range+'&format=csv&page=2');assert.equal(response.status(),200);const csv=await response.text();assert(customers.every(c=>csv.includes(c.id)));assert.match(response.headers()['content-type'],/text\/csv/);
 });
 await check('Browser applies dates, selects reports, downloads matching CSV and validates invalid ranges',async()=>{
  await page.goto(base+'/admin/dashboard');await page.getByRole('link',{name:'Reports and exports',exact:true}).click();await page.locator('[name=reportKind] option[value=sales]').waitFor({state:'attached'});await page.locator('[name=reportFrom]').fill('2024-02-29');await page.locator('[name=reportTo]').fill('2024-02-29');await page.getByRole('button',{name:'Apply dates',exact:true}).click();await page.getByText('2024-02-29 through 2024-02-29, inclusive (UTC).',{exact:false}).waitFor();
  for(const kind of ['sales','payments','balances','requests','quotations','customers']){await page.locator('[name=reportKind]').selectOption(kind);await page.getByRole('button',{name:'Export report CSV',exact:true}).waitFor();await page.waitForFunction(()=>!document.querySelector('button:disabled')?.textContent?.includes('Apply dates'));await page.locator('.a-table tbody tr').first().waitFor();}
  const downloading=page.waitForEvent('download');await page.getByRole('button',{name:'Export report CSV',exact:true}).click();const download=await downloading;assert.match(download.suggestedFilename(),/customers.*csv/);assert((await readFile(await download.path(),'utf8')).includes(customer.id));
  await page.locator('[name=reportFrom]').fill('2024-03-01');await page.getByRole('button',{name:'Apply dates',exact:true}).click();await page.locator('#report-range-error').waitFor();assert.equal(await page.locator('[name=reportTo]').getAttribute('aria-invalid'),'true');await page.locator('[name=reportFrom]').fill('2024-02-29');await page.getByRole('button',{name:'Apply dates',exact:true}).click();
  for(const theme of ['light','dark'])for(const width of [390,1440]){await page.setViewportSize({width,height:1000});await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);await page.locator('[data-brand-preloader]').waitFor({state:'detached'});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);await page.screenshot({path:`${out}/${theme}-${width}.png`,fullPage:width>390});}
 });
 await check('Invalid dates and anonymous access fail closed; responses stay private',async()=>{for(const extra of ['&from=2026-02-29&to=2026-03-01','&from=2026-03-02&to=2026-03-01','&from=2026-03-01'])await api('reports?kind=sales'+extra,undefined,422);await api('reports?kind=staff'+range,undefined,403);const anonymous=await browser.newContext();assert.equal((await anonymous.request.get(base+'/api/admin/reports?kind=sales'+range)).status(),401);await anonymous.close();});
 assert.deepEqual(errors,[]);await writeFile(out+'/live-results.json',JSON.stringify({checks,errors,isolated:true,apiInterception:false},null,2));console.log('Passed',checks.length);
}catch(error){await page?.screenshot({path:out+'/failure.png',fullPage:true}).catch(()=>{});throw error;}finally{await browser?.close();await db.$disconnect();}
