// Browser component integration: real workspace and editors, intercepted API fixtures, no database writes.
// Run against `pnpm dev`; the temporary route is removed even if an assertion fails.
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {commercialDraftSchema} from '../lib/business/validation.ts';

const root=fileURLToPath(new URL('..',import.meta.url));
const base=process.env.AIA_TEST_BASE||'http://localhost:3000';
assert(['localhost','127.0.0.1'].includes(new URL(base).hostname),'Loopback development server required.');
const routeName='sales-component-qa-'+process.pid;
const fixtureDir=path.join(root,'app',routeName);
const output=path.join(root,'.tmp','sales-validation-review');
const fixture=`import {Suspense} from 'react';
import {connection} from 'next/server';
import {notFound} from 'next/navigation';
import {Workspace} from '@/components/admin/workspace';
import '@/app/admin.css';
import '@/app/administration.css';
async function Fixture({searchParams}:{searchParams:Promise<{section?:string}>}){
 await connection(); if(process.env.NODE_ENV!=='development')notFound();
 const {section}=await searchParams;
 return <Workspace locale="en" initialSection={section==='payments'?'payments':section==='orders'?'orders':'sales-documents'} stamp="Component QA" actor={{id:'synthetic-component-qa',kind:'ADMIN',active:true,root:false,customerOnly:false,roles:['Admin'],allowed:[],denied:[]}}/>;
}
export default function Page(props:{searchParams:Promise<{section?:string}>}){return <Suspense fallback={<p>Loading fixture…</p>}><Fixture {...props}/></Suspense>}
`;
const logo=JSON.parse(await readFile(new URL('../public/branding/asset-manifest.json',import.meta.url),'utf8')).light.src;
const saved=[],writes=[],queries=[],checks=[],pageErrors=[],consoleErrors=[],networkFailures=[];
let browser,page,failNext=false,createdFixture=false,stockFixture=false;
const defaults={revision:0,taxPercent:'0',validDays:0,terms:{en:''},paymentTerms:{en:''},deliveryTerms:{en:''}};
async function check(label,fn){await fn();checks.push(label);console.log('PASS',label);}
try{
 await mkdir(fixtureDir);createdFixture=true;await writeFile(path.join(fixtureDir,'page.tsx'),fixture);await mkdir(output,{recursive:true});
 browser=await chromium.launch({executablePath:process.env.AIA_TEST_CHROME||'/snap/bin/chromium',headless:true,args:['--no-sandbox']});
 page=await browser.newPage({viewport:{width:1440,height:1000}});
 page.on('pageerror',error=>pageErrors.push(error.message));
 page.on('console',message=>{if(message.type()==='error'&&!/Failed to load resource/.test(message.text()))consoleErrors.push(message.text());});
 page.on('response',response=>{if(response.status()>=500)networkFailures.push({url:response.url(),status:response.status()});});
 // Every admin request is intercepted, including writes. None reaches the application's database.
 await page.route('**/api/admin/**',async route=>{
  const request=route.request(),url=new URL(request.url()),resource=url.pathname.split('/')[3],action=url.pathname.split('/')[4];
  const json=(data,status=200)=>route.fulfill({status,json:data});
  queries.push(url.pathname+url.search);
  if(request.method()!=='GET'){
   const body=request.postDataJSON();writes.push({resource,action,body});
   if(failNext){failNext=false;return json({error:'STALE_REVISION'},409);}
   if(['quotations','documents'].includes(resource)&&!action){
    assert.equal(commercialDraftSchema.safeParse(body.draft).success,true,'Browser submitted an invalid draft');
    const id='fixture-'+saved.length;
    saved.push({id,kind:body.kind,createdAt:new Date().toISOString(),versions:[{id:id+'-v1',revision:1,status:'DRAFT',...(resource==='quotations'?{termsSnapshot:{draft:body.draft}}:{body:JSON.stringify({draft:{...body.draft,kind:body.kind,payments:[],issuer:body.issuer,sourceQuotation:null,demo:false}})})}],resource});
    return json({id});
   }
   return json({id:'fixture-write'});
  }
  if(action==='context')return json({name:'SYNTHETIC QA COMPANY',address:'Fixture address',phone:'01712345678',email:'qa@example.invalid',logo,documentFooter:'',stamp:'Component QA'});
  if(action==='defaults')return json(defaults);
  if(resource==='products')return json({rows:stockFixture?[{id:'stock-product',sku:'STOCK-QA',slug:'stock-qa',unit:'pcs',status:'PUBLISHED',draft:{name:{en:'Stock QA product'},availabilityStatus:'in-stock'},inventory:{quantity:'3'},privatePrice:{unitPrice:'100'}}]:[]});
  if(resource==='payment-methods')return json([{id:'cash-fixture',code:'CASH',label:'Cash',active:true}]);
  if(resource==='sales')return json([{id:'fixture-sale',reference:'SALE-FIXTURE',state:'COMMITTED',total:'1000.00',items:[],documents:[{kind:'INVOICE',documentVersion:{documentId:'fixture-doc'}}]}]);
  if(['quotations','documents'].includes(resource))return json(saved.filter(row=>row.resource===resource&&(!url.searchParams.has('id')||row.id===url.searchParams.get('id'))&&(!url.searchParams.has('kind')||(url.searchParams.get('kind')==='SALE'?['MEMO','INVOICE'].includes(row.kind):row.kind===url.searchParams.get('kind')))));
  return json([]);
 });
 page.setDefaultTimeout(10000);
 const open=async(query='')=>{await page.goto(`${base}/${routeName}${query}`);await page.locator('.a-workspace[data-workspace-ready]').waitFor();};
 const input=name=>page.locator(`[name="${name}"]`);
 const waitEditor=()=>input('quoteClient').or(input('memoClient')).waitFor();
 await open();await waitEditor();
 await check('One sidebar entry contains one combined sales tab without added approval actions',async()=>{
  assert.equal(await page.getByRole('tab').count(),2);
  assert.equal(await page.locator('.a-sidebar').getByRole('button',{name:/Sales Documents/}).count(),1);
  assert.equal(await page.locator('.a-sidebar').getByRole('button',{name:/^(Quotations|Sales Memos|Invoices & Payments)$/}).count(),0);
  assert.equal(await page.getByRole('button',{name:/submit for approval|^approve$|^issue$|commit sale/i}).count(),0);
 });
 await check('Keyboard tab selection and browser Back restore the correct document editor',async()=>{
  await page.getByRole('tab',{name:/Quotations/}).focus();await page.keyboard.press('ArrowRight');await input('memoClient').waitFor();
  assert.equal(await page.getByRole('tab',{selected:true}).getAttribute('id'),'commercial-tab-memo');
  await page.keyboard.press('Home');await page.waitForFunction(()=>document.getElementById('commercial-tab-quotation')?.getAttribute('aria-selected')==='true');
  await page.goBack();await page.waitForFunction(()=>document.getElementById('commercial-tab-memo')?.getAttribute('aria-selected')==='true');
  await page.getByRole('tab',{name:/Quotations/}).click();await input('quoteClient').waitFor();
 });
 await check('Invalid quotation shows linked field errors, focuses the first field and sends no save',async()=>{
  const before=writes.length;await page.getByRole('button',{name:'Save quotation',exact:true}).click();
  await page.waitForFunction(()=>document.activeElement?.getAttribute('name')==='quoteClient');
  assert.equal(await input('quoteClient').getAttribute('aria-invalid'),'true');
  assert(await input('quoteClient').getAttribute('aria-describedby'));
  assert.equal(writes.length,before);
 });
 await check('Unsaved tab switching supports keeping or discarding the current draft',async()=>{
  await input('quoteClient').fill('Synthetic QA client');
  await page.getByRole('tab',{name:/Sales & Payments/}).click();await page.getByRole('alertdialog').waitFor();
  await page.getByRole('button',{name:'Keep editing',exact:true}).click();assert.equal(await input('quoteClient').inputValue(),'Synthetic QA client');
  await page.getByRole('tab',{name:/Sales & Payments/}).click();await page.getByRole('button',{name:'Switch tab',exact:true}).click();await input('memoClient').waitFor();
 });
 for(const [kind,label,prefix,saveLabel] of [['memo','Sales Memos','memo','Save Sales memo'],['invoice','Invoices & Payments','memo','Save Invoice'],['quotation','Quotations','quote','Save quotation']]){
  await open(`?kind=${kind}`);await waitEditor();if(kind==='invoice')await input('memoKind').selectOption('INVOICE');
  const save=page.getByRole('button',{name:saveLabel,exact:true});
  const attemptSave=async()=>{await save.click();await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));};
  await check(`${label}: empty, malformed and corrected fields control save without approvals`,async()=>{
   const before=writes.length;await attemptSave();await input(prefix+'Client').fill('Synthetic QA '+kind);
   await page.getByRole('button',{name:'Add custom line',exact:true}).click();
   await input(prefix+'-item-0-description').fill('Fixture product');
   await input(prefix+'-item-0-unitPrice').fill('100');
   await input(prefix+'Email').fill('invalid');await attemptSave();assert.equal(writes.length,before);
   assert.equal(await input(prefix+'Email').getAttribute('aria-invalid'),'true');
   await input(prefix+'Email').fill('');await input(prefix+'-item-0-quantity').fill('0');await attemptSave();assert.equal(writes.length,before);
   assert.equal(await input(prefix+'-item-0-quantity').getAttribute('aria-invalid'),'true');
   await input(prefix+'-item-0-quantity').fill('');await input(prefix+'Client').click();assert.equal(await input(prefix+'-item-0-quantity').inputValue(),'');
   await input(prefix+'-item-0-quantity').fill('1');await input(prefix==='memo'?'memo-discount':'quoteDiscount').fill('101');await attemptSave();assert.equal(writes.length,before);
   await input(prefix==='memo'?'memo-discount':'quoteDiscount').fill('0');await input(prefix==='memo'?'memo-taxPercent':'quoteTaxPercent').fill('101');await attemptSave();assert.equal(writes.length,before);
   await input(prefix==='memo'?'memo-taxPercent':'quoteTaxPercent').fill('0');await input(prefix+'Phone').fill('invalid');await attemptSave();assert.equal(writes.length,before);
   for(const phone of ['', '01112345678', '01212345678', '0171234567', '017123456789', '+88001712345678', '+919876543210', '01712ABC678']){
    await input(prefix+'Phone').fill(phone);await attemptSave();assert.equal(writes.length,before);
    assert.equal(await input(prefix+'Phone').getAttribute('aria-invalid'),'true');
   }
   const validPhone=kind==='quotation'?'01712345678':kind==='memo'?'+880 1712-345678':'8801712345678';
   await input(prefix+'Phone').fill(validPhone);
   if(kind==='quotation'){
    await input('quoteValidUntil').fill('2020-01-01');await attemptSave();assert.equal(writes.length,before);await input('quoteValidUntil').fill('');
   }
   await attemptSave();await page.getByRole('dialog',{name:/Saved/}).waitFor();assert.equal(writes.length,before+1);
   assert.equal(writes.at(-1).action,undefined);assert.equal(writes.at(-1).body.draft.phone,validPhone);
   await page.getByRole('button',{name:/Create New/}).click();assert.equal(await input(prefix+'Client').inputValue(),'');
   assert.equal(await page.locator('.a-field-error').count(),0);
  });
 }
 await check('A rejected save preserves the draft for correction and retry',async()=>{
  await open('?kind=quotation');await waitEditor();
  await input('quoteClient').fill('Synthetic retry client');await input('quotePhone').fill('01712345678');
  await page.getByRole('button',{name:'Add custom line',exact:true}).click();
  await input('quote-item-0-description').fill('Retry product');
  const before=writes.length;failNext=true;
  await page.getByRole('button',{name:'Save quotation',exact:true}).click();
  await page.waitForFunction(()=>!document.querySelector('.a-editor-toolbar button:last-child')?.disabled);
  assert.equal(writes.length,before+1);assert.equal(await input('quoteClient').inputValue(),'Synthetic retry client');
  assert.equal(await page.getByRole('dialog',{name:/Saved/}).count(),0);
  await page.getByRole('button',{name:'Save quotation',exact:true}).click();
  await page.getByRole('dialog',{name:/Saved/}).waitFor();assert.equal(writes.length,before+2);
  await page.getByRole('button',{name:/Create New/}).click();
 });
 await check('Combined sales list requests both memo and invoice documents',async()=>{
  assert(queries.some(query=>/documents\?.*kind=SALE/.test(query)));
 });
 await check('Invoice deep link selects Invoice and keeps optional linking compact until requested',async()=>{
  await open('?kind=invoice');await input('memoKind').waitFor();
  assert.equal(await input('memoKind').inputValue(),'INVOICE');
  assert.equal(await input('memoDate').inputValue(),new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()));
  assert.equal(await page.getByRole('region',{name:'Matching messages and requests'}).count(),0);
  assert.equal(await page.getByRole('region',{name:'Matching quotations'}).count(),0);
  await page.screenshot({path:path.join(output,'sales-invoice-desktop.png')});
  await page.getByRole('button',{name:'Quotation',exact:true}).click();
  await page.getByRole('region',{name:'Matching quotations'}).waitFor();
  await page.getByRole('button',{name:'Quotation',exact:true}).click();
  assert.equal(await page.getByRole('region',{name:'Matching quotations'}).count(),0);
  await page.setViewportSize({width:390,height:844});await page.screenshot({path:path.join(output,'sales-invoice-mobile.png'),fullPage:true});
  await page.setViewportSize({width:1440,height:1000});
 });
 await check('Sales document payment amount and Full payment show the correct due and reach the save contract',async()=>{
  await open('?kind=memo');await input('memoClient').fill('Partial payment QA');await input('memoPhone').fill('01712345678');
  await page.getByRole('button',{name:'Add custom line',exact:true}).click();await input('memo-item-0-description').fill('Fixture product');await input('memo-item-0-quantity').fill('10');await input('memo-item-0-unitPrice').fill('100');
  await input('initialPaymentAmount').fill('500');await input('initialPaymentMethod').selectOption('cash-fixture');
  assert.match(await page.locator('.a-payment-cards').innerText(),/500\.00/);
  await page.getByRole('button',{name:'Save Sales memo',exact:true}).click();await page.getByRole('dialog',{name:/Saved/}).waitFor();
  assert.equal(writes.at(-1).body.initialPayment.amount,'500');assert.equal(writes.at(-1).body.initialPayment.fullPayment,false);
  await page.getByRole('button',{name:/Create New/}).click();
  await input('memoClient').fill('Full payment QA');await input('memoPhone').fill('01712345678');await page.getByRole('button',{name:'Add custom line',exact:true}).click();await input('memo-item-0-description').fill('Fixture product');await input('memo-item-0-quantity').fill('10');await input('memo-item-0-unitPrice').fill('100');
  await input('initialPaymentMethod').selectOption('cash-fixture');await input('initialFullPayment').check();
  assert.match(await page.locator('.a-payment-cards').innerText(),/0\.00/);
  await page.getByRole('button',{name:'Save Sales memo',exact:true}).click();await page.getByRole('dialog',{name:/Saved/}).waitFor();
  assert.equal(writes.at(-1).body.initialPayment.amount,'1000.00');assert.equal(writes.at(-1).body.initialPayment.fullPayment,true);
  await page.getByRole('button',{name:/Create New/}).click();
 });
 await check('Saved-document lists omit quotation issue/share and manual order actions',async()=>{
  for(const [kind,label] of [['quotation','Quotations'],['memo','Sales Documents'],['invoice','Sales Documents']]){
   await open(`?kind=${kind}&tab=documentation`);
   await page.getByRole('region',{name:`${label} list`}).waitFor();
   for(const action of ['Issue quotation','Share quotation','Record order'])assert.equal(await page.getByRole('button',{name:action,exact:true}).count(),0,`${kind}: ${action}`);
  }
 });
 await check('Sales document Delete requires a reason and sends it to the audit-backed archive action',async()=>{
  await open('?kind=memo&tab=documentation');await page.getByRole('region',{name:'Sales Documents list'}).waitFor();
  await page.getByRole('button',{name:/^Delete /}).first().click();
  const dialog=page.getByRole('alertdialog');await dialog.waitFor();
  assert.equal(await dialog.getByRole('button',{name:'Delete',exact:true}).isDisabled(),true);
  await input('deleteReason').fill('Customer cancelled the order');
  await dialog.getByRole('button',{name:'Delete',exact:true}).click();
  assert.equal(writes.at(-1).body.reason,'Customer cancelled the order');
 });
 await check('Recorded orders also expose reason-backed Delete from the Orders register',async()=>{
  await open('?section=orders');
  await page.getByRole('button',{name:'Delete order',exact:true}).click();
  const dialog=page.getByRole('alertdialog');await dialog.waitFor();
  assert.equal(await dialog.getByRole('button',{name:'Delete order',exact:true}).isDisabled(),true);
  await input('deleteReason').fill('Customer cancelled this recorded order');
  await dialog.getByRole('button',{name:'Delete order',exact:true}).click();
  assert.equal(writes.at(-1).action,'fixture-doc');
  assert.equal(writes.at(-1).body.reason,'Customer cancelled this recorded order');
 });
 await check('Memo stock limits and numeric field errors both remain visible and block saving',async()=>{
  stockFixture=true;await open('?kind=memo');await waitEditor();
  await input('memoClient').fill('Stock QA client');await input('memoPhone').fill('01712345678');
  const product=page.locator('.a-catalog-card').filter({hasText:'STOCK-QA'});
  await product.getByRole('button',{name:'Add to sales memo',exact:true}).click();
  const quantity=input('memo-item-0-quantity'),save=page.getByRole('button',{name:'Save Sales memo',exact:true}),before=writes.length;
  await quantity.fill('-1');await save.click();assert.equal(writes.length,before);assert.equal(await quantity.getAttribute('aria-invalid'),'true');
  await quantity.fill('4');assert.equal(await save.isDisabled(),true);assert.equal(writes.length,before);assert.equal(await quantity.getAttribute('aria-invalid'),'true');
  assert(await page.getByText('Quantity exceeds available stock.',{exact:true}).isVisible());
  await quantity.fill('3');assert.equal(await quantity.getAttribute('aria-invalid'),'false');
  await save.click();await page.getByRole('dialog',{name:/Saved/}).waitFor();assert.equal(writes.length,before+1);
  stockFixture=false;await page.getByRole('button',{name:/Create New/}).click();
 });
 await check('Payment form blocks empty and non-positive input, then submits the existing payment contract',async()=>{
  await open('?section=payments');await input('paymentSaleId').waitFor();
  const button=page.getByRole('button',{name:'Record received payment',exact:true}),before=writes.length;
  await button.click();await page.waitForFunction(()=>document.activeElement?.getAttribute('name')==='paymentSaleId');assert.equal(writes.length,before);
  await input('paymentSaleId').fill('fixture-sale');await input('paymentMethodId').selectOption('cash-fixture');await input('paymentAmount').fill('0');await input('paymentExternalRef').fill('fixture-evidence');await button.click();assert.equal(writes.length,before);
  await input('paymentAmount').fill('20.50');await button.click();await page.waitForFunction(()=>document.querySelector('[name="paymentAmount"]')?.value==='');assert.equal(writes.length,before+1);
 });
 await check('Document tabs and forms fit seven viewport widths in both themes',async()=>{
  for(const kind of ['quotation','memo','invoice']){
   await open(`?kind=${kind}`);await waitEditor();
   for(const theme of ['light','dark'])for(const width of [360,390,768,1024,1280,1440,1920]){
    await page.setViewportSize({width,height:1000});await page.evaluate(theme=>{document.documentElement.dataset.theme=theme;document.documentElement.style.colorScheme=theme;},theme);
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);assert.equal(overflow,false,`${kind} ${theme} ${width}`);
    const tabs=await page.getByRole('tab').all();for(const tab of tabs){const box=await tab.boundingBox();assert(box&&box.width>0&&box.height>=44);}
    if(kind==='quotation'&&[390,1440].includes(width))await page.screenshot({path:path.join(output,`${kind}-${theme}-${width}.png`),fullPage:true});
   }
  }
 });
 assert.deepEqual(pageErrors,[]);assert.deepEqual(consoleErrors,[]);assert.deepEqual(networkFailures,[]);
 assert(writes.every(write=>!write.action||(write.resource==='documents'&&write.body?.reason)),'Only reason-backed document deletion may use a record action.');
 await writeFile(path.join(output,'results.json'),JSON.stringify({checks,fixtureSaves:saved.length,apiWrites:writes.length,pageErrors,consoleErrors,networkFailures,scope:'Component integration with intercepted APIs; database persistence and authenticated server routes not exercised.'},null,2));
 console.log(JSON.stringify({passed:checks.length,fixtureSaves:saved.length,apiWrites:writes.length,output:'.tmp/sales-validation-review'}));
}catch(error){if(page){await page.screenshot({path:path.join(output,'failure.png'),fullPage:true}).catch(()=>{});console.error(JSON.stringify({fieldErrors:await page.locator('.a-field-error').allTextContents(),alerts:await page.getByRole('alert').allTextContents(),writes:writes.map(({resource,action})=>({resource,action})),pageErrors,consoleErrors}));}throw error;}finally{await browser?.close();if(createdFixture)await rm(fixtureDir,{recursive:true,force:true});}
