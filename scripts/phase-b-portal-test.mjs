import assert from 'node:assert/strict';
import {randomBytes,randomInt,randomUUID} from 'node:crypto';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright-core';
import {PrismaClient} from '@prisma/client';
import {hashPassword} from 'better-auth/crypto';
import {allScopes} from '../lib/business/access.ts';
import {emptyQuotation} from '../lib/business/documents.ts';
import {englishContent} from '../lib/business/english-content.ts';
for(const f of ['.env','.env.local'])if(existsSync(f))process.loadEnvFile(f);const target=new URL(process.env.DATABASE_URL);assert(['localhost','127.0.0.1'].includes(target.hostname)&&target.pathname==='/aia'&&!process.env.VERCEL);target.pathname='/aia_workflow_verify_20261110_a1';process.env.DATABASE_URL=target.href;
const db=new PrismaClient(),base='http://localhost:3004',tag='local-qa-'+randomUUID(),password=randomBytes(28).toString('base64url'),users=[];let checks=0,browser,portalPage;
const browserErrors=[];
async function call(jar,path,body,status=200,method=body===undefined?'GET':'POST'){const r=await fetch(base+path,{method,headers:{Origin:base,Cookie:jar,...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});const data=await r.json();assert.equal(r.status,status,path+' '+JSON.stringify(data).slice(0,120));return data;}
async function account(kind,suffix,verified=true){const role=await db.role.create({data:{name:tag+suffix,kind,...(kind==='STAFF'?{permissions:{create:allScopes.map(scope=>({scope}))}}:{})}}),user=await db.user.create({data:{displayName:'LOCAL VERIFICATION ONLY',phone:'+88019'+randomInt(10_000_000,100_000_000),email:tag+suffix+'@example.invalid',emailVerified:verified,roles:{create:{roleId:role.id}}}});users.push(user);await db.account.create({data:{userId:user.id,providerId:'credential',accountId:user.id,password:await hashPassword(password)}});const response=await fetch(base+'/api/auth/sign-in/email',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify({email:user.email,password})});assert.equal(response.status,200);return {user,cookie:response.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ')};}
async function check(name,fn){await fn();checks++;console.log('PASS',name);}
try{
 const staff=await account('STAFF','-staff'),customer=await account('CUSTOMER','-customer'),other=await account('CUSTOMER','-other');
 const draft={...emptyQuotation(),client:'ISOLATED PORTAL CUSTOMER',email:customer.user.email,date:new Date().toISOString().slice(0,10),items:[{id:randomUUID(),code:'VERIFY',description:'Isolated portal test',unit:'pcs',quantity:'1',unitPrice:'100'}]};let quote;
 await check('Drafts cannot be shared and anonymous portal access fails closed',async()=>{quote=await call(staff.cookie,'/api/admin/quotations',{expectedRevision:0,draft});await call(staff.cookie,`/api/admin/quotations/${quote.versionId}/portal-grant`,{confirm:true},422);await call('','/api/portal',undefined,401);assert.equal((await call(customer.cookie,'/api/portal')).length,0);await call(customer.cookie,'/api/portal?version='+quote.versionId,undefined,404);});
 await check('Explicit grant exposes only the verified recipient issued snapshot',async()=>{for(const action of ['submit','approve','issue'])await call(staff.cookie,`/api/admin/quotations/${quote.versionId}/${action}`,{confirm:true});await call(staff.cookie,`/api/admin/quotations/${quote.versionId}/portal-grant`,{confirm:true});assert((await call(customer.cookie,'/api/portal')).some(g=>g.quotationVersion.id===quote.versionId));const preview=await call(customer.cookie,'/api/portal?version='+quote.versionId+'&lang=en');assert(preview.html.includes('ISSUED'));await call(customer.cookie,'/api/portal?version='+quote.versionId+'&lang=bn',undefined,422);assert.equal((await call(other.cookie,'/api/portal')).length,0);await call(other.cookie,'/api/portal?version='+quote.versionId,undefined,404);await call(staff.cookie,'/api/portal',undefined,403);await call(customer.cookie,'/api/admin/quotations',undefined,403);});
 await check('Authenticated inquiries link only the verified submitting customer without granting quotations',async()=>{const grants=await db.portalGrant.count({where:{userId:customer.user.id}}),body={idempotencyKey:randomUUID(),kind:'ENQUIRY',name:'ISOLATED REGISTERED CUSTOMER',email:customer.user.email,phone:'+8801700000001',address:'Isolated customer address',requirements:'Isolated authenticated request',preferredCommunication:'email',items:[],consent:true};async function send(cookie,email){const response=await fetch(base+'/api/requests',{method:'POST',headers:{Origin:base,Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify({...body,idempotencyKey:randomUUID(),email})});assert([200,201].includes(response.status));return response.json();}const own=await send(customer.cookie,customer.user.email),row=await db.customerRequest.findUnique({where:{reference:own.reference},include:{customer:true}});assert.equal(row.customer.userId,customer.user.id);const guest=await send(other.cookie,customer.user.email);assert.equal((await db.customerRequest.findUnique({where:{reference:guest.reference}})).customerId,null);await db.user.update({where:{id:other.user.id},data:{emailVerified:false}});const unverified=await send(other.cookie,other.user.email);assert.equal((await db.customerRequest.findUnique({where:{reference:unverified.reference}})).customerId,null);await db.user.update({where:{id:other.user.id},data:{emailVerified:true,disabledAt:new Date()}});const suspended=await send(other.cookie,other.user.email);assert.equal((await db.customerRequest.findUnique({where:{reference:suspended.reference}})).customerId,null);const employee=await send(staff.cookie,staff.user.email);assert.equal((await db.customerRequest.findUnique({where:{reference:employee.reference}})).customerId,null);assert.equal(await db.portalGrant.count({where:{userId:customer.user.id}}),grants);});
 async function assertPortalShell(counts){
  const header=portalPage.locator('header').filter({has:portalPage.getByRole('navigation',{name:'Customer portal'})});
  await header.waitFor();
  assert.equal(await header.locator('.brand').getAttribute('href'),'/');
  for(const [name,href] of [['Dashboard','/account'],['Browse Catalog','/'],['Request a Quotation','/request']]){
   assert.equal(await header.getByRole('link',{name,exact:true}).getAttribute('href'),href);
  }
  assert.equal(await header.getByText(customer.user.displayName,{exact:true}).isVisible(),true);
  assert.equal(await header.getByRole('button',{name:'Sign out',exact:true}).isEnabled(),true);
  const summary=portalPage.locator('dl[aria-label="Quotation summary"]');
  assert.deepEqual(await summary.locator('dt').allTextContents(),['Total Quotations','Pending / Active Quotations','Approved Quotations']);
  assert.deepEqual(await summary.locator('dd').allTextContents(),counts);
 }
 if(!process.env.AIA_SKIP_BROWSER)await check('Customer dashboard renders shared quotations in English and redirects legacy URLs',async()=>{
  browser=await chromium.launch({executablePath:process.env.AIA_TEST_CHROME??(process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':undefined),headless:true});
  portalPage=await browser.newPage();
  portalPage.on('pageerror',error=>browserErrors.push(error.message));
  await portalPage.goto(base+'/login');
  await portalPage.locator('input[name=identifier]').fill(customer.user.email);
  await portalPage.locator('input[name=password]').fill(password);
  await portalPage.getByRole('button',{name:'Sign In',exact:true}).click();
  await portalPage.waitForURL('**/account');
  const open=portalPage.getByRole('button',{name:'Open quotation / print PDF',exact:true});
  await open.waitFor();
  await assertPortalShell(['1','1','0']);
  await open.click();
  await portalPage.waitForSelector('iframe');
  await portalPage.goto(base+'/bn/account');
  await portalPage.waitForURL(base+'/account');
  await portalPage.getByRole('navigation',{name:'Customer portal'}).waitFor();
  assert.equal(await portalPage.getByRole('button',{name:'Sign out',exact:true}).isEnabled(),true);
 });
 await check('Grant revocation applies immediately to existing customer sessions',async()=>{await call(staff.cookie,`/api/admin/quotations/${quote.versionId}/portal-revoke`,{confirm:true});await call(customer.cookie,'/api/portal?version='+quote.versionId,undefined,404);assert.equal((await call(customer.cookie,'/api/portal')).length,0);});
 if(portalPage)await check('Empty customer dashboard keeps its shell, zero counts, request links, and sign-out',async()=>{
  await portalPage.goto(base+'/account');
  const quotations=portalPage.getByRole('region',{name:'Your quotations'});
  await quotations.getByRole('heading',{name:'No quotations yet'}).waitFor();
  await assertPortalShell(['0','0','0']);
  assert.equal(await quotations.getByRole('link',{name:'Request a Quotation'}).getAttribute('href'),'/request');
  assert.equal(await quotations.getByRole('link',{name:'Browse Catalog'}).getAttribute('href'),'/');
  const signOut=portalPage.getByRole('banner').getByRole('button',{name:'Sign out',exact:true});
  const confirmation=portalPage.getByRole('alertdialog',{name:'Sign out of your account?'});
  let signOutRequests=0;
  portalPage.on('request',request=>{
   if(new URL(request.url()).pathname==='/api/auth/sign-out')signOutRequests++;
  });
  for(const dismiss of [
   ()=>confirmation.getByRole('button',{name:'Cancel',exact:true}).click(),
   ()=>portalPage.keyboard.press('Escape'),
   ()=>portalPage.locator('.a-confirm-backdrop').click({position:{x:2,y:2}}),
  ]){
   await signOut.click();
   await confirmation.waitFor();
   await dismiss();
   await confirmation.waitFor({state:'hidden'});
   assert.equal(portalPage.url(),base+'/account');
  }
  assert.equal(signOutRequests,0);
  assert.equal((await portalPage.request.get(base+'/api/portal')).status(),200);
  await signOut.click();
  await confirmation.getByRole('button',{name:'Sign out',exact:true}).click();
  await portalPage.waitForURL('**/login');
  assert.equal(signOutRequests,1);
  assert.equal(await portalPage.evaluate(()=>fetch('/api/portal').then(response=>response.status)),401);
  assert.deepEqual(browserErrors,[]);
  await browser.close();
  browser=undefined;
 });
 await check('Manual dispatch changes only status and appends evidence history',async()=>{const before=await db.quotationVersion.findUnique({where:{id:quote.versionId}});await call(staff.cookie,`/api/admin/quotations/${quote.versionId}/mark-sent`,{confirm:true,deliveryReference:'Isolated external delivery receipt'});const after=await db.quotationVersion.findUnique({where:{id:quote.versionId}});assert.equal(after.status,'SENT');assert.equal(after.contentHash,before.contentHash);assert.equal(after.issuedAt.toISOString(),before.issuedAt.toISOString());assert(await db.quotationStatusEvent.findFirst({where:{versionId:quote.versionId,status:'SENT'}}));});
 await check('Document defaults persist, reject stale changes and preserve issued snapshots',async()=>{const settings=await call(staff.cookie,'/api/admin/document-settings'),{numbering,...data}=settings;assert(Array.isArray(numbering));await call(staff.cookie,'/api/admin/document-settings',{...data,taxPercent:'7.5',validDays:14,terms:{en:'Isolated default terms'},documentFooter:{en:'Isolated footer'}},200,'PUT');const defaults=await call(staff.cookie,'/api/admin/quotations/defaults');assert.equal(defaults.taxPercent,'7.5');assert.equal(defaults.validDays,14);await call(staff.cookie,'/api/admin/document-settings',{...data,taxPercent:'9'},409,'PUT');assert.equal((await db.quotationVersion.findUnique({where:{id:quote.versionId}})).termsSnapshot.draft.terms,draft.terms);});
 await check('Published SEO and authorized CSV reporting read persisted records',async()=>{const about=(await call(staff.cookie,'/api/admin/content?slug=about'))[0],draft=englishContent({...about.draft,id:about.id,revision:about.revision});draft.seo.en.title='ISOLATED SEO TITLE';draft.seo.en.description='Isolated persisted SEO description';const saved=await call(staff.cookie,'/api/admin/content',draft,200,'PUT');await call(staff.cookie,'/api/admin/content/'+saved.id+'/publish',{revision:saved.revision});const response=await fetch(base+'/info/about');assert((await response.text()).includes('<title>ISOLATED SEO TITLE | '));const report=await fetch(base+'/api/admin/reports?days=7&format=csv',{headers:{Cookie:staff.cookie}});assert.equal(report.status,200);assert.equal((await report.text()).split('\r\n').length,8);});
 await check('Per-user denials block sharing, exports and settings writes',async()=>{await db.userPermission.createMany({data:['quotations.manage','reports.export','company.update'].map(scope=>({userId:staff.user.id,scope,effect:'DENY'}))});await call(staff.cookie,`/api/admin/quotations/${quote.versionId}/portal-grant`,{confirm:true},403);const report=await fetch(base+'/api/admin/reports?format=csv',{headers:{Cookie:staff.cookie}});assert.equal(report.status,403);await call(staff.cookie,'/api/admin/document-settings',{},403,'PUT');});
 console.log(JSON.stringify({passed:checks,sourceDatabaseModified:false,realEmailSent:false}));
}finally{await browser?.close();for(const user of users){await db.session.deleteMany({where:{userId:user.id}});await db.user.update({where:{id:user.id},data:{disabledAt:new Date()}});}await db.$disconnect();}
