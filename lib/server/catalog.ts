import {publicMediaReferences} from './media-validation';
import "server-only";
import {assertPublicIdentitySafe} from "./identity-privacy";
import {Prisma} from "@prisma/client";
import {prisma} from "@/lib/prisma";
import {hasAccess,type AccessProfile} from "@/lib/business/access";
import {companySettings} from "@/lib/business/company-settings";
import {categoryHierarchyError,readShowPublicPrice,syncAvailabilityWithStock,type AvailabilityStatus} from "@/lib/business/policy";
import {productInput,categoryInput,productPublicSchema,priceVisibilitySettingsInput} from "@/lib/business/validation";
import {HttpError,serializable,audit} from "./security";
import {hasLegacyTranslations} from "@/lib/business/legacy-translations";
import {z} from "zod";

const catalogOrderInput=z.object({id:z.string().min(1).max(200),revision:z.number().int().nonnegative(),direction:z.enum(["up","down"])}).strict();
export async function reorderCatalog(actor:AccessProfile,resource:"categories"|"services",raw:unknown) {
  if(!hasAccess(actor,`${resource}.update`))throw new HttpError(403,"PERMISSION_DENIED");
  const input=catalogOrderInput.parse(raw);
  return serializable(async tx=>{
    const category=resource==="categories";
    const current=category
      ?await tx.category.findUnique({where:{id:input.id},select:{id:true,revision:true,status:true,parentId:true}})
      :await tx.service.findUnique({where:{id:input.id},select:{id:true,revision:true,status:true}});
    if(!current||current.status==="ARCHIVED"||current.revision!==input.revision)throw new HttpError(409,"STALE_REVISION");
    const rows=category
      ?await tx.category.findMany({where:{status:{not:"ARCHIVED"},NOT:{slug:{startsWith:"local-qa-"}},parentId:"parentId" in current?current.parentId as string|null:null},select:{id:true,sortOrder:true,revision:true,slug:true}})
      :await tx.service.findMany({where:{status:{not:"ARCHIVED"}},select:{id:true,sortOrder:true,revision:true}});
    rows.sort((a,b)=>a.sortOrder-b.sortOrder||(category&&"slug" in a&&"slug" in b?String(a.slug).localeCompare(String(b.slug)):a.id.localeCompare(b.id)));
    const index=rows.findIndex(row=>row.id===input.id),target=index+(input.direction==="up"?-1:1);
    if(index<0||target<0||target>=rows.length)throw new HttpError(422,"ORDER_BOUNDARY");
    [rows[index],rows[target]]=[rows[target],rows[index]];
    const result=[];
    for(const [sortOrder,row] of rows.entries()){
      const revision=row.revision+(row.sortOrder===sortOrder?0:1);
      if(row.sortOrder!==sortOrder){
        const change={where:{id:row.id},data:{sortOrder,revision:{increment:1}}};
        if(category)await tx.category.update(change);else await tx.service.update(change);
      }
      result.push({id:row.id,sortOrder,revision});
    }
    await audit(tx,actor.id,`${category?"category":"service"}.reorder`,category?"Category":"Service",input.id,{direction:input.direction});
    return result;
  });
}
async function hasActiveDocumentReservation(tx:Prisma.TransactionClient,productId:string){
  const movements=await tx.stockMovement.findMany({where:{productId,idempotencyKey:{startsWith:"doc:"}},select:{idempotencyKey:true,quantityDelta:true}});
  const netByDoc=new Map<string,Prisma.Decimal>();
  for(const m of movements){
    const docId=m.idempotencyKey.split(":")[1];
    if(!docId)continue;
    netByDoc.set(docId,(netByDoc.get(docId)||new Prisma.Decimal(0)).sub(m.quantityDelta));
  }
  const activeIds=[...netByDoc.entries()].filter(([,qty])=>qty.gt(0)).map(([id])=>id);
  if(!activeIds.length)return false;
  const openDoc=await tx.businessDocument.findFirst({where:{id:{in:activeIds},archivedAt:null,versions:{none:{commercial:{isNot:null}}}},select:{id:true}});
  return Boolean(openDoc);
}
export async function listProducts(user:AccessProfile,page:number,query:string,filters:{status?:string;categoryId?:string;limit?:number}={}) {
  const pageSize=Math.max(1,Math.min(200,Math.floor(filters.limit||20)));
  const where:Prisma.ProductWhereInput={...(filters.status==='ARCHIVED'?{status:'ARCHIVED'}:{archivedAt:null,...(['DRAFT','PUBLISHED'].includes(filters.status||'')?{status:filters.status as 'DRAFT'|'PUBLISHED'}:{})}),...(filters.categoryId?{OR:[{categoryId:filters.categoryId},{category:{parentId:filters.categoryId}}]}:{}),...(query?{OR:[{sku:{contains:query,mode:"insensitive"}},{translations:{some:{name:{contains:query,mode:"insensitive"}}}}]}:{})};
  const canPrice=hasAccess(user,"pricing.view");
  const [rows,total,settings]=await Promise.all([prisma.product.findMany({where,take:pageSize,skip:(page-1)*pageSize,orderBy:[{sortOrder:"asc"},{id:"asc"}],include:{translations:true,category:{include:{translations:true,parent:{select:{id:true,status:true}}}},...(hasAccess(user,'inventory.view')?{inventory:true}:{}),...(canPrice?{privatePrice:true}:{})}}),prisma.product.count({where}),prisma.companySettings.findUnique({where:{id:"company"},select:{numberingPreferences:true}})]);
  return {rows,total,page,pageSize,showPublicPrice:readShowPublicPrice(settings?.numberingPreferences)};
}
export async function saveProduct(user:AccessProfile,raw:unknown) {
  if(hasLegacyTranslations(raw))throw new HttpError(422,"ENGLISH_CONTENT_REQUIRED");
  const input=productInput.parse(raw);
  if(hasLegacyTranslations([input.editorial,input.sku,input.unit]))throw new HttpError(422,"ENGLISH_CONTENT_REQUIRED");
  if(input.unitPrice!==undefined&&!hasAccess(user,input.id?"pricing.update":"pricing.create"))throw new HttpError(403,"PRIVATE_PRICE_PERMISSION_REQUIRED");
  return serializable(async tx=>{
    await assertPublicIdentitySafe(tx,input.editorial);
    const category=await tx.category.findUnique({where:{id:input.categoryId}});if(!category||category.status==="ARCHIVED")throw new HttpError(422,"CATEGORY_REQUIRED");
    const old=input.id?await tx.product.findUnique({where:{id:input.id},include:{inventory:{select:{quantity:true}},privatePrice:{select:{unitPrice:true}}}}):null;
    if(input.id&&(!old||old.revision!==input.revision))throw new HttpError(409,"STALE_REVISION");
    if(old&&hasLegacyTranslations([old.draft,old.publicData,old.sku,old.unit]))throw new HttpError(409,"LEGACY_TRANSLATIONS_REQUIRE_MIGRATION");
    if(old?.archivedAt)throw new HttpError(409,'PRODUCT_ARCHIVED');
    if(old&&(old.sku!==input.sku||old.unit!==input.unit)&&await hasActiveDocumentReservation(tx,old.id))throw new HttpError(409,'PRODUCT_RESERVED_IN_DOCUMENT');
    const previousShown=(old?.draft as Prisma.JsonObject|null)?.priceVisibility==='show';
    const nextVisibility=input.editorial.priceVisibility==='show'?'show':'hide';
    if((nextVisibility==='show')!==previousShown&&!hasAccess(user,'pricing.update'))throw new HttpError(403,'PRIVATE_PRICE_PERMISSION_REQUIRED');
    if(nextVisibility==='show'&&input.unitPrice===undefined&&!old?.privatePrice)throw new HttpError(422,'PRODUCT_PRICE_REQUIRED');
    const currentQty=old?.inventory?.quantity??0;
    const syncedAvailability=syncAvailabilityWithStock(input.editorial.availabilityStatus,currentQty.toString());
    const data={slug:old?.slug||input.editorial.slug,sku:input.sku,categoryId:input.categoryId,unit:input.unit,draft:{...input.editorial,availabilityStatus:syncedAvailability,priceVisibility:nextVisibility,category:category.slug} as Prisma.InputJsonValue,sortOrder:input.sortOrder,revision:(old?.revision||0)+1,contentKind:input.editorial.contentKind};
    const product=old?await tx.product.update({where:{id:old.id},data}):await tx.product.create({data:{...data,status:"DRAFT",translations:{create:[{locale:"en",name:input.editorial.name.en,description:input.editorial.description.en,specifications:input.editorial.specifications as Prisma.InputJsonValue}]},inventory:{create:{quantity:0,reorderPoint:0}}}});
    if(input.unitPrice!==undefined)await tx.privateProductPrice.upsert({where:{productId:product.id},create:{productId:product.id,unitPrice:input.unitPrice},update:{unitPrice:input.unitPrice}});
    await audit(tx,user.id,old?"product.update":"product.create","Product",product.id,{revision:product.revision});return {id:product.id,revision:product.revision};
  });
}
export async function productState(user:AccessProfile,id:string,revision:number,state:"PUBLISHED"|"DRAFT"|"ARCHIVED") {
  return serializable(async tx=>{
    const old=await tx.product.findUnique({where:{id},include:{category:true,inventory:{select:{quantity:true}},privatePrice:{select:{unitPrice:true}}}});if(!old||old.revision!==revision)throw new HttpError(409,"STALE_REVISION");
    if(hasLegacyTranslations([old.draft,old.publicData,...(state==="PUBLISHED"?[old.slug]:[])]))throw new HttpError(409,"LEGACY_TRANSLATIONS_REQUIRE_MIGRATION");
    if(state==="PUBLISHED"){const previous=await tx.productTranslation.findUnique({where:{productId_locale:{productId:id,locale:"en"}}});if(previous&&hasLegacyTranslations([previous.name,previous.description,previous.specifications]))throw new HttpError(409,"LEGACY_TRANSLATIONS_REQUIRE_MIGRATION");}
    if(old.archivedAt)throw new HttpError(409,'PRODUCT_ARCHIVED');
    if(state==="ARCHIVED"&&await hasActiveDocumentReservation(tx,id))throw new HttpError(409,'PRODUCT_RESERVED_IN_DOCUMENT');
    const editorial=state==="PUBLISHED"?productPublicSchema.parse(old.draft):null;
    if(editorial?.priceVisibility==='show'&&!old.privatePrice)throw new HttpError(422,'PRODUCT_PRICE_REQUIRED');
    if(state==="PUBLISHED"&&old.category.status!=="PUBLISHED")throw new HttpError(422,"PUBLISH_CATEGORY_FIRST");
    if(state==="PUBLISHED"&&old.category.parentId){
      const parent=await tx.category.findUnique({where:{id:old.category.parentId},select:{status:true}});
      if(parent?.status!=="PUBLISHED")throw new HttpError(422,"PUBLISH_PARENT_CATEGORY_FIRST");
    }
    if(editorial){await assertPublicIdentitySafe(tx,editorial);await publicMediaReferences(tx,editorial);}
    if(editorial)for(const locale of ["en"] as const)await tx.productTranslation.upsert({where:{productId_locale:{productId:id,locale}},create:{productId:id,locale,name:editorial.name[locale],description:editorial.description[locale],specifications:editorial.specifications},update:{name:editorial.name[locale],description:editorial.description[locale],specifications:editorial.specifications}});
    const syncedAvailability=editorial?syncAvailabilityWithStock(editorial.availabilityStatus,(old.inventory?.quantity??0).toString()):undefined;
    const product=await tx.product.update({where:{id},data:{status:state,archivedAt:state==="ARCHIVED"?new Date():null,revision:{increment:1},...(editorial?{slug:editorial.slug,draft:{...editorial,availabilityStatus:syncedAvailability},publicData:{...editorial,availabilityStatus:syncedAvailability,category:old.category.slug,status:"published"}}:{})}});
    await audit(tx,user.id,`product.${state.toLowerCase()}`,"Product",id,{revision:product.revision});return product;
  });
}
export async function saveCategory(user:AccessProfile,raw:unknown) {
  if(hasLegacyTranslations(raw))throw new HttpError(422,"ENGLISH_CONTENT_REQUIRED");
  const input=categoryInput.parse(raw);if(input.publish&&!hasAccess(user,"categories.publish"))throw new HttpError(403,"PUBLISH_PERMISSION_REQUIRED");
  if(hasLegacyTranslations(input))throw new HttpError(422,"ENGLISH_CONTENT_REQUIRED");
  return serializable(async tx=>{
    const old=input.id?await tx.category.findUnique({where:{id:input.id}}):null;
    if(input.id&&(!old||old.revision!==input.revision))throw new HttpError(409,"STALE_REVISION");
    if(old?.status==='ARCHIVED')throw new HttpError(409,'CATEGORY_ARCHIVED');
    let oldSeo:Record<string,unknown>={};
    if(old){if(hasLegacyTranslations(old.slug))throw new HttpError(409,"LEGACY_TRANSLATIONS_REQUIRE_MIGRATION");const previous=await tx.categoryTranslation.findUnique({where:{categoryId_locale:{categoryId:old.id,locale:"en"}}});if(previous&&hasLegacyTranslations([previous.name,previous.description]))throw new HttpError(409,"LEGACY_TRANSLATIONS_REQUIRE_MIGRATION");const seo=previous?.seo;oldSeo=seo&&typeof seo==="object"&&!Array.isArray(seo)?seo as Record<string,unknown>:{};}
    if(old?.status==="PUBLISHED"&&!hasAccess(user,"categories.publish"))throw new HttpError(403,"PUBLISH_PERMISSION_REQUIRED");
    if(input.publish&&input.image)await publicMediaReferences(tx,{image:input.image});
    const duplicateSlug=await tx.category.findFirst({where:{slug:input.slug,...(old?{id:{not:old.id}}:{})},select:{id:true}});
    if(duplicateSlug)throw new HttpError(409,"SLUG_EXISTS");
    await assertPublicIdentitySafe(tx,input);
    let ancestor=input.parentId;const visited=new Set([input.id]);
    if(input.parentId){const parent=await tx.category.findUnique({where:{id:input.parentId},select:{parentId:true,status:true}});const activeChildren=old?await tx.category.count({where:{parentId:old.id,status:{not:"ARCHIVED"}}}):0;const hierarchyErr=categoryHierarchyError({hasParentId:true,parentFound:Boolean(parent&&parent.status!=="ARCHIVED"),parentHasParent:Boolean(parent?.parentId),parentPublished:parent?.status==="PUBLISHED",publishing:input.publish,hasActiveChildren:activeChildren>0});if(hierarchyErr)throw new HttpError(422,hierarchyErr);}
    while(ancestor){if(visited.has(ancestor))throw new HttpError(422,"CATEGORY_CYCLE");visited.add(ancestor);const p=await tx.category.findUnique({where:{id:ancestor},select:{parentId:true}});if(!p)throw new HttpError(422,"PARENT_NOT_FOUND");ancestor=p.parentId;}
    const data={slug:input.slug,parentId:input.parentId,status:input.publish?"PUBLISHED" as const:"DRAFT" as const,sortOrder:input.sortOrder,revision:(old?.revision||0)+1};
    const row=old?await tx.category.update({where:{id:old.id},data}):await tx.category.create({data});
    const seo={image:input.image!==undefined?input.image:typeof oldSeo.image==="string"?oldSeo.image:null,visualIcon:input.visualIcon!==undefined?input.visualIcon:typeof oldSeo.visualIcon==="string"?oldSeo.visualIcon:null} as Prisma.InputJsonValue;
    for(const locale of ["en"] as const)await tx.categoryTranslation.upsert({where:{categoryId_locale:{categoryId:row.id,locale}},create:{categoryId:row.id,locale,name:input.name[locale],description:input.description[locale],seo},update:{name:input.name[locale],description:input.description[locale],seo}});
    await audit(tx,user.id,"category.save","Category",row.id,{revision:row.revision});return row;
  });
}
export async function archiveCategory(actor:AccessProfile,id:string,revision:number){
 return serializable(async tx=>{
  const old=await tx.category.findUnique({where:{id}});if(!old||old.revision!==revision)throw new HttpError(409,'STALE_REVISION');
  const [children,products,services]=await Promise.all([tx.category.count({where:{parentId:id,status:{not:'ARCHIVED'}}}),tx.product.count({where:{categoryId:id,archivedAt:null}}),tx.service.count({where:{categoryId:id,status:{not:'ARCHIVED'}}})]);
  if(children||products||services)throw new HttpError(422,'ARCHIVE_OR_MOVE_CATEGORY_CONTENT_FIRST');
  const row=await tx.category.update({where:{id},data:{status:'ARCHIVED',revision:{increment:1}}});await audit(tx,actor.id,'category.archive','Category',id,{revision:row.revision});return row;
 });
}
export async function syncProductAvailability(tx:Prisma.TransactionClient,productId:string,nextQuantity:Prisma.Decimal|number) {
  const product=await tx.product.findUnique({where:{id:productId},select:{id:true,draft:true,publicData:true}});
  if(!product)return;
  const draftObj=(product.draft&&typeof product.draft==="object"&&!Array.isArray(product.draft)?product.draft:{}) as Prisma.JsonObject;
  const currentDraft=(draftObj.availabilityStatus as AvailabilityStatus|undefined)||"in-stock";
  const nextDraft=syncAvailabilityWithStock(currentDraft,nextQuantity.toString());
  const pubObj=product.publicData&&typeof product.publicData==="object"&&!Array.isArray(product.publicData)?product.publicData as Prisma.JsonObject:null;
  const currentPub=(pubObj?.availabilityStatus as AvailabilityStatus|undefined)||currentDraft;
  const nextPub=pubObj?syncAvailabilityWithStock(currentPub,nextQuantity.toString()):null;
  if(nextDraft===currentDraft&&(!pubObj||nextPub===currentPub))return;
  await tx.product.update({where:{id:productId},data:{draft:{...draftObj,availabilityStatus:nextDraft},...(pubObj?{publicData:{...pubObj,availabilityStatus:nextPub!}}:{})}});
}
export async function adjustStock(user:AccessProfile,raw:unknown) {
  const {z}=await import("zod");const input=z.object({productId:z.string(),delta:z.union([z.number().int().min(-1000000).max(1000000),z.string().regex(/^-?(?:0|[1-9]\d{0,5})(?:\.\d{1,4})?$/)]).refine(v=>Number(v)!==0),reason:z.string().trim().min(5).max(500),idempotencyKey:z.uuid()}).strict().parse(raw);
  return serializable(async tx=>{
    const existing=await tx.stockMovement.findUnique({where:{idempotencyKey:input.idempotencyKey}});if(existing){if(existing.productId!==input.productId||!existing.quantityDelta.equals(input.delta)||existing.reason!==input.reason)throw new HttpError(409,"IDEMPOTENCY_CONFLICT");return existing;}
    const inventory=await tx.inventory.findUnique({where:{productId:input.productId},include:{product:{select:{archivedAt:true}}}});if(!inventory||inventory.product.archivedAt||inventory.quantity.add(input.delta).isNegative())throw new HttpError(422,"INSUFFICIENT_STOCK");
    const movement=await tx.stockMovement.create({data:{productId:input.productId,quantityDelta:input.delta,reason:input.reason,idempotencyKey:input.idempotencyKey}});
    const updated=await tx.inventory.update({where:{productId:input.productId},data:{quantity:{increment:input.delta}}});
    await syncProductAvailability(tx,input.productId,updated.quantity);
    await audit(tx,user.id,"stock.adjust","StockMovement",movement.id,{productId:input.productId,delta:input.delta,reason:input.reason});return movement;
  });
}
export async function savePublicPriceVisibility(user:AccessProfile,raw:unknown) {
  if(!hasAccess(user,"products.publish")||!hasAccess(user,"pricing.update"))throw new HttpError(403,"PERMISSION_DENIED");
  const input=priceVisibilitySettingsInput.parse(raw);
  return serializable(async tx=>{
    const old=await tx.companySettings.findUnique({where:{id:"company"},select:{id:true,numberingPreferences:true}});
    const prevPrefs=(old?.numberingPreferences&&typeof old.numberingPreferences==="object"?old.numberingPreferences:{}) as Record<string,unknown>;
    const current=readShowPublicPrice(old?.numberingPreferences);
    if(input.expected!==current)throw new HttpError(409,"STALE_REVISION");
    const nextPrefs={...prevPrefs,showPublicPrice:input.showPublicPrice} as Prisma.InputJsonValue;
    if(old){await tx.companySettings.update({where:{id:"company"},data:{numberingPreferences:nextPrefs}});}
    else{await tx.companySettings.create({data:{id:"company",name:companySettings.name,contact:companySettings.contact,branches:[],logoVariants:{document:companySettings.logos.header.light.src},socialLinks:companySettings.socialLinks,businessHours:{},quotationTerms:{},documentFooter:{},emailFooter:{},numberingPreferences:nextPrefs}});}
    await audit(tx,user.id,"product.price_visibility.update","CompanySettings","company",{previous:current,showPublicPrice:input.showPublicPrice});
    return {showPublicPrice:input.showPublicPrice};
  });
}

