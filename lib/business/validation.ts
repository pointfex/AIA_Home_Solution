import {reviewSchema,navigationSchema} from './editorial.ts';
import {isInfoSlug} from "../info-routes.ts";
import {z} from "zod";
import {youtubeVideoId} from "./youtube.ts";
import {organizationProfileTypes} from "./organization-profiles.ts";
import {bangladeshMobileNumber} from "./phone.ts";
export const localized=z.object({en:z.string().trim().max(10000),bn:z.string().trim().max(10000).optional()}).strict().transform(({en})=>({en,bn:""}));
export const slug=z.string().regex(/^[a-z0-9][a-z0-9-]{0,100}$/);
export const imagePath=z.string().max(1000).regex(/^\/(?:api\/media\/[a-zA-Z0-9_-]+|(?:images|branding)\/[a-zA-Z0-9/_.-]+)$/).refine(v=>!v.includes(".."));
export const mediaSchema=z.object({src:imagePath,alt:localized,kind:z.enum(["concept","verified"])}).strict();
export const moneyInput=z.string().regex(/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/);
const boundedLocalized=(max:number)=>z.object({en:z.string().trim().max(max),bn:z.string().trim().max(max).optional()}).strict().transform(({en})=>({en,bn:""}));
export const productPublicSchema=z.object({slug,category:slug,name:z.object({en:z.string().trim().min(1).max(160),bn:z.string().trim().max(160).optional()}).strict().transform(({en})=>({en,bn:""})),description:boundedLocalized(3000),illustration:z.enum(["linear","halo","lock","switch","sensor","camera","speaker","outdoor","network"]),images:z.array(mediaSchema.extend({alt:boundedLocalized(500)})).max(12),specifications:z.array(z.object({label:boundedLocalized(120),value:boundedLocalized(300)}).strict()).max(50),status:z.enum(["draft","published"]),contentKind:z.enum(["concept","verified-product"]),brand:z.string().trim().max(120).optional(),cameraType:z.string().trim().max(120).optional(),manufacturerUrl:z.url().max(2048).refine(s=>s.startsWith("https://")).optional(),collections:z.array(z.enum(["featured","new-arrivals","new-designs","hikvision"])).max(4).optional(),availabilityStatus:z.enum(["in-stock","pre-order","out-of-stock"]).default("in-stock"),priceVisibility:z.enum(["inherit","show","hide"]).default("hide")}).strict();
export const priceVisibilitySettingsInput=z.object({showPublicPrice:z.boolean(),expected:z.boolean()}).strict();
export const productInput=z.object({id:z.string().optional(),revision:z.number().int().nonnegative(),sku:z.string().trim().min(1).max(80).refine(s=>!s.startsWith("DEMO-"),"Demo records cannot be saved as business products."),categoryId:z.string().min(1),unit:z.string().trim().min(1).max(20),editorial:productPublicSchema,unitPrice:moneyInput.optional(),sortOrder:z.number().int().min(0).max(100000).default(0)}).strict();
export const categoryInput=z.object({id:z.string().optional(),slug,name:localized,description:localized,parentId:z.string().nullable(),revision:z.number().int().nonnegative(),publish:z.boolean(),sortOrder:z.number().int().nonnegative().default(0),image:imagePath.nullable().optional(),visualIcon:z.enum(["lighting","automation","access","switches","sensors","security","audio","outdoor","layers"]).nullable().optional()}).strict();
export const servicePublicSchema=z.object({slug,name:localized,description:localized,scope:z.array(localized).max(30),areas:z.array(slug).max(20),image:mediaSchema.optional(),status:z.enum(["draft","published"])}).strict();
export const serviceInput=z.object({id:z.string().optional(),revision:z.number().int().nonnegative(),categoryId:z.string(),editorial:servicePublicSchema,relatedProductIds:z.array(z.string()).max(30).default([])}).strict();
export const projectPublicSchema=z.object({slug,name:localized,category:localized,location:localized.nullable(),client:localized.optional(),scope:z.array(localized).max(30).optional(),deliverables:z.array(localized).max(30).optional(),cover:mediaSchema,gallery:z.array(mediaSchema).max(20),description:localized,areas:z.array(slug).max(20),status:z.enum(["draft","published"]),contentKind:z.enum(["concept","completed-project"])}).strict();
export const organizationProfileSchema=z.object({type:z.enum(organizationProfileTypes),details:z.string().trim().max(3000).optional(),subtitle:z.string().trim().max(160).optional(),role:z.string().trim().max(160).optional(),sector:z.string().trim().max(160).optional(),location:z.string().trim().max(160).optional(),website:z.union([z.url().refine(value=>value.startsWith("https://")),z.literal("")]).optional().transform(value=>value||undefined),photoUrl:z.union([imagePath,z.literal(""),z.null()]).optional().transform(value=>value||undefined)}).strict();
const optionalIsoDate=z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("").transform(()=>undefined));
export const jobPublicSchema=z.object({slug,title:localized,team:localized,location:localized,description:localized,responsibilities:z.array(localized).max(30),requirements:z.array(localized).max(30),status:z.enum(['draft','published']),applicationsOpen:z.boolean().default(false),startDate:optionalIsoDate,closingDate:optionalIsoDate}).strict();
export const heroYoutubeUrlInput=z.string().trim().max(2048).nullable().transform((value,ctx)=>{
  if(!value)return null;
  const id=youtubeVideoId(value);
  if(id)return `https://www.youtube.com/watch?v=${id}`;
  ctx.addIssue({code:"custom",message:"Enter a YouTube video URL or leave it blank."});
  return z.NEVER;
});
const storefrontCtaHref=z.string().trim().min(1).max(2048).refine(value=>{
  if(/[\s\\]/.test(value)||/[\u0000-\u001f\u007f]/.test(value))return false;
  if(value.startsWith("/"))return !value.startsWith("//");
  try {
    const url=new URL(value);
    return value.startsWith("https://")&&url.protocol==="https:"&&!url.username&&!url.password;
  } catch {
    return false;
  }
},"Use a site path beginning with / or an HTTPS URL.");
const homepageCta=z.object({label:z.string().trim().min(1).max(80),href:storefrontCtaHref}).strict();
export const homepageSectionIds=["spaces","catalogs","services","future","warranty","certificates","projects","partners","reviews"] as const;
export const homepageBannerId=z.custom<`banner-${string}`>(value=>typeof value==="string"&&/^banner-[a-z0-9][a-z0-9-]{0,99}$/.test(value),"Invalid banner ID.");
export const homepageSectionId=z.union([z.enum(homepageSectionIds),homepageBannerId]);
export type HomepageSectionId=z.infer<typeof homepageSectionId>;
const homepageSectionSetting=z.object({visible:z.boolean().optional(),heading:z.string().trim().max(120).optional(),subtitle:z.string().trim().max(500).optional(),ctaLabel:z.string().trim().max(80).optional(),ctaHref:storefrontCtaHref.optional(),limit:z.number().int().min(1).max(20).optional()}).strict();
const homepageSpace=z.object({id:slug,title:z.string().trim().min(1).max(100),description:z.string().trim().max(500),categoryId:slug.optional(),href:storefrontCtaHref.optional(),image:imagePath.optional(),visible:z.boolean(),published:z.boolean(),sortOrder:z.number().int().min(0).max(20)}).strict().refine(value=>Boolean(value.categoryId||value.href),{message:"Choose a category or destination link."});
export const homepageBannerSlideSchema=z.strictObject({id:slug,image:imagePath.nullable(),alt:z.string().trim().max(500),href:storefrontCtaHref.optional()});
const futureTheme=z.object({heading:z.string().trim().max(120).default(""),body:z.string().trim().max(1000).default(""),image:imagePath.nullable().optional(),imageAlt:z.string().trim().max(500).optional(),cta:homepageCta.optional(),slides:z.array(homepageBannerSlideSchema).max(20).refine(slides=>new Set(slides.map(slide=>slide.id)).size===slides.length).optional()}).strict();
export const homepageBannerContentSchema=futureTheme.extend({visible:z.boolean()}).refine(value=>Boolean(value.heading||value.body||value.image||value.slides!==undefined),{path:["slides"],message:"Add banner images."});
const warrantyCard=z.object({title:z.string().trim().min(1).max(120),description:z.string().trim().max(500),icon:z.enum(["clipboard","controls","shield"])}).strict();
export const homepageSectionsSchema=z.object({
  eyebrow:z.string().trim().max(80).optional(),
  headline:z.string().trim().min(1).max(180).optional(),
  subtitle:z.string().trim().max(1000).optional(),
  primaryCta:homepageCta.optional(),
  secondaryCta:homepageCta.optional(),
  heroYoutubeUrl:heroYoutubeUrlInput.optional(),
  footerTagline:z.string().trim().max(500).optional(),
  footerCopyright:z.string().trim().max(200).optional(),
  footerAddressSummary:z.string().trim().max(240).optional(),
  sectionOrder:z.array(homepageSectionId).max(homepageSectionIds.length+20).refine(values=>new Set(values).size===values.length).optional(),
  sections:z.partialRecord(z.enum(homepageSectionIds),homepageSectionSetting).optional(),
  spaces:z.array(homepageSpace).max(20).refine(values=>new Set(values.map(value=>value.id)).size===values.length).optional(),
  futureTheme:futureTheme.optional(),
  banners:z.array(z.strictObject({id:homepageBannerId,content:homepageBannerContentSchema})).max(20).refine(values=>new Set(values.map(value=>value.id)).size===values.length).optional(),
  warrantyCards:z.array(warrantyCard).length(3).optional(),
}).strict();
const publicPhone=z.string().trim().max(40).regex(/^(?:\+?[0-9() .-]*[0-9][0-9() .-]*)?$/,"Use a phone number or leave it blank.");
export const officeLocationSchema=z.object({
  address:z.string().trim().min(1).max(300),
  phone:publicPhone,
  whatsapp:publicPhone.refine(value=>!value||/^[1-9]\d{7,14}$/.test(value.replace(/\D/g,"")),"Use an international WhatsApp number or leave it blank."),
  email:z.union([z.email(),z.literal("")]),
  coordinates:z.object({latitude:z.number().min(-90).max(90),longitude:z.number().min(-180).max(180)}).strict().nullable(),
}).strict();

