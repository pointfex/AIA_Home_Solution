import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {verifyEmailWebhook,emailSendingConfigured,ResendProvider,DeliveryError} from '../lib/business/email-provider.ts';
import {processEmailJob,reconcileDelivery} from '../lib/business/email-delivery.ts';
import {renderCreditNote} from '../lib/business/credit-note.ts';
import {navigationSchema} from '../lib/business/editorial.ts';
import {contentInput, publishedContentBodySchema} from "../lib/business/validation.ts";
import {infoPageKeys, infoPath, resolveInfoRoute} from "../lib/info-routes.ts";
import {hasLegacyTranslations,hasPublicEditorialTranslations,hasPublicImageTranslations} from '../lib/business/legacy-translations.ts';
import {englishContent} from '../lib/business/english-content.ts';
import {dictionaries, href, text} from '../lib/i18n.ts';
import {navigationKeys} from '../lib/navigation.ts';
test('website copy and links expose English without a locale prefix',()=>{
  assert.deepEqual(Object.keys(dictionaries),['en']);
  assert.equal(href('en'),'/');
  assert.equal(href('en','products'),'/products');
  assert.deepEqual(text('Example'),{en:'Example',bn:''});
});
test('legacy translation guard detects nested content without blocking empty placeholders',()=>{
  assert.equal(hasLegacyTranslations({title:{en:'Title',bn:''},body:{bn:{copy:{},hiddenSections:[]}}}),false);
  assert.equal(hasLegacyTranslations({body:{en:{project:{name:{en:'Title',bn:'old translation'}}}}}),true);
  assert.equal(hasLegacyTranslations({body:{bn:{infoPage:{sections:[{text:'old text'}]}}}}),true);
  assert.equal(hasLegacyTranslations({body:{en:{copy:{title:'\u09ac\u09be\u0982\u09b2\u09be'}}}}),true);
  assert.equal(hasLegacyTranslations({message:'private user content',language:'bn'}),false);
});
test('English editor payloads omit legacy translations without mutating source data',()=>{
  const input={title:{en:'Hello',bn:'old'},body:{en:{items:[{name:{en:'Light',bn:'old'}}]},bn:{copy:'old'}},revision:2};
  assert.deepEqual(englishContent(input),{title:{en:'Hello'},body:{en:{items:[{name:{en:'Light'}}]}},revision:2});
  assert.equal(input.title.bn,'old');
  assert.equal(hasLegacyTranslations(input),true);
  assert.equal(hasLegacyTranslations(englishContent(input)),false);
});
test('English checks cover public editorial content and permit private evidence',()=>{
  const bangla='\u09ac\u09be\u0982\u09b2\u09be';
  assert.equal(hasPublicEditorialTranslations({action:'verify',evidence:bangla}),false);
  assert.equal(hasPublicEditorialTranslations({action:'save',review:{quote:{en:bangla}}}),true);
  assert.equal(hasPublicEditorialTranslations({action:'save',navigation:[{label:{en:'Home',bn:bangla}}]}),true);
  assert.equal(hasPublicEditorialTranslations({action:'save',review:{quote:{en:'Good'}}}),false);
});
test('public image descriptions are English while private descriptions remain permitted',()=>{
  const bangla='\u09ac\u09be\u0982\u09b2\u09be';
  assert.equal(hasPublicImageTranslations('PUBLIC',{en:'Light',bn:''}),false);
  assert.equal(hasPublicImageTranslations('PUBLIC',{en:'Light',bn:'translation'}),true);
  assert.equal(hasPublicImageTranslations('PUBLIC',{en:bangla,bn:''}),true);
  assert.equal(hasPublicImageTranslations('PRIVATE',{en:bangla,bn:'translation'}),false);
});
test('Email sending defaults closed; provider uses stable idempotency and bounded errors',async()=>{assert(!emailSendingConfigured({}));assert(!emailSendingConfigured({AIA_EMAIL_SENDING_ENABLED:'true'}));let captured;const provider=new ResendProvider('unit-key','sender@example.invalid',async(url,request)=>{captured={url,request};return Response.json({id:'unit-provider-id'});});const email={id:'unit',revision:1,subject:'Safe subject',html:'<p>Escaped content</p>',from:'sender@example.invalid',replyTo:null,to:['recipient@example.invalid'],cc:[],bcc:[]};assert.equal((await provider.send(email,'stable-key')).providerId,'unit-provider-id');assert.equal(captured.request.headers['Idempotency-Key'],'stable-key');assert.equal(captured.url,'https://api.resend.com/emails');await assert.rejects(provider.send({...email,from:'other@example.invalid'},'key'),DeliveryError);const busy=new ResendProvider('key',email.from,async()=>new Response('',{status:429}));await assert.rejects(busy.send(email,'key'),e=>e.retryable&&e.code==='PROVIDER_HTTP_429');});
test('Webhook verification uses exact bytes, timestamp bounds, versioned signatures and replay IDs',()=>{const secret='whsec_'+Buffer.alloc(32,7).toString('base64'),raw=Buffer.from('{"type":"email.delivered","data":{"email_id":"unit-id"}}'),now=Date.now(),time=String(Math.floor(now/1000)),id='unit-event',sign=createHmac('sha256',Buffer.alloc(32,7)).update(id+'.'+time+'.').update(raw).digest('base64'),headers=new Headers({'svix-id':id,'svix-timestamp':time,'svix-signature':'v2,ignored v1,'+sign});assert.deepEqual(verifyEmailWebhook(raw,headers,secret,now),{eventId:id,providerId:'unit-id',type:'email.delivered'});assert.throws(()=>verifyEmailWebhook(Buffer.concat([raw,Buffer.from(' ')]),headers,secret,now));assert.throws(()=>verifyEmailWebhook(raw,headers,secret,now+301000));});
test('Credit notes reuse A4 branding, escape text and keep only approved navigation paths',()=>{const html=renderCreditNote({number:'CN-UNIT',date:'2026-11-13',company:{name:'AIA',address:'Dhaka',phone:'',email:'public@example.invalid',logo:'/branding/aia-logo-header-light.webp',documentFooter:''},customer:{client:'<script>unsafe</script>'},saleReference:'SALE-UNIT',returnReference:'RET-UNIT',credit:'26.85',reason:'<img src=x>',items:[{description:'Returned item',unit:'pcs',quantity:'1',credit:'26.85'}]});assert(html.includes('@page{size:A4'));assert(html.includes('Credit note'));assert(html.includes('&lt;script&gt;'));assert(!html.includes('<script>unsafe'));const nav=navigationKeys.map(key=>({key,visible:true,label:{en:'',bn:''}}));assert(navigationSchema.safeParse(nav).success);assert(!navigationSchema.safeParse(nav.map(n=>n.key==='home'?{...n,visible:false}:n)).success);assert(!navigationSchema.safeParse([...nav.slice(1),{key:'javascript:alert(1)',visible:true,label:{en:'',bn:''}}]).success);});
test('processEmailJob and reconcileDelivery handle retry, lease recovery, and webhook reconciliation',async()=>{
 const secret='whsec_'+Buffer.alloc(32,9).toString('base64');
 assert(!emailSendingConfigured({AIA_EMAIL_SENDING_ENABLED:'true',AIA_EMAIL_PROVIDER_VERIFIED:'true',AIA_EMAIL_PROVIDER:'resend',RESEND_API_KEY:'k',AIA_EMAIL_FROM:'a@example.invalid',RESEND_WEBHOOK_SECRET:'invalid'}));
 assert(emailSendingConfigured({AIA_EMAIL_SENDING_ENABLED:'true',AIA_EMAIL_PROVIDER_VERIFIED:'true',AIA_EMAIL_PROVIDER:'resend',RESEND_API_KEY:'k',AIA_EMAIL_FROM:'a@example.invalid',RESEND_WEBHOOK_SECRET:secret}));
 const state={
  job:{id:'job-1',kind:'EMAIL_DELIVERY',state:'PENDING',attempts:0,idempotencyKey:'email/msg-1/r1',nextAttemptAt:new Date(0),lockedUntil:null,payload:{emailId:'msg-1',revision:1},createdAt:new Date(0)},
  email:{id:'msg-1',revision:1,approvedRevision:1,approvedByAuditId:'aud-1',state:'QUEUED',subject:'Hello',html:'<p>Hi</p>',senderSnapshot:{from:'sender@example.invalid',replyTo:null},providerMessageId:null,recipients:[{kind:'TO',address:'user@example.invalid'}]},
  attempts:new Map(),
  events:[{id:'evt-1',eventId:'svix-1',provider:'resend',messageId:'prov-1',verifiedAt:new Date(100),processedAt:null,payload:{type:'email.delivered'}}],
  audits:[]
 };
 const tx={
  outboxJob:{
   findFirst:async()=>state.job,
   findUnique:async()=>state.job,
   update:async({data})=>{Object.assign(state.job,data);return state.job;}
  },
  emailMessage:{
   findUnique:async({where})=>where.id===state.email.id||where.providerMessageId===state.email.providerMessageId?state.email:null,
   update:async({data})=>{Object.assign(state.email,data);return state.email;}
  },
  deliveryAttempt:{
   create:async({data})=>{state.attempts.set(data.attempt,{...data});},
   update:async({where,data})=>{const row=state.attempts.get(where.emailId_attempt.attempt);Object.assign(row,data);},
   updateMany:async()=>{}
  },
  providerWebhookEvent:{
   findMany:async({where})=>state.events.filter(e=>e.messageId===where.messageId&&e.processedAt===null),
   update:async({where,data})=>{const row=state.events.find(e=>e.id===where.id);if(row)Object.assign(row,data);}
  },
  auditLog:{create:async({data})=>{state.audits.push(data);return data;}}
 };
 const db={$transaction:async(fn)=>fn(tx)};
 let failFirst=true;
 const provider={
  send:async()=>{
   if(failFirst){failFirst=false;throw new DeliveryError('PROVIDER_HTTP_503',true);}
   return {providerId:'prov-1'};
  }
 };
 const r1=await processEmailJob(db,provider,()=>new Date(1000));
 assert.deepEqual(r1,{processed:true,accepted:false});
 assert.equal(state.job.state,'PENDING');
 assert.equal(state.email.state,'QUEUED');
 const r2=await processEmailJob(db,provider,()=>new Date(70000));
 assert.deepEqual(r2,{processed:true,accepted:true});
 assert.equal(state.job.state,'SUCCEEDED');
 assert.equal(state.email.state,'DELIVERED');
 assert.ok(state.events[0].processedAt instanceof Date);
 assert.ok(state.audits.some(a=>a.action==='email.retry_scheduled'));
 assert.ok(state.audits.some(a=>a.action==='email.provider_event'));
 await reconcileDelivery(tx,'unknown-provider-id');
});