export async function saveProductPriceVisibility(user:AccessProfile,id:string,raw:unknown) {
  if(!hasAccess(user,'products.publish')||!hasAccess(user,'pricing.update'))throw new HttpError(403,'PERMISSION_DENIED');
  const {z}=await import('zod');
  const input=z.object({revision:z.number().int().nonnegative(),visibility:z.enum(['inherit','show','hide'])}).strict().parse(raw);
  return serializable(async tx=>{
    const old=await tx.product.findUnique({where:{id},include:{privatePrice:{select:{unitPrice:true}}}});
    if(!old||old.archivedAt)throw new HttpError(404,'PRODUCT_NOT_FOUND');
    if(old.revision!==input.revision)throw new HttpError(409,'STALE_REVISION');
    const normalized=input.visibility==='show'?'show':'hide';
    if(normalized==='show'&&!old.privatePrice)throw new HttpError(422,'PRODUCT_PRICE_REQUIRED');
    const row=await tx.product.update({where:{id},data:{revision:{increment:1},draft:{...old.draft as Prisma.JsonObject,priceVisibility:normalized},...(old.publicData?{publicData:{...old.publicData as Prisma.JsonObject,priceVisibility:normalized}}:{})}});
    await audit(tx,user.id,'product.price_visibility.update','Product',id,{visibility:normalized});
    return {id:row.id,revision:row.revision};
  });
}
