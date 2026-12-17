import "server-only";
import {infoPageKeys} from "@/lib/info-routes";
import {verifiedMetrics} from "@/lib/trust-content";
import {cacheLife,cacheTag} from "next/cache";
import {prisma} from "@/lib/prisma";
import {businessEnabled} from "./config";
import {staticSnapshot,type PublicSnapshot} from "@/lib/public-snapshot";
import {productPublicSchema,servicePublicSchema,contentBodySchema,publishedContentBodySchema,companyInput,projectPublicSchema,jobPublicSchema,imagePath} from "@/lib/business/validation";
import {readShowPublicPrice,resolvePublicPriceVisibility,syncAvailabilityWithStock} from "@/lib/business/policy";
import {readHeroYoutubeUrl,youtubeVideoId} from "@/lib/business/youtube";
import {solutionPreviews, type SolutionCategory} from "@/lib/public-content";
import {applyHomepageSegment,homepageSegmentId,homepageSegmentSchema,publicHomepageSegment,readHomepageSegment} from "@/lib/business/homepage-segments";
import {Prisma} from "@prisma/client";

async function readPublishedHomepageSegments() {
  // A dev server can still hold a client from before this model was generated.
  if (!prisma.homepageSegment) return [];
  try {
    return await prisma.homepageSegment.findMany({
      orderBy: { id: "asc" },
      where: { published: { not: Prisma.DbNull } },
      select: { id: true, published: true },
    });
  } catch (error) {
    // Keep the legacy public content available during the schema rollout.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2021") return [];
    throw error;
  }
}

