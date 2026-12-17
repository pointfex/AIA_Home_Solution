// Real workspace navigation with synthetic APIs; no database writes or authentication bypass.
import assert from 'node:assert/strict';
import {mkdir,writeFile,rm} from 'node:fs/promises';
import {chromium} from 'playwright-core';

const base=process.env.AIA_TEST_BASE||'http://localhost:3000';
assert(['localhost','127.0.0.1'].includes(new URL(base).hostname));
const routeName='repeat-commercial-qa-'+process.pid;
const fixtureDir=new URL(`../app/${routeName}/`,import.meta.url);
const fixture=`import {Suspense} from 'react';
import Link from 'next/link';
import {connection} from 'next/server';
import {notFound} from 'next/navigation';
import {Workspace} from '@/components/admin/workspace';
import '@/app/admin.css';
import '@/app/administration.css';
async function Fixture(){
 await connection();if(process.env.NODE_ENV!=='development')notFound();
 return <><nav aria-label="QA navigation" style={{position:"fixed",top:0,right:0,zIndex:9999,background:"white"}}>{['memo','quotation'].map(kind=><Link key={kind} href={'/${routeName}/sales-documents?kind='+kind+'&request=fixture-request'}>Open {kind} fixture</Link>)}</nav><Workspace locale="en" initialSection="sales-documents" actor={{id:'synthetic-qa',kind:'ADMIN',active:true,root:false,customerOnly:false,roles:['Admin'],allowed:[],denied:[]}}/></>;
}
export default function Page(){return <Suspense fallback={<p>Loading fixture…</p>}><Fixture/></Suspense>}
`;
const request={id:'fixture-request',reference:'REQ-REPEAT-QA',kind:'ENQUIRY',status:'PENDING_REVIEW',createdAt:'2026-12-17T10:00:00Z',requirements:'Synthetic memo request',contactSnapshot:{name:'Repeat navigation client',phone:'01712345678'},guest:null,items:[],history:[],notes:[],visits:[]};
const saved=[],errors=[],failedResponses=[];
let browser,page,createdFixture=false;
try{
 await mkdir(fixtureDir);createdFixture=true;
 await mkdir(new URL('[...section]/',fixtureDir));
 await writeFile(new URL('[...section]/page.tsx',fixtureDir),fixture);
 browser=await chromium.launch({executablePath:process.env.AIA_TEST_CHROME||'/snap/bin/chromium',headless:true,args:['--no-sandbox']});
 page=await browser.newPage({viewport:{width:1440,height:1000}});
 page.setDefaultTimeout(20000);
 page.on('pageerror',error=>errors.push(error.message));
 page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
 page.on('response',response=>{if(response.status()>=400)failedResponses.push({url:response.url(),status:response.status()});});
 await page.route('**/api/auth/**',route=>route.fulfill({json:{}}));
 await page.route('**/api/admin/**',async route=>{
  const url=new URL(route.request().url()),resource=url.pathname.split('/')[3],action=url.pathname.split('/')[4];
  const json=data=>route.fulfill({json:data});
  if(route.request().method()!=='GET'){
   assert(['documents','quotations'].includes(resource)&&!action,'Unexpected write');
   const body=route.request().postDataJSON();
   const row={id:'saved-'+saved.length,requestId:body.requestId,kind:body.kind,versions:[{id:'version-'+saved.length,revision:1,status:'DRAFT',...(resource==='quotations'?{termsSnapshot:{draft:body.draft}}:{body:JSON.stringify({draft:{...body.draft,kind:body.kind,issuer:body.issuer,payments:[],sourceQuotation:null,demo:false}})})}],resource};
   saved.push(row);return json({id:row.id});
  }
  if(action==='context')return json({name:'Synthetic QA company',address:'Fixture address',phone:'01712345678',email:'qa@example.invalid',logo:'',documentFooter:'',stamp:'QA'});
  if(action==='defaults')return json({revision:0,taxPercent:'0',validDays:0,terms:{en:''},paymentTerms:{en:''},deliveryTerms:{en:''}});
  if(resource==='requests')return json(action==='summary'?{total:1,today:1,week:1,pending:1}:[request]);
  if(resource==='products')return json({rows:[]});
  if(['quotations','documents'].includes(resource))return json(saved.filter(row=>row.resource===resource&&(!url.searchParams.has('id')||row.id===url.searchParams.get('id'))));
  return json([]);
 });
 await page.goto(`${base}/${routeName}/sales-documents?kind=memo&request=fixture-request`);
 await page.locator('.a-workspace[data-workspace-ready]').waitFor();
 const input=name=>page.locator(`[name="${name}"]`);
 await input('memoClient').waitFor();
 await page.waitForFunction(()=>document.querySelector('[name="memoClient"]')?.value==='Repeat navigation client');
 await page.getByRole('button',{name:'Save Sales memo',exact:true}).click();
 await page.getByRole('dialog',{name:/Saved/}).waitFor();
 await page.getByRole('button',{name:/Create New/}).click();
 assert.equal(saved.length,1);
 for(const kind of ['memo','memo','quotation','quotation']){
  await page.locator('.a-sidebar').getByRole('button',{name:/Requests/i}).click();
  await input('requestSearch').waitFor();
  const actualLink=page.getByRole('link',{name:kind==='memo'?'Add to sales memo':'Add to quotation',exact:true});
  assert.equal(await actualLink.getAttribute('href'),`/admin/sales-documents?kind=${kind}&request=fixture-request`);
  // Same Next Link lifecycle, with only the route prefix replaced by the development fixture.
  await page.getByRole('link',{name:`Open ${kind} fixture`,exact:true}).click();
  const field=kind==='memo'?'memoClient':'quoteClient';
  await input(field).waitFor();
  await page.waitForFunction(field=>document.querySelector(`[name="${field}"]`)?.value==='Repeat navigation client',field);
  assert.equal(await page.getByRole('tab',{selected:true}).getAttribute('id'),`commercial-tab-${kind}`);
 }
 await page.goBack();await input('requestSearch').waitFor();
 await page.goForward();await input('quoteClient').waitFor();
 await mkdir(new URL('../.tmp/repeat-commercial-review/',import.meta.url),{recursive:true});
 await page.screenshot({path:new URL('../.tmp/repeat-commercial-review/desktop.png',import.meta.url).pathname,fullPage:true});
 await page.setViewportSize({width:390,height:1000});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
 await page.screenshot({path:new URL('../.tmp/repeat-commercial-review/mobile.png',import.meta.url).pathname,fullPage:true});
 assert.deepEqual(errors,[]);assert.deepEqual(failedResponses,[]);
 console.log('PASS: save memo, repeat memo/quotation links, request prefill, Back/Forward, mobile overflow, console and network checks. All APIs intercepted; authenticated routes and database persistence not exercised.');
}catch(error){
 console.error({errors,failedResponses,url:page?.url()});throw error;
}finally{
 await browser?.close();
 if(createdFixture)await rm(fixtureDir,{recursive:true,force:true});
}
