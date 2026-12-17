// Real browser/API persistence checks on the explicitly approved isolated QA target.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {randomBytes,randomUUID,randomInt} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {PrismaClient} from '@prisma/client';
import {hashPassword} from 'better-auth/crypto';
import {chromium} from 'playwright-core';

const target=JSON.parse(await readFile('.tmp/bugfix-qa/target.json','utf8'));
const base=target.env.BETTER_AUTH_URL,url=new URL(target.env.DATABASE_URL);
assert.equal(base,'http://localhost:3011');assert.equal(url.hostname,'127.0.0.1');assert.equal(url.port,'55439');assert.equal(url.pathname,'/aia_bugfix_qa');
const inspected=spawnSync('docker',['inspect',target.containerId],{encoding:'utf8'});assert.equal(inspected.status,0);
assert.equal(JSON.parse(inspected.stdout)[0].Config.Labels['aia.bugfix.qa'],target.label);
const db=new PrismaClient({datasourceUrl:target.env.DATABASE_URL,log:[]});
const checks=[],errors=[],out='.tmp/bug-report-review/bug-13';let browser,customer,otherSession,page;
const phone=()=>'+88014'+String(randomInt(100000000)).padStart(8,'0');
async function seed(withEmail=true){
 const password=randomBytes(24).toString('base64url'),email=randomUUID()+(withEmail?'@example.invalid':'@phone.aia.invalid'),mobile=phone();
 const user=await db.user.create({data:{displayName:'Profile Customer',phone:mobile,email,emailVerified:withEmail,roles:{create:{role:{create:{name:randomUUID(),kind:'CUSTOMER'}}}},customer:{create:{name:'Profile Customer',phone:mobile,email:withEmail?email:null}}},include:{customer:true}});
 await db.account.create({data:{userId:user.id,accountId:user.id,providerId:'credential',password:await hashPassword(password)}});
 return {...user,password};
}
async function api(context,body,status=200,origin=base){
 const response=await context.request.fetch(base+'/api/portal/profile',{method:body?'PATCH':'GET',headers:{Origin:origin},...(body?{data:body}:{})});
 const data=await response.json();assert.equal(response.status(),status,'Profile API: '+(data.error||''));
 assert.match(response.headers()['cache-control'],/no-store/);return data;
}
function input(profile,changes={}){const {hasPassword,...values}=profile;void hasPassword;return {...values,...changes};}
async function check(label,fn){await fn();checks.push(label);console.log('PASS',label);}
async function signIn(context,user,login=user.email){
 for(let attempt=0;;attempt++){
  const response=await context.request.post(base+'/api/auth/sign-in/email',{headers:{Origin:base},data:{email:login,password:user.password}});
  if(response.status()===429&&attempt<2){console.log('Waiting for the real sign-in rate limit before retrying.');await delay(61000);continue;}
  assert.equal(response.status(),200);return;
 }
}
try{
 await mkdir(out,{recursive:true});const identity=await seed(),outsider=await seed();
 await db.customerAddress.createMany({data:[{id:'a-'+randomUUID(),customerId:identity.customer.id,label:'Home',address:'Original primary address',latitude:'23.8',longitude:'90.4',consentAt:new Date()},{id:'z-'+randomUUID(),customerId:identity.customer.id,label:'Office',address:'Keep this additional address'}]});
 browser=await chromium.launch({executablePath:'/snap/bin/chromium',headless:true,args:['--no-sandbox']});
 customer=await browser.newContext({viewport:{width:1440,height:1000}});otherSession=await browser.newContext();await signIn(customer,identity);await signIn(otherSession,identity);
 page=await customer.newPage();page.setDefaultTimeout(15000);
 page.on('pageerror',error=>errors.push(error.message));page.on('console',message=>{if(message.type()==='error'&&!message.text().includes('Failed to load resource'))errors.push(message.text());});
 await check('Customer name opens profile; own contact details render and invalid input stays local',async()=>{
  await page.goto(base+'/account');await page.getByRole('link',{name:'View your profile',exact:true}).click();await page.waitForURL('**/account/profile');
  await page.getByRole('heading',{name:'Your profile',exact:true}).waitFor();await page.waitForFunction(()=>document.querySelector('[name="name"]')?.value==='Profile Customer');
  assert.equal(await page.getByLabel('Primary address (optional)',{exact:true}).inputValue(),'Original primary address');
  let writes=0;const record=request=>{if(request.method()==='PATCH')writes++;};page.on('request',record);
  await page.getByLabel('Full name',{exact:true}).fill(' ');await page.getByRole('button',{name:'Save profile',exact:true}).click();
  await page.locator('[name="name"][aria-invalid="true"]').waitFor();assert.equal(writes,0);assert.equal(await page.locator('[name="name"]').evaluate(element=>element===document.activeElement),true);
  page.off('request',record);await page.getByLabel('Full name',{exact:true}).fill('Updated Customer');
 });
 let stale;
 await check('Name/address save persists in User and CRM, updates header, preserves other addresses and survives reload',async()=>{
  stale=await api(customer);await page.getByLabel('Primary address (optional)',{exact:true}).fill('House 42, Dhaka');
  await page.getByRole('button',{name:'Save profile',exact:true}).click();await page.getByRole('status').filter({hasText:'Profile saved.'}).waitFor();
  assert.equal(await page.getByRole('link',{name:'View your profile',exact:true}).innerText(),'Updated Customer');
  const user=await db.user.findUniqueOrThrow({where:{id:identity.id},include:{customer:{include:{addresses:true}}}});
  assert.equal(user.displayName,'Updated Customer');assert.equal(user.customer.name,'Updated Customer');
  assert(user.customer.addresses.some(row=>row.label==='Home'&&row.address==='House 42, Dhaka'));
  const primary=user.customer.addresses.find(row=>row.label==='Home');assert.equal(primary.latitude,null);assert.equal(primary.longitude,null);assert.equal(primary.consentAt,null);
  assert(user.customer.addresses.some(row=>row.label==='Office'&&row.address==='Keep this additional address'));
  await page.reload();await page.waitForFunction(()=>document.querySelector('[name="name"]')?.value==='Updated Customer');
 });
 await check('Stale revisions, extra ownership fields, bad origin, anonymous and Admin access are rejected',async()=>{
  await api(customer,input(stale,{name:'Overwrite'}),409);
  const profile=await api(customer);
  await api(customer,input(profile,{userId:outsider.id}),422);
  await api(customer,input(profile),403,'https://invalid.example');
  const anonymous=await browser.newContext();await api(anonymous,undefined,401);await anonymous.close();
  const admin=await browser.newContext({storageState:'.tmp/bugfix-qa/browser-state.json'});await api(admin,undefined,403);await admin.close();
  assert.equal((await db.user.findUniqueOrThrow({where:{id:outsider.id}})).displayName,'Profile Customer');
 });
 await check('Email/phone changes require the current password and reject occupied contacts',async()=>{
  const profile=await api(customer);
  await api(customer,input(profile,{email:outsider.email}),403);
  await api(customer,input(profile,{email:outsider.email,currentPassword:'incorrect'}),403);
  await api(customer,input(profile,{email:outsider.email,currentPassword:identity.password}),409);
  await api(customer,input(profile,{phone:outsider.phone,currentPassword:identity.password}),409);
 });
 let newEmail,newPhone;
 await check('Identity changes save canonically, reset email verification, revoke other sessions and allow new sign-in',async()=>{
  newEmail='changed-'+randomUUID()+'@example.invalid';newPhone=phone();
  await page.getByLabel('Email (optional)',{exact:true}).fill(newEmail.toUpperCase());
  await page.getByLabel('Phone',{exact:true}).fill('0'+newPhone.slice(4));
  await page.locator('[name="currentPassword"]').fill(identity.password);
  await page.getByRole('button',{name:'Save profile',exact:true}).click();await page.getByRole('status').filter({hasText:'Profile saved.'}).waitFor();
  const saved=await api(customer);assert.equal(saved.email,newEmail);assert.equal(saved.phone,newPhone);
  const user=await db.user.findUniqueOrThrow({where:{id:identity.id},include:{customer:true}});
  assert.equal(user.emailVerified,false);assert.equal(user.customer.email,newEmail);assert.equal(user.customer.phone,newPhone);
  await api(otherSession,undefined,401);
  const fresh=await browser.newContext();await signIn(fresh,identity,newPhone);assert.equal((await api(fresh)).email,newEmail);await fresh.close();
 });
 await check('Failed network save preserves edits and retry succeeds',async()=>{
  await page.getByLabel('Primary address (optional)',{exact:true}).fill('Preserved offline address');
  await customer.setOffline(true);await page.getByRole('button',{name:'Save profile',exact:true}).click();await page.getByRole('alert').filter({hasText:'Could not connect.'}).waitFor();
  assert.equal(await page.getByLabel('Primary address (optional)',{exact:true}).inputValue(),'Preserved offline address');
  await customer.setOffline(false);await page.getByRole('button',{name:'Save profile',exact:true}).click();await page.getByRole('status').filter({hasText:'Profile saved.'}).waitFor();
 });
 await check('Phone-only profiles hide the private login alias and can add a real email',async()=>{
  const phoneOnly=await seed(false),context=await browser.newContext();await signIn(context,phoneOnly,phoneOnly.phone);
  const profile=await api(context);assert.equal(profile.email,'');assert(!JSON.stringify(profile).includes('@phone.aia.invalid'));
  const saved=await api(context,input(profile,{email:'added-'+randomUUID()+'@example.invalid',currentPassword:phoneOnly.password}));assert(saved.email.endsWith('@example.invalid'));await context.close();
 });
 await check('Credential-less identity edits require a recent authenticated session',async()=>{
  const user=await seed(),context=await browser.newContext();await signIn(context,user);
  // Retain a genuinely authenticated session, then model an account with no password.
  await db.account.update({where:{providerId_accountId:{providerId:'credential',accountId:user.id}},data:{password:null}});
  const profile=await api(context);assert.equal(profile.hasPassword,false);
  const changed=await api(context,input(profile,{phone:phone()}));
  await db.session.updateMany({where:{userId:user.id},data:{createdAt:new Date(Date.now()-6*60_000)}});
  const denied=await api(context,input(changed,{phone:phone()}),403);assert.equal(denied.error,'RECENT_SIGN_IN_REQUIRED');
  assert.equal((await api(context,input(changed,{name:'Updated without identity change'}))).name,'Updated without identity change');
  await context.close();
 });
 await check('Profile fields and actions fit mobile through desktop in light/dark themes',async()=>{
  for(const theme of ['light','dark'])for(const width of [360,390,768,1024,1440,1920]){
   await page.setViewportSize({width,height:1100});await page.emulateMedia({reducedMotion:'reduce'});await page.evaluate(theme=>{document.documentElement.dataset.theme=theme;if(document.activeElement instanceof HTMLElement)document.activeElement.blur();},theme);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,`${theme} ${width}`);
   const field=await page.locator('[name="name"]').boundingBox();assert(field.width>=200);
   await page.locator('[data-brand-preloader]').waitFor({state:'detached'});await page.screenshot({path:`${out}/${theme}-${width}.png`,fullPage:true});
  }
 });
 assert.deepEqual(errors,[]);await customer.storageState({path:'.tmp/bugfix-qa/profile-browser-state.json'});await writeFile(out+'/live-results.json',JSON.stringify({checks,errors,apiInterception:false,isolated:true},null,2));
}finally{await browser?.close();await db.$disconnect();}
