import {publicMediaReferences} from './media-validation';
import "server-only";
import {assertPublicIdentitySafe} from "./identity-privacy";
import {Prisma} from "@prisma/client";
import {contentInput,companyInput,serviceInput,servicePublicSchema,publishedContentBodySchema} from "@/lib/business/validation";
import {preserveHomepageLayout} from "@/lib/business/homepage-segments";
import {dictionaries} from "@/lib/i18n";
import {hasLegacyTranslations} from "@/lib/business/legacy-translations";
import {serializable,HttpError,audit} from "./security";
import {hasAccess,type AccessProfile} from "@/lib/business/access";
import {z} from "zod";
export async function saveContent(actorId:string,raw:unknown) {
  if(hasLegacyTranslations(raw))throw new HttpError(422,"ENGLISH_CONTENT_REQUIRED");
  const input=contentInput.parse(raw);
  if(hasLegacyTranslations(input))throw new HttpError(422,"ENGLISH_CONTENT_REQUIRED");
  for(const locale of ["en"] as const)for(const key of Object.keys(input.body[locale].copy))if(!Object.hasOwn(dictionaries[locale],key) || Array.isArray(input.body[locale].copy[key])!==Array.isArray(dictionaries[locale][key as keyof typeof dictionaries.en]))throw new HttpError(422,"UNKNOWN_CONTENT_FIELD");
  return serializable(async tx=>{
    await assertPublicIdentitySafe(tx,input);
    const old=input.id?await tx.contentEntry.findUnique({where:{id:input.id}}):null;
    if(input.id&&!old)throw new HttpError(404,"CONTENT_NOT_FOUND");
    if(!input.id&&await tx.contentEntry.findUnique({where:{kind_slug:{kind:input.kind,slug:input.slug}},select:{id:true}}))throw new HttpError(409,"CONTENT_SLUG_EXISTS");
    if(old&&old.revision!==input.revision)throw new HttpError(409,"STALE_REVISION");
    if(old?.status==="ARCHIVED")throw new HttpError(409,"CONTENT_ARCHIVED");
    if(old&&hasLegacyTranslations(old.draft))throw new HttpError(409,"LEGACY_TRANSLATIONS_REQUIRE_MIGRATION");
    if(old&&(old.slug!==input.slug||old.kind!==input.kind))throw new HttpError(422,"CONTENT_IDENTITY_IMMUTABLE");
    if(input.kind==="PAGE"&&input.slug==="home"){
      const previous = old?.draft != null ? contentInput.parse(old.draft).body.en :
        old ? publishedContentBodySchema.optional().parse((await tx.contentTranslation.findUnique({where:{entryId_locale:{entryId:old.id,locale:"en"}},select:{body:true}}))?.body) : undefined;
      input.body.en = preserveHomepageLayout(input.body.en, previous);
    }
    const row=old?await tx.contentEntry.update({where:{id:old.id},data:{draft:input as Prisma.InputJsonValue,revision:{increment:1},...(input.kind==="REVIEW"?{verifiedAt:null,consentAt:null,status:"DRAFT" as const}:{})}}):await tx.contentEntry.create({data:{kind:input.kind,slug:input.slug,draft:input as Prisma.InputJsonValue,revision:1}});
    await audit(tx,actorId,"content.draft.save","ContentEntry",row.id,{revision:row.revision});return row;
  });
}
export async function publishContent(actorId:string,id:string,revision:number,publish:boolean) {
  return serializable(async tx=>{
    const old=await tx.contentEntry.findUnique({where:{id}});if(!old||old.revision!==revision)throw new HttpError(409,"STALE_REVISION");
    if(old.status==="ARCHIVED")throw new HttpError(409,"CONTENT_ARCHIVED");
    if(hasLegacyTranslations(old.draft))throw new HttpError(409,"LEGACY_TRANSLATIONS_REQUIRE_MIGRATION");
    const isHomepage = old.kind==="PAGE"&&old.slug==="home";
    if(isHomepage&&!publish)throw new HttpError(409,"HOMEPAGE_SEGMENTS_MANAGED");
    const previous=publish?await tx.contentTranslation.findUnique({where:{entryId_locale:{entryId:id,locale:"en"}}}):null;
    if(previous&&hasLegacyTranslations([previous.title,previous.body,previous.seo]))throw new HttpError(409,"LEGACY_TRANSLATIONS_REQUIRE_MIGRATION");
    const draft=contentInput.parse(old.draft);
    if(isHomepage)draft.body.en=preserveHomepageLayout(draft.body.en,old.status==="PUBLISHED"&&previous?publishedContentBodySchema.parse(previous.body):undefined);
    if(publish){await assertPublicIdentitySafe(tx,draft);await publicMediaReferences(tx,draft);}
    if(draft.kind==="PROJECT"&&(!draft.body.en.project||draft.body.en.project.slug!==draft.slug))throw new HttpError(422,"PROJECT_DETAILS_REQUIRED");
    if(draft.kind==='CAREER'&&(!draft.body.en.job||draft.body.en.job.slug!==draft.slug))throw new HttpError(422,'JOB_DETAILS_REQUIRED');
    if(draft.kind==="REVIEW"&&(!old.consentAt||!old.verifiedAt||!draft.body.en.review))throw new HttpError(422,"GENUINE_REVIEW_VERIFICATION_REQUIRED");
    await tx.contentRevision.create({data:{entryId:id,revision:old.revision,snapshot:draft as Prisma.InputJsonValue,actorId}});
    if(publish)for(const locale of ["en"] as const)await tx.contentTranslation.upsert({where:{entryId_locale:{entryId:id,locale}},create:{entryId:id,locale,title:draft.title[locale],body:draft.body[locale] as Prisma.InputJsonValue,seo:draft.seo[locale]},update:{title:draft.title[locale],body:draft.body[locale] as Prisma.InputJsonValue,seo:draft.seo[locale]}});
    const row=await tx.contentEntry.update({where:{id},data:{status:publish?"PUBLISHED":"DRAFT",revision:{increment:1}}});
    await audit(tx,actorId,publish?"content.publish":"content.unpublish","ContentEntry",id,{revision:row.revision});return row;
  });
}
export async function archiveContent(actorId:string,id:string,revision:number) {
  return serializable(async tx=>{
    const old=await tx.contentEntry.findUnique({where:{id}});if(!old||old.revision!==revision)throw new HttpError(409,"STALE_REVISION");
    if(old.status==="ARCHIVED")throw new HttpError(409,"CONTENT_ARCHIVED");
    if(old.kind==="PAGE"&&old.slug==="home")throw new HttpError(409,"HOMEPAGE_SEGMENTS_MANAGED");
    const row=await tx.contentEntry.update({where:{id},data:{status:"ARCHIVED",revision:{increment:1}}});
    await audit(tx,actorId,old.kind==="PROJECT"?"project.archive":"content.archive","ContentEntry",id,{revision:row.revision});return row;
  });
}
const contentOrderInput=z.object({
  kind:z.enum(["project","client","partner","review","certificate"]),
  ids:z.array(z.string().min(1).max(200)).min(1).max(500),
}).strict().refine(value=>new Set(value.ids).size===value.ids.length,{message:"Order contains duplicate records."});
export async function reorderContent(actor:AccessProfile,raw:unknown) {
  const input=contentOrderInput.parse(raw);
  const scope=input.kind==="project"?"projects.update":"content.update";
  if(!hasAccess(actor,scope))throw new HttpError(403,"PERMISSION_DENIED");
  return serializable(async tx=>{
    const rows=await tx.contentEntry.findMany({where:{status:{not:"ARCHIVED"},kind:input.kind==="project"?"PROJECT":input.kind==="review"?"REVIEW":"PAGE"},select:{id:true,slug:true,draft:true}});
    const members=rows.filter(row=>{
      if(input.kind==="project"||input.kind==="review")return true;
      if(input.kind==="certificate")return row.slug.startsWith("certificate-");
      if(!row.draft||typeof row.draft!=="object"||Array.isArray(row.draft))return false;
      const body=(row.draft as {body?:{en?:{organizationProfile?:{type?:unknown}}}}).body;
      return body?.en?.organizationProfile?.type===input.kind;
    });
    const memberIds=new Set(members.map(row=>row.id));
    if(memberIds.size!==input.ids.length||input.ids.some(id=>!memberIds.has(id)))throw new HttpError(409,"CONTENT_ORDER_STALE");
    for(const [sortOrder,id] of input.ids.entries())await tx.contentEntry.update({where:{id},data:{sortOrder}});
    await audit(tx,actor.id,"content.reorder","ContentEntry",input.kind,{count:input.ids.length});
    return input.ids.map((id,sortOrder)=>({id,sortOrder}));
  });
}
export async function saveCompany(tx:Prisma.TransactionClient,actorId:string,raw:unknown,publish:boolean) {
  if(hasLegacyTranslations(raw))throw new HttpError(422,"ENGLISH_CONTENT_REQUIRED");
  const input=companyInput.parse(raw);
  if(hasLegacyTranslations(input))throw new HttpError(422,"ENGLISH_CONTENT_REQUIRED");
  const old=await tx.companySettings.findUnique({where:{id:"company"}});
  if(old&&old.revision!==input.revision)throw new HttpError(409,"STALE_REVISION");
  if(old&&hasLegacyTranslations([old.draft,...(publish?[old.contact,old.name,old.socialLinks,old.logoVariants]:[])]))throw new HttpError(409,"LEGACY_TRANSLATIONS_REQUIRE_MIGRATION");
  await assertPublicIdentitySafe(tx,input);if(publish)await publicMediaReferences(tx,input);
  const variants=old?.logoVariants;
  const logoVariants={
    ...(variants&&typeof variants==="object"&&!Array.isArray(variants)?variants:{}),
    document:input.logo,
    ...(input.heroYoutubeUrl!==undefined?{heroYoutubeUrl:input.heroYoutubeUrl}:{}),
  };
  const fields={name:input.name,contact:{address:input.address,phone:input.phone,email:input.email,whatsapp:input.whatsapp},logoVariants,socialLinks:input.socialLinks};
  if(!old&&!publish)throw new HttpError(422,"FIRST_COMPANY_REVISION_REQUIRES_PUBLISH");
  const row=old?await tx.companySettings.update({where:{id:"company"},data:{draft:input as Prisma.InputJsonValue,revision:{increment:1},...(publish?fields:{})}}):await tx.companySettings.create({data:{id:"company",...fields,draft:input as Prisma.InputJsonValue,branches:[],businessHours:{},quotationTerms:{},documentFooter:{},emailFooter:{},numberingPreferences:{}}});
  await audit(tx,actorId,publish?"company.publish":"company.draft.save","CompanySettings","company",{revision:row.revision});return row;
}
export async function saveService(actorId:string,raw:unknown) {
  if(hasLegacyTranslations(raw))throw new HttpError(422,"ENGLISH_CONTENT_REQUIRED");
  const input=serviceInput.parse(raw);
  if(hasLegacyTranslations(input.editorial))throw new HttpError(422,"ENGLISH_CONTENT_REQUIRED");
  return serializable(async tx=>{
    await assertPublicIdentitySafe(tx,input.editorial);
    const old=input.id?await tx.service.findUnique({where:{id:input.id}}):null;
    if(input.id&&(!old||old.revision!==input.revision))throw new HttpError(409,"STALE_REVISION");
    if(old&&hasLegacyTranslations([old.draft,old.publicData]))throw new HttpError(409,"LEGACY_TRANSLATIONS_REQUIRE_MIGRATION");
    if(old?.status==='ARCHIVED')throw new HttpError(409,'SERVICE_ARCHIVED');
    const category=await tx.category.findUnique({where:{id:input.categoryId}});
    if(!category||category.status==='ARCHIVED')throw new HttpError(422,'CATEGORY_REQUIRED');
    const row=old?await tx.service.update({where:{id:old.id},data:{draft:input.editorial as Prisma.InputJsonValue,revision:{increment:1},categoryId:input.categoryId}}):await tx.service.create({data:{slug:input.editorial.slug,categoryId:input.categoryId,draft:input.editorial as Prisma.InputJsonValue,revision:1,bookingConfiguration:{},translations:{create:[{locale:"en",name:input.editorial.name.en,description:input.editorial.description.en,scope:input.editorial.scope}]}}});
    await tx.productService.deleteMany({where:{serviceId:row.id}}); // replace relation set, never delete products
    if(input.relatedProductIds.length)await tx.productService.createMany({data:input.relatedProductIds.map(productId=>({serviceId:row.id,productId})),skipDuplicates:true});
    await audit(tx,actorId,"service.draft.save","Service",row.id,{revision:row.revision});return row;
  });
}
export async function publishService(actorId:string,id:string,revision:number,publish:boolean) {
  return serializable(async tx=>{
    const old=await tx.service.findUnique({where:{id},include:{category:true}});if(!old||old.revision!==revision)throw new HttpError(409,"STALE_REVISION");
    if(hasLegacyTranslations([old.draft,old.publicData,...(publish?[old.slug]:[])]))throw new HttpError(409,"LEGACY_TRANSLATIONS_REQUIRE_MIGRATION");
    if(publish){const previous=await tx.serviceTranslation.findUnique({where:{serviceId_locale:{serviceId:id,locale:"en"}}});if(previous&&hasLegacyTranslations([previous.name,previous.description,previous.scope]))throw new HttpError(409,"LEGACY_TRANSLATIONS_REQUIRE_MIGRATION");}
    if(old.status==='ARCHIVED')throw new HttpError(409,'SERVICE_ARCHIVED');
    const draft=servicePublicSchema.parse(old.draft);
    if(publish){await assertPublicIdentitySafe(tx,draft);await publicMediaReferences(tx,draft);}
    if(publish&&old.category.status!=="PUBLISHED")throw new HttpError(422,"PUBLISH_CATEGORY_FIRST");
    if(publish)for(const locale of ['en'] as const)await tx.serviceTranslation.upsert({where:{serviceId_locale:{serviceId:id,locale}},create:{serviceId:id,locale,name:draft.name[locale],description:draft.description[locale],scope:draft.scope},update:{name:draft.name[locale],description:draft.description[locale],scope:draft.scope}});
    const row=await tx.service.update({where:{id},data:{revision:{increment:1},status:publish?"PUBLISHED":"DRAFT",...(publish?{slug:draft.slug,publicData:{...draft,status:"published"}}:{})}});
    await audit(tx,actorId,publish?"service.publish":"service.unpublish","Service",id,{revision:row.revision});return row;
  });
}
export async function archiveService(actorId:string,id:string,revision:number){return serializable(async tx=>{const old=await tx.service.findUnique({where:{id}});if(!old||old.revision!==revision)throw new HttpError(409,'STALE_REVISION');const row=await tx.service.update({where:{id},data:{status:'ARCHIVED',revision:{increment:1}}});await audit(tx,actorId,'service.archive','Service',id,{revision:row.revision});return row;});}
