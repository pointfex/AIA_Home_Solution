// Real Workspace component regression with synthetic intercepted responses; no database writes.
import assert from 'node:assert/strict';
import {mkdir,writeFile,rm} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {chromium} from 'playwright-core';
const root=fileURLToPath(new URL('..',import.meta.url));
const base=process.env.AIA_TEST_BASE||'http://localhost:3000';
assert(['localhost','127.0.0.1'].includes(new URL(base).hostname));
const name='dashboard-component-qa-'+process.pid,dir=path.join(root,'app',name),out=path.join(root,'.tmp','bug-report-review','bug-01');
const today=new Date().toISOString().slice(0,10);
const initial={source:'POSTGRESQL',financial:true,days:30,salesCount:1,salesTotal:'1000.00',paid:'200.00',balance:'800.00',returnCredits:'0.00',refunds:'0.00',requests:1,products:0,categories:0,projects:0,customers:0,quotations:0,services:0,collection:[0,1,0],activity:[],series:[{date:today,sales:'1000.00',payments:'200.00'}]};
const fixture=`import {Suspense} from 'react';import {connection} from 'next/server';import {notFound} from 'next/navigation';import {Workspace} from '@/components/admin/workspace';import '@/app/admin.css';import '@/app/administration.css';async function Fixture(){await connection();if(process.env.NODE_ENV!=='development')notFound();return <Workspace locale="en" initialSection="dashboard" actor={{id:'synthetic-dashboard-qa',kind:'ADMIN',active:true,root:false,customerOnly:false,roles:['Admin'],allowed:[],denied:[]}} initialDashboard={${JSON.stringify(initial)}}/>;}export default function Page(){return <Suspense fallback={<p>Loading dashboard fixture…</p>}><Fixture/></Suspense>}`;
let browser,page,created=false,state=structuredClone(initial),failNext=false,dashboardReads=0;
const errors=[],checks=[],queries=[];
const requestRow=i=>({id:'request-'+i,reference:'REQ-QA-'+i,kind:'ENQUIRY',status:'PENDING_REVIEW',createdAt:new Date().toISOString(),requirements:'Synthetic dashboard verification',contactSnapshot:{name:'Dashboard QA '+i,phone:'01712345678',email:'qa@example.invalid'},guest:{name:'Dashboard QA '+i,phone:'01712345678',email:'qa@example.invalid'},items:[],notes:[],history:[],visits:[]});
async function check(label,fn){await fn();checks.push(label);console.log('PASS',label);}
try{
 await mkdir(dir);created=true;await writeFile(path.join(dir,'page.tsx'),fixture);await mkdir(out,{recursive:true});
 browser=await chromium.launch({executablePath:process.env.AIA_TEST_CHROME||'/snap/bin/chromium',headless:true,args:['--no-sandbox']});
 page=await browser.newPage({viewport:{width:1440,height:1000}});page.setDefaultTimeout(8000);await page.clock.install();
 page.on('pageerror',error=>errors.push(error.message));page.on('console',message=>{if(message.type()==='error'&&!/Failed to load resource/.test(message.text()))errors.push(message.text());});
 await page.route('**/api/admin/**',async route=>{
  const request=route.request(),url=new URL(request.url());assert.equal(request.method(),'GET');queries.push(url.pathname+url.search);
  if(url.pathname==='/api/admin/dashboard'){
   dashboardReads++;if(failNext){failNext=false;return route.fulfill({status:503,json:{error:'TEMPORARY_FAILURE'}});}
   return route.fulfill({json:{...state,days:Number(url.searchParams.get('days')),series:state.series}});
  }
  if(url.pathname==='/api/admin/requests')return route.fulfill({json:Array.from({length:state.requests},(_,i)=>requestRow(i+1))});
  return route.fulfill({json:[]});
 });
 const value=async(label,expected)=>{await page.waitForFunction(({label,expected})=>[...document.querySelectorAll('.a-kpi')].some(card=>card.querySelector('div > span')?.textContent===label&&card.querySelector('strong')?.textContent===expected),{label,expected},{timeout:5000});};
 await page.goto(`${base}/${name}`);await page.locator('.a-workspace[data-workspace-ready]').waitFor();await value('Recorded sales','1,000.00');
 await check('Open dashboard refreshes sales, payments, balances, collection and requests on window focus',async()=>{
  state={...state,salesCount:2,salesTotal:'1800.00',paid:'1800.00',balance:'0.00',requests:2,collection:[2,0,0],series:[{date:today,sales:'1800.00',payments:'1800.00'}]};
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await value('Recorded sales','1,800.00');await value('Recorded payments','1,800.00');await value('Outstanding balance','0.00');await value('Customer requests','2');
  assert(await page.locator('.a-revenue-chart circle').first().getAttribute('aria-label').then(label=>label.includes('1,800.00')));
  assert(queries.some(query=>query.startsWith('/api/admin/requests?')&&query.includes('active=true')));
 });
 await check('Explicit refresh reads changed records and preserves the selected period',async()=>{
  await page.getByLabel('Revenue period').selectOption('7');
  state={...state,requests:3};await page.getByRole('button',{name:'Refresh dashboard',exact:true}).click();await value('Customer requests','3');
  assert.equal(await page.getByLabel('Revenue period').inputValue(),'7');assert(queries.includes('/api/admin/dashboard?days=7'));
 });
 await check('Automatic refresh updates an open visible dashboard without navigation',async()=>{
  state={...state,requests:4};const before=dashboardReads;
  await page.clock.fastForward(30001);await value('Customer requests','4');assert(dashboardReads>before);
 });
 await check('Refresh failure is visible and retry retrieves current data',async()=>{
  failNext=true;await page.getByRole('button',{name:'Refresh dashboard',exact:true}).click();await page.getByRole('heading',{name:'Dashboard unavailable'}).waitFor();
  state={...state,requests:5};await page.getByRole('button',{name:'Retry',exact:true}).click();await value('Customer requests','5');await page.getByText('Dashboard QA 5',{exact:true}).waitFor();
 });
 await check('Updated dashboard fits desktop and mobile in both themes',async()=>{
  for(const theme of ['light','dark'])for(const width of [390,768,1440]){
   await page.setViewportSize({width,height:1000});await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,`${theme} ${width}`);
   if(width!==768)await page.screenshot({path:path.join(out,`dashboard-${theme}-${width}.png`),fullPage:true});
  }
 });
 assert.deepEqual(errors,[]);await writeFile(path.join(out,'component-results.json'),JSON.stringify({checks,errors,dashboardReads,scope:'real components; synthetic API responses; no database writes'},null,2));
 console.log(JSON.stringify({passed:checks.length,dashboardReads}));
}catch(error){if(page){await page.screenshot({path:path.join(out,'component-failure.png'),fullPage:true}).catch(()=>{});console.error(JSON.stringify({recordedSales:await page.locator('.a-kpi').first().textContent(),dashboardReads,errors}));}throw error;}
finally{await browser?.close();if(created)await rm(dir,{recursive:true,force:true});}