export async function publishedSite():Promise<PublicSnapshot> {
  "use cache";
  cacheTag("public-cms");cacheLife("minutes");
  const trustBadges=verifiedMetrics.filter(m=>m.status==="published"&&m.approved&&m.sourceUrl&&m.verifiedAt).map(m=>({id:m.id,label:m.label,value:m.value}));
  if(!businessEnabled())return {...staticSnapshot,trustBadges};
  const contentSelect = {id:true,verifiedAt:true,consentAt:true,slug:true,kind:true,sortOrder:true,translations:{where:{locale:'en'},select:{locale:true,title:true,body:true,seo:true}}} as const;
  const infoEntries = { kind: "PAGE" as const, slug: { in: [...infoPageKeys] } };
  const [products,services,categories,otherContent,infoContent,settings,homepageSegments]=await Promise.all([
    prisma.product.findMany({where:{status:"PUBLISHED",archivedAt:null,category:{status:"PUBLISHED",OR:[{parentId:null},{parent:{status:"PUBLISHED"}}]}},select:{publicData:true,inventory:{select:{quantity:true}},category:{select:{slug:true}},privatePrice:{select:{unitPrice:true,currency:true}}},orderBy:[{sortOrder:"asc"},{id:"asc"}],take:200}),
    prisma.service.findMany({where:{status:"PUBLISHED",category:{status:"PUBLISHED",OR:[{parentId:null},{parent:{status:"PUBLISHED"}}]}},select:{publicData:true},orderBy:[{sortOrder:"asc"},{id:"asc"}],take:100}),
    prisma.category.findMany({where:{status:"PUBLISHED"},select:{id:true,slug:true,parentId:true,translations:{where:{locale:'en'},select:{locale:true,name:true,description:true,seo:true}}},orderBy:[{sortOrder:"asc"},{id:"asc"}],take:200}),
    prisma.contentEntry.findMany({where:{status:"PUBLISHED",NOT:infoEntries},select:contentSelect,orderBy:[{sortOrder:"asc"},{updatedAt:"desc"},{id:"asc"}],take:500}),
    prisma.contentEntry.findMany({where:{status:"PUBLISHED",...infoEntries},select:contentSelect,orderBy:[{sortOrder:"asc"},{updatedAt:"desc"},{id:"asc"}]}),
    prisma.companySettings.findUnique({where:{id:"company"},select:{name:true,contact:true,logoVariants:true,socialLinks:true,numberingPreferences:true}}),
    readPublishedHomepageSegments(),
  ]);
  const content = [...otherContent, ...infoContent];
  const showPublicPrice=readShowPublicPrice(settings?.numberingPreferences);
  const map=new Map<string,SolutionCategory>();for(const c of categories){const t=(l:string)=>c.translations.find(t=>t.locale===l);const enName=t('en')?.name?.trim()||c.slug;const enDesc=t('en')?.description?.trim()||'';const seo=t('en')?.seo;const visual=seo&&typeof seo==="object"&&!Array.isArray(seo)?seo as Record<string,unknown>:{};const image=imagePath.safeParse(visual.image);const visualIcon=["lighting","automation","access","switches","sensors","security","audio","outdoor","layers"].includes(String(visual.visualIcon))?String(visual.visualIcon):undefined;map.set(c.id,{id:c.slug,name:{en:enName,bn:''},description:{en:enDesc,bn:''},...(image.success?{image:image.data}:{}),...(visualIcon?{visualIcon}:{}),children:[]});}
  const byId=new Map(categories.map(c=>[c.id,c]));
  const roots:SolutionCategory[]=[];for(const c of categories){const node=map.get(c.id)!;if(c.parentId&&map.has(c.parentId)&&!byId.get(c.parentId)?.parentId){map.get(c.parentId)!.children?.push(node);}else if(!c.parentId)roots.push(node);}
  const portfolio:PublicSnapshot["portfolio"]=content.filter(c=>c.kind==="PROJECT").flatMap(c=>{const english=c.translations.find(t=>t.locale==="en");const body=contentBodySchema.safeParse(english?.body);const project=projectPublicSchema.safeParse(body.success?body.data.project:null);return project.success?[{...project.data,status:"published" as const}]:[];});
  const navContent=content.find(c=>c.kind==='PAGE'&&c.slug==='navigation'),navBody=contentBodySchema.safeParse(navContent?.translations.find(t=>t.locale==='en')?.body);
  const navigation=navBody.success&&navBody.data.navigation?navBody.data.navigation.filter(n=>n.visible).map(({key,label})=>({key,label})):staticSnapshot.navigation;
  const reviews=content.filter(c=>c.kind==='REVIEW'&&c.verifiedAt&&c.consentAt).flatMap(c=>{const parsed=contentBodySchema.safeParse(c.translations.find(t=>t.locale==='en')?.body);return parsed.success&&parsed.data.review?[{id:c.id,...parsed.data.review}]:[];});
  const jobs=content.filter(c=>c.kind==='CAREER').flatMap(c=>{const body=contentBodySchema.safeParse(c.translations.find(t=>t.locale==='en')?.body);const job=jobPublicSchema.safeParse(body.success?body.data.job:null);return job.success?[{...job.data,status:'published' as const}]:[];});
  const pages:PublicSnapshot['pages']={};for(const c of content){if(c.kind!=="PAGE")continue;pages[c.slug]={};for(const t of c.translations)if(t.locale==='en'){const parsedBody=publishedContentBodySchema.safeParse(t.body);if(parsedBody.success)pages[c.slug][t.locale]={title:t.title,body:parsedBody.data,seo:t.seo as {title?:string;description?:string}};}}
  for (const segment of homepageSegments) {
    const id = homepageSegmentId.safeParse(segment.id);
    if (!id.success) continue;
    const data = homepageSegmentSchema(id.data).safeParse(segment.published);
    if (!data.success) continue;
    const home = pages.home?.en ?? { title: "Home", body: contentBodySchema.parse({}), seo: {} };
    pages.home = { en: { ...home, body: applyHomepageSegment(home.body, id.data, data.data) } };
  }
  const home = pages.home?.en;
  if (home?.body.homepage?.spaces) {
    const spaces = publicHomepageSegment("spaces", readHomepageSegment(home.body, "spaces"));
    pages.home.en = { ...home, body: applyHomepageSegment(home.body, "spaces", spaces) };
  }
  const homeVideo=pages.home?.en?.body.homepage?.heroYoutubeUrl;
  const heroYoutubeId=youtubeVideoId(homeVideo===undefined?readHeroYoutubeUrl(settings?.logoVariants):homeVideo);
  let company=staticSnapshot.company;
  if(settings){const contact=settings.contact as {address:{en:string;bn:string};phone:string;email:string;whatsapp:string};const logos=settings.logoVariants as {document?:string};const parsedResult=companyInput.safeParse({revision:0,name:settings.name,...contact,logo:logos.document||company.logos.header.light.src,socialLinks:settings.socialLinks});if(parsedResult.success){const parsed=parsedResult.data;company={...company,name:parsed.name,contact:{...company.contact,address:parsed.address,phone:parsed.phone,email:parsed.email,whatsapp:parsed.whatsapp},logos:parsed.logo===staticSnapshot.company.logos.header.light.src?company.logos:{...company.logos,header:{light:{...company.logos.header.light,src:parsed.logo},dark:{...company.logos.header.dark,src:parsed.logo}},footer:{light:{...company.logos.footer.light,src:parsed.logo},dark:{...company.logos.footer.dark,src:parsed.logo}}},socialLinks:parsed.socialLinks};}}
  return {...staticSnapshot,navigation,reviews,trustBadges,connected:true,showPublicPrice,heroYoutubeId,portfolio,jobs,company,categories:roots,solutionPreviews:roots.map(c=>({id:c.id,icon:solutionPreviews.find(s=>s.id===c.id)?.icon||"layers",name:c.name,description:c.description})),products:products.flatMap(p=>{const r=productPublicSchema.safeParse({...p.publicData as object,category:p.category.slug});if(!r.success||r.data.contentKind!=="verified-product")return [];const qty=Number(p.inventory?.quantity??0);const wholeStock=Math.max(0,Math.floor(Number.isFinite(qty)?qty:0));const availabilityStatus=syncAvailabilityWithStock(r.data.availabilityStatus,wholeStock);const availableStock=availabilityStatus==="pre-order"?undefined:Math.min(99,wholeStock);const showPrice=resolvePublicPriceVisibility(showPublicPrice,r.data.priceVisibility);return [{...r.data,availabilityStatus,...(availableStock!==undefined?{availableStock}:{}),...(showPrice&&p.privatePrice?{publicPrice:{amount:p.privatePrice.unitPrice.toString(),currency:p.privatePrice.currency}}:{})}];}),services:services.flatMap(p=>{const r=servicePublicSchema.safeParse(p.publicData);return r.success?[{...r.data,image:r.data.image??{src:"",alt:{en:r.data.name.en,bn:""},kind:"concept" as const}}]:[];}),pages};
}
