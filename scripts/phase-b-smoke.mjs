import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
const base='http://localhost:3003';
const checks=[];
async function check(name,work){await work();checks.push(name);console.log('PASS',name);}
await check('Anonymous Admin API denies access',async()=>{const r=await fetch(base+'/api/admin/products');assert.equal(r.status,401);assert.match(r.headers.get('cache-control'),/no-store/);});
await check('Unconfigured public persistence fails explicitly',async()=>{const r=await fetch(base+'/api/requests',{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:JSON.stringify({})});assert.equal(r.status,503);});
await check('Unconfigured authentication fails explicitly',async()=>{const r=await fetch(base+'/api/auth/get-session');assert.equal(r.status,503);});
const executablePath=process.env.AIA_TEST_CHROME||process.env.AIA_REVIEW_BROWSER||(process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':undefined);
const b=await chromium.launch({executablePath});
const page=await b.newPage();
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
try {
 for(const width of [1440,390]) {
  await page.setViewportSize({width,height:900});
  for(const path of ['/','/products','/info/about','/request','/login'])await check(`${path} renders without overflow at ${width}px`,async()=>{
   await page.goto(base+path);
   await page.locator('h1').first().waitFor();
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  });
 }
 await check('Legacy Bengali URL redirects to English',async()=>{await page.goto(base+'/bn?source=legacy');assert.equal(page.url(),base+'/?source=legacy');});
 await check('Admin browser navigation requires sign-in',async()=>{await page.goto(base+'/admin/products');await page.waitForURL(base+'/login');});
 await check('Unavailable login does not accept credentials',async()=>{assert.equal(await page.locator('form fieldset').evaluate(fieldset=>fieldset.disabled),true);});
 await check('Stale cart entries do not crash the request form',async()=>{await page.evaluate(()=>localStorage.setItem('aia-consultation-cart-v1',JSON.stringify([{id:'unavailable-test-only-product',quantity:1}])));await page.goto(base+'/request?entry=cart');await page.locator('form.request-form').waitFor();});
 assert.deepEqual(errors,[],'Browser runtime errors');
 console.log(JSON.stringify({passed:checks.length,browserErrors:errors.length,mode:'backend-disabled production build; no database writes'}));
} finally {await b.close();}
