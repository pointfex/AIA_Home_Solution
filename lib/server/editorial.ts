import 'server-only';
import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {hasAccess,type AccessProfile} from '@/lib/business/access';
import {reviewSchema,navigationSchema} from '@/lib/business/editorial';
import {prisma} from '@/lib/prisma';
import {saveContent,publishContent} from './cms';
import {audit,HttpError,serializable} from './security';
import {englishContent} from '@/lib/business/english-content';
import {hasPublicEditorialTranslations} from '@/lib/business/legacy-translations';

function need(actor:AccessProfile,scope:string){if(!hasAccess(actor,scope))throw new HttpError(403,'PERMISSION_DENIED');}

function buildReviewSlug(name:string){
 const base=name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,72)||'customer-review';
 return `${base}-${randomUUID().slice(0,8)}`;
}

function sameReviewContent(existingDraft:unknown,next:z.infer<typeof reviewSchema>){
 if(!existingDraft||typeof existingDraft!=='object')return false;
 const parsed=reviewSchema.safeParse((existingDraft as {body?:{en?:{review?:unknown}}}).body?.en?.review);
 if(!parsed.success)return false;
 return (
  parsed.data.name===next.name&&
  (parsed.data.context??undefined)===(next.context??undefined)&&
  parsed.data.rating===next.rating&&
  parsed.data.quote.en===next.quote.en&&
  (parsed.data.photo??undefined)===(next.photo??undefined)
 );
}