export const infoLimits = {
  title: 180, menuLabel: 60, intro: 1200, summary: 240, sections: 40, body: 10000, list: 3000, alt: 500,
} as const;
export const maxJsonBodyBytes = 128 * 1024;

const infoImageSchema = z.object({
  src: imagePath,
  alt: z.string().trim().min(1).max(infoLimits.alt),
}).strict();
const infoSectionSchema = z.object({
  heading: z.string().trim().max(infoLimits.title),
  detail: z.string().trim().max(infoLimits.title).optional(),
  text: z.string().trim().max(infoLimits.body),
  list: z.string().trim().max(infoLimits.list).optional(),
  image: infoImageSchema.optional(),
}).strict().refine(section => Boolean(section.heading || section.text), {
  path: ["heading"], message: "Enter a heading or body text.",
});
export const infoPageSchema = z.object({
  menuLabel: z.string().trim().min(1).max(infoLimits.menuLabel),
  contactLabel: z.string().trim().max(infoLimits.menuLabel).optional(),
  intro: z.string().trim().max(infoLimits.intro),
  summary: z.string().trim().max(infoLimits.summary).optional(),
  image: infoImageSchema.optional(),
  sections: z.array(infoSectionSchema).max(infoLimits.sections),
}).strict();
export type InfoContent = z.infer<typeof infoPageSchema>;