test("Info routes and structured CMS drafts use the same fixed page keys", () => {
  const infoPage = {
    menuLabel: "Info",
    intro: "Company overview",
    sections: [{ heading: "Our work", text: "Lighting", image: { src: "/api/media/certificate", alt: "Certificate scan" } }],
  };
  const draft = {
    revision: 0, kind: "PAGE", slug: "certificate",
    title: { en: "Certificates", bn: "" },
    body: { en: { infoPage }, bn: { infoPage: { ...infoPage, menuLabel: "Certificates" } } },
    seo: { en: { title: "", description: "" }, bn: { title: "", description: "" } },
  };
  for (const slug of infoPageKeys) {
    assert.equal(resolveInfoRoute(infoPath(slug).split("/")), slug);
    assert.ok(contentInput.safeParse({ ...draft, slug }).success);
  }
  const englishOnly = { ...draft, title: { en: draft.title.en }, body: { en: draft.body.en }, seo: { en: draft.seo.en } };
  const normalized = contentInput.parse(englishOnly);
  assert.equal(normalized.title.bn, "");
  assert.deepEqual(normalized.body.bn, { copy: {}, hiddenSections: [] });
  assert.equal(contentInput.parse(draft).body.bn.infoPage, undefined);
  assert.equal(resolveInfoRoute(["info", "other"]), undefined);
  assert.equal(resolveInfoRoute(["info", "privacy", "typo"]), undefined);
  assert.ok(!contentInput.safeParse({ ...draft, slug: "home" }).success);
  assert.ok(contentInput.safeParse({ ...draft, body: { ...draft.body, bn: {} } }).success);
  assert.ok(contentInput.safeParse({ ...draft, title: { ...draft.title, bn: " " } }).success);
  assert.ok(!contentInput.safeParse({ ...draft, body: { ...draft.body, en: { infoPage: { ...infoPage, html: "<b>raw HTML</b>" } } } }).success);
  assert.ok(!contentInput.safeParse({ ...draft, body: { ...draft.body, en: { infoPage: { ...infoPage, image: { src: "https://example.org/image", alt: "image" } } } } }).success);
  const oversized = { ...infoPage, sections: Array.from({ length: 14 }, () => ({ heading: "Description", text: "x".repeat(10000) })) };
  assert.ok(!contentInput.safeParse({ ...draft, body: { ...draft.body, en: { infoPage: oversized } } }).success);
  assert.ok(publishedContentBodySchema.safeParse({ copy: { aboutCopy: "Legacy policy" } }).success);
});