export async function editorialAction(actor:AccessProfile,resource:string,raw:unknown){
 const input=z.object({
  action:z.enum(['save','verify','publish','unpublish','delete']),
  id:z.string().optional(),
  revision:z.number().int().nonnegative(),
  slug:z.string().regex(/^[a-z0-9][a-z0-9-]{0,100}$/).optional(),
  review:reviewSchema.optional(),
  navigation:navigationSchema.optional(),
  consent:z.boolean().optional(),
  publish:z.boolean().optional(),
  genuine:z.literal(true).optional(),
  evidence:z.string().trim().min(5).max(1000).optional(),
 }).strict().parse(raw);
 if(hasPublicEditorialTranslations(raw as {action:string;review?:unknown;navigation?:unknown}))throw new HttpError(422,'ENGLISH_CONTENT_REQUIRED');
 if(!['reviews','navigation'].includes(resource))throw new HttpError(404,'UNKNOWN_EDITOR');
 const kind=resource==='reviews'?'REVIEW':'PAGE';
 const existing=input.id
  ?await prisma.contentEntry.findUnique({where:{id:input.id}})
  :resource==='navigation'
   ?await prisma.contentEntry.findUnique({where:{kind_slug:{kind:'PAGE',slug:'navigation'}}})
   :input.slug
    ?await prisma.contentEntry.findUnique({where:{kind_slug:{kind:'REVIEW',slug:input.slug}}})
    :null;
 if(input.id&&(!existing||existing.kind!==kind||(resource==='navigation'&&existing.slug!=='navigation')))throw new HttpError(404,'CONTENT_NOT_FOUND');
 if(existing?.status==='ARCHIVED')throw new HttpError(409,'REVIEW_ARCHIVED');

 if(input.action==='delete'){
  if(resource!=='reviews')throw new HttpError(404,'UNKNOWN_EDITOR');
  need(actor,'content.archive');
  if(!existing)throw new HttpError(404,'CONTENT_NOT_FOUND');
  return serializable(async tx=>{
   const row=await tx.contentEntry.findUnique({where:{id:existing.id}});
   if(!row||row.kind!=='REVIEW')throw new HttpError(404,'CONTENT_NOT_FOUND');
   if(row.status==='ARCHIVED')throw new HttpError(409,'REVIEW_ARCHIVED');
   if(row.revision!==input.revision)throw new HttpError(409,'STALE_REVISION');
   const saved=await tx.contentEntry.update({where:{id:row.id},data:{status:'ARCHIVED',verifiedAt:null,consentAt:null,revision:{increment:1}}});
   await audit(tx,actor.id,'review.delete','ContentEntry',row.id,{revision:saved.revision});
   return saved;
  });
 }

 if(input.action==='verify'){
  need(actor,'content.approve');
  if(resource!=='reviews'||!existing||input.consent!==true)throw new HttpError(422,'GENUINE_CONSENT_EVIDENCE_REQUIRED');
  const note=input.evidence||'Confirmed customer publication permission';
  return serializable(async tx=>{
   const row=await tx.contentEntry.findUnique({where:{id:existing.id}});
   if(!row||row.status==='ARCHIVED')throw new HttpError(409,'REVIEW_ARCHIVED');
   if(row.revision!==input.revision)throw new HttpError(409,'STALE_REVISION');
   const now=new Date();
   const saved=await tx.contentEntry.update({where:{id:row.id},data:{consentAt:now,verifiedAt:now,revision:{increment:1}}});
   await audit(tx,actor.id,'review.verify','ContentEntry',row.id,{revision:saved.revision,evidence:note,genuine:true,consent:true});
   return saved;
  });
 }

 if(input.action!=='save'){
  need(actor,'content.publish');
  if(!existing)throw new HttpError(404,'CONTENT_NOT_FOUND');
  return publishContent(actor.id,existing.id,input.revision,input.action==='publish');
 }

 need(actor,existing?'content.update':'content.create');

 if(resource==='navigation'){
  const navigation=navigationSchema.parse(input.navigation);
  return saveContent(actor.id,englishContent({...(existing?{id:existing.id}:{}),revision:input.revision,slug:'navigation',kind,title:{en:'Navigation'},body:{en:{copy:{},hiddenSections:[],navigation}},seo:{en:{title:'',description:''}}}));
 }

 const parsedReview=reviewSchema.parse(input.review);
 const wantsPublish=input.publish===true;
 const wantsVerify=input.consent===true;
 const unchangedVerified=Boolean(existing?.verifiedAt&&existing?.consentAt&&sameReviewContent(existing.draft,parsedReview));
 if(wantsPublish){
  need(actor,'content.publish');
  if(!wantsVerify)throw new HttpError(422,'GENUINE_REVIEW_VERIFICATION_REQUIRED');
 }
 if(wantsVerify&&!unchangedVerified){
  need(actor,'content.approve');
 }
 const resolvedSlug=existing?.slug||input.slug||buildReviewSlug(parsedReview.name);
 let saved=await saveContent(actor.id,englishContent({
  ...(existing?{id:existing.id}:{}),
  revision:input.revision,
  slug:resolvedSlug,
  kind,
  title:{en:parsedReview.name},
  body:{en:{copy:{},hiddenSections:[],review:parsedReview}},
  seo:{en:{title:'',description:''}},
 }));

 if(wantsVerify){
  const expectedRevision=saved.revision;
  const note=input.evidence||'Confirmed customer publication permission';
  saved=await serializable(async tx=>{
   const row=await tx.contentEntry.findUnique({where:{id:saved.id}});
   if(!row||row.revision!==expectedRevision)throw new HttpError(409,'STALE_REVISION');
   if(unchangedVerified&&existing?.verifiedAt&&existing?.consentAt){
    return tx.contentEntry.update({where:{id:row.id},data:{consentAt:existing.consentAt,verifiedAt:existing.verifiedAt}});
   }
   const now=new Date();
   const verified=await tx.contentEntry.update({where:{id:row.id},data:{consentAt:now,verifiedAt:now,revision:{increment:1}}});
   await audit(tx,actor.id,'review.verify','ContentEntry',row.id,{revision:verified.revision,evidence:note,genuine:true,consent:true});
   return verified;
  });
 }

 if(wantsPublish){
  saved=await publishContent(actor.id,saved.id,saved.revision,true);
 }
 return saved;
}