export const certificateSchema = z.object({
  issuer: z.string().trim().min(1).max(160),
  yearOrCode: z.string().trim().max(80).optional(),
  description: z.string().trim().max(320).optional(),
  image: imagePath.optional(),
}).strict();

export const contentBodySchema=z.object({review:reviewSchema.optional(),navigation:navigationSchema.optional(),job:jobPublicSchema.optional(),project:projectPublicSchema.optional(),organizationProfile:organizationProfileSchema.optional(),certificate:certificateSchema.optional(),copy:z.record(z.string().regex(/^[a-zA-Z][a-zA-Z0-9]*$/),z.union([z.string().max(15000),z.array(z.string().max(2000)).max(30)])).default({}),leadership:z.object({name:z.string().max(160),designation:z.string().max(160),biography:z.string().max(10000),photo:imagePath.optional()}).optional(),heroImage:imagePath.optional(),homepage:homepageSectionsSchema.optional(),officeLocation:officeLocationSchema.optional(),infoPage:infoPageSchema.optional(),hiddenSections:z.array(z.enum(["categories","services","projects","reviews","trust","cta"])).max(6).default([])}).strict();
// A malformed stored video URL must not hide the rest of the published homepage.
export const publishedContentBodySchema=z.preprocess(raw=>{
  if(!raw||typeof raw!=="object"||!("homepage" in raw))return raw;
  const homepage=raw.homepage;
  if(!homepage||typeof homepage!=="object"||!("heroYoutubeUrl" in homepage)||
    heroYoutubeUrlInput.safeParse(homepage.heroYoutubeUrl).success)return raw;
  return {...raw,homepage:{...homepage,heroYoutubeUrl:null}};
},contentBodySchema);
export const contentInput=z.object({
  id:z.string().optional(),slug,kind:z.enum(["PAGE","PROJECT","REVIEW","CAREER"]),
  revision:z.number().int().nonnegative(),title:localized,
  body:z.object({en:contentBodySchema,bn:contentBodySchema.optional()}).strict().transform(({en})=>({en,bn:contentBodySchema.parse({})})),
  seo:z.object({en:z.object({title:z.string().max(160),description:z.string().max(320)}),bn:z.object({title:z.string().max(160),description:z.string().max(320)}).optional()}).strict().transform(({en})=>({en,bn:{title:"",description:""}})),
}).strict().superRefine((input,ctx)=>{
  const isInfoDraft = Boolean(input.body.en.infoPage);
  if (isInfoDraft && new TextEncoder().encode(JSON.stringify(input)).length > maxJsonBodyBytes) {
    ctx.addIssue({code:"custom",message:"This page is too large to save. Shorten the page copy."});
  }
  for(const locale of ["en"] as const){
    const body=input.body[locale];
    if(body.organizationProfile&&input.kind!=="PAGE")ctx.addIssue({code:"custom",path:["body",locale,"organizationProfile"],message:"Client and partner profiles must be CMS pages."});
    if(body.organizationProfile&&!input.title[locale].trim())ctx.addIssue({code:"custom",path:["title",locale],message:"A client or partner name is required."});
    if (body.infoPage && (input.kind !== "PAGE" || (input.slug !== "info" && !isInfoSlug(input.slug)))) {
      ctx.addIssue({code:"custom",path:["body",locale,"infoPage"],message:"Info content belongs on an Info page."});
    }
    if (locale === "en" && isInfoDraft && (!body.infoPage || !input.title[locale] || input.title[locale].length > infoLimits.title)) {
      ctx.addIssue({code:"custom",path:["title",locale],message:"Enter an Info page title and content."});
    }
    if(body.homepage&&(input.kind!=="PAGE"||input.slug!=="home"))ctx.addIssue({code:"custom",path:["body",locale,"homepage"],message:"Homepage settings belong on the homepage."});
    if(body.officeLocation&&(input.kind!=="PAGE"||input.slug!=="contact"))ctx.addIssue({code:"custom",path:["body",locale,"officeLocation"],message:"Office details belong on the contact page."});
  }
});
export const companyInput=z.object({revision:z.number().int().nonnegative(),name:z.string().trim().min(1).max(160),address:localized,phone:z.string().max(40),email:z.email(),whatsapp:z.string().max(40),logo:imagePath,socialLinks:z.record(z.enum(["facebookUrl","instagramUrl","youtubeUrl","linkedinUrl"]),z.union([z.url().refine(s=>s.startsWith("https://")),z.null()])),heroYoutubeUrl:heroYoutubeUrlInput.optional()}).strict();
export const inquiryInput=z.object({idempotencyKey:z.uuid(),kind:z.enum(["CONSULTATION","PRODUCT_QUOTATION","MULTI_PRODUCT_QUOTATION","SERVICE_BOOKING","SITE_VISIT","OFFICE_VISIT","INSTALLATION","ENQUIRY"]),name:z.string().trim().min(2).max(120),email:z.union([z.email(),z.literal("")]),phone:z.string().trim().regex(/^\+?[\d\s()-]{8,24}$/).refine(v=>v.replace(/\D/g,"").length>=8),address:z.string().max(1000),requirements:z.string().max(10000),preferredCommunication:z.enum(["phone","email","whatsapp"]),preferredDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),items:z.array(z.object({slug,quantity:z.number().int().min(1).max(99)}).strict()).max(100).refine(items=>new Set(items.map(i=>i.slug)).size===items.length,{message:"Duplicate product entries are not allowed."}),serviceSlug:slug.optional(),serviceSlugs:z.array(slug).max(20).optional(),website:z.string().max(0).optional(),consent:z.literal(true)}).strict().refine(input=>input.preferredCommunication!=="email"||!!input.email,{path:["email"],message:"Email is required for email follow-up."});
export const lineSchema=z.object({id:z.string().max(100),code:z.string().max(100),description:z.string().trim().min(1).max(4000),unit:z.string().min(1).max(20),quantity:z.string().regex(/^\d+(?:\.\d{1,4})?$/),unitPrice:moneyInput}).strict();
export const quotationSchema=z.object({client:z.string().trim().min(1).max(200),attention:z.string().max(160),phone:z.string().max(40).optional().default(""),email:z.union([z.email(),z.literal("")]),address:z.string().max(1000),project:z.string().max(500),date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),validUntil:z.string().max(10),items:z.array(lineSchema).min(1).max(200),discount:moneyInput,taxPercent:moneyInput,charges:moneyInput,terms:z.string().max(4000),paymentTerms:z.string().max(2000),deliveryTerms:z.string().max(2000),notes:z.string().max(4000)}).strict();

// Validate new saves without rewriting the contracts used by historical snapshots.
export const customerContactSchema=z.object({
  name:z.string().trim().min(1,"Enter the customer name.").max(200),
  email:z.union([z.email("Enter a valid email address."),z.literal('')]),
  phone:z.string().trim().min(1,"Enter a Bangladesh mobile number.").max(40).refine(value=>!value||bangladeshMobileNumber(value)!==null,"Enter a valid Bangladesh mobile number (013–019, 11 digits, or +880 format).").transform(value=>bangladeshMobileNumber(value)!),
}).strict();

export const commercialDraftSchema = quotationSchema.extend({
  client: z.string().trim().min(1, "Enter a client / company name.").max(200),
  phone: customerContactSchema.shape.phone,
  date: z.iso.date("Choose a valid document date."),
  validUntil: z.union([z.iso.date("Choose a valid expiry date."), z.literal("")]),
  items: z.array(lineSchema.extend({
    description: z.string().trim().min(1, "Enter an item description.").max(4000),
    unit: z.string().trim().min(1, "Enter an item unit.").max(20),
    quantity: z.string().regex(/^\d{1,12}(?:\.\d{1,4})?$/, "Use up to four decimal places for quantity.").refine(value => Number(value) > 0 && Number(value) <= 99999999, "Quantity must be between 0.0001 and 99,999,999."),
  })).min(1, "Add at least one line item.").max(200),
}).refine(draft => !draft.validUntil || draft.validUntil >= draft.date, {
  path: ["validUntil"], message: "Valid until must be on or after the document date.",
});
