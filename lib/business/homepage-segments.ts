import { z } from "zod";
import { contentBodySchema, homepageBannerContentSchema, homepageBannerId, homepageSectionIds, homepageSectionsSchema, type HomepageSectionId } from "./validation.ts";

type HomeBody = z.infer<typeof contentBodySchema>;
type HomeFields = NonNullable<HomeBody["homepage"]>;
const heroFields = { eyebrow: true, headline: true, subtitle: true, primaryCta: true, secondaryCta: true, heroYoutubeUrl: true } as const;
const footerFields = { footerTagline: true, footerCopyright: true, footerAddressSummary: true } as const;
const hero = homepageSectionsSchema.pick(heroFields).extend({ heroImage: contentBodySchema.shape.heroImage });
const footer = homepageSectionsSchema.pick(footerFields);
const section = z.strictObject({ setting: homepageSectionsSchema.shape.sections.unwrap().valueType.optional() });
const schemas = {
  hero,
  footer,
  order: homepageSectionsSchema.pick({ sectionOrder: true }),
  spaces: section.extend({ spaces: homepageSectionsSchema.shape.spaces }),
  future: section.extend({ futureTheme: homepageSectionsSchema.shape.futureTheme }),
  warranty: section.extend({ warrantyCards: homepageSectionsSchema.shape.warrantyCards }),
  catalogs: section,
  services: section,
  certificates: section,
  projects: section,
  partners: section,
  reviews: section,
};

export const homepageSegmentId = z.union([z.enum(["hero", "footer", "order", ...homepageSectionIds]), homepageBannerId]);
export type HomepageSegmentId = z.infer<typeof homepageSegmentId>;
export const isHomepageBannerId = (id: string): id is `banner-${string}` => homepageBannerId.safeParse(id).success;
export type HomepageSegmentData = Omit<HomeFields, "sections"> & {
  heroImage?: string;
  banner?: z.infer<typeof homepageBannerContentSchema>;
  setting?: NonNullable<HomeFields["sections"]>[typeof homepageSectionIds[number]];
};
type BannerContent = NonNullable<HomeFields["futureTheme"]>;
export function readBannerSlides(content: Pick<BannerContent, "slides" | "image" | "imageAlt">): NonNullable<BannerContent["slides"]> {
  return content.slides ?? (content.image ? [{ id: "legacy-banner", image: content.image, alt: content.imageAlt ?? "" }] : []);
}
function publicBanner(content: BannerContent) {
  return content.slides === undefined ? content : { ...content, heading: "", body: "", cta: undefined, image: null, imageAlt: "", slides: content.slides.filter(slide => slide.image) };
}
export const homepageSegmentWrite = z.strictObject({
  id: homepageSegmentId,
  revision: z.number().int().min(0).max(2147483646),
  publish: z.boolean(),
  data: z.unknown(),
});
const bannerSegment = z.strictObject({ banner: homepageBannerContentSchema });
export const homepageSegmentSchema = (id: HomepageSegmentId) => isHomepageBannerId(id) ? bannerSegment : schemas[id];

const activeSectionIds = homepageSectionIds.filter(id => id !== "warranty");

export function resolvedHomepageSectionOrder(fields: HomeFields | undefined): HomepageSectionId[] {
  const banners = fields?.banners?.map(banner => banner.id) ?? [];
  const available: HomepageSectionId[] = [...activeSectionIds, ...banners];
  const order = (fields?.sectionOrder ?? activeSectionIds).filter(id => available.includes(id));
  for (const id of activeSectionIds) if (!order.includes(id)) order.push(id);
  let position = order.indexOf("future") + 1;
  for (const id of banners) if (!order.includes(id)) order.splice(position++, 0, id);
  return order;
}
const legacyVisibility: Partial<Record<HomepageSegmentId, HomeBody["hiddenSections"][number]>> = {
  spaces: "categories",
  services: "services",
  projects: "projects",
  partners: "trust",
  reviews: "reviews",
};

export function publicHomepageSegment(id: HomepageSegmentId, data: HomepageSegmentData): HomepageSegmentData {
  if (id === "future" && data.futureTheme) return { ...data, futureTheme: publicBanner(data.futureTheme) };
  if (isHomepageBannerId(id) && data.banner) return { ...data, banner: { ...data.banner, ...publicBanner(data.banner) } };
  return id === "spaces" && data.spaces
    ? { ...data, spaces: data.spaces.filter(card => card.published) }
    : data;
}

// The older Website copy editor owns copy and SEO. Keep its private and public
// homepage layout fallbacks separate until each segment is edited on its own.
export function preserveHomepageLayout(body: HomeBody, previous: HomeBody | undefined): HomeBody {
  return { ...body, homepage: previous?.homepage, heroImage: previous?.heroImage, hiddenSections: previous?.hiddenSections ?? [] };
}

export function readHomepageSegment(body: HomeBody, id: HomepageSegmentId): HomepageSegmentData {
  const fields = body.homepage ?? {};
  if (id === "hero") return { eyebrow: fields.eyebrow, headline: fields.headline, subtitle: fields.subtitle, primaryCta: fields.primaryCta, secondaryCta: fields.secondaryCta, heroYoutubeUrl: fields.heroYoutubeUrl, heroImage: body.heroImage };
  if (id === "footer") return { footerTagline: fields.footerTagline, footerCopyright: fields.footerCopyright, footerAddressSummary: fields.footerAddressSummary };
  if (id === "order") return { sectionOrder: fields.sectionOrder };
  if (isHomepageBannerId(id)) return { banner: fields.banners?.find(banner => banner.id === id)?.content };
  const legacyKey = legacyVisibility[id];
  const settings = fields.sections?.[id];
  const setting = legacyKey && body.hiddenSections.includes(legacyKey) ? { ...settings, visible: false } : settings;
  if (id === "spaces") return { setting, spaces: fields.spaces };
  if (id === "future") return { setting, futureTheme: fields.futureTheme };
  if (id === "warranty") return { setting, warrantyCards: fields.warrantyCards };
  return { setting };
}

export function applyHomepageSegment(body: HomeBody, id: HomepageSegmentId, data: HomepageSegmentData): HomeBody {
  const fields = { ...body.homepage };
  // An omitted field in a saved segment resets that field to the site default.
  if (id === "hero") {
    const { heroImage, eyebrow, headline, subtitle, primaryCta, secondaryCta, heroYoutubeUrl } = data;
    return { ...body, heroImage, homepage: { ...fields, eyebrow, headline, subtitle, primaryCta, secondaryCta, heroYoutubeUrl } };
  }
  if (id === "footer") return { ...body, homepage: { ...fields, footerTagline: data.footerTagline, footerCopyright: data.footerCopyright, footerAddressSummary: data.footerAddressSummary } };
  if (id === "order") return { ...body, homepage: { ...fields, sectionOrder: data.sectionOrder } };
  if (isHomepageBannerId(id)) {
    const banners = [...fields.banners ?? []];
    const index = banners.findIndex(banner => banner.id === id);
    if (data.banner) {
      if (index < 0) banners.push({ id, content: data.banner });
      else banners[index] = { id, content: data.banner };
    } else if (index >= 0) banners.splice(index, 1);
    return { ...body, homepage: { ...fields, banners } };
  }
  const sections = { ...fields.sections };
  if (data.setting) sections[id] = data.setting;
  else delete sections[id];
  if (id === "spaces") fields.spaces = data.spaces;
  if (id === "future") fields.futureTheme = data.futureTheme;
  if (id === "warranty") fields.warrantyCards = data.warrantyCards;
  const legacyKey = legacyVisibility[id];
  const hiddenSections = legacyKey && data.setting?.visible !== undefined
    ? body.hiddenSections.filter(key => key !== legacyKey)
    : body.hiddenSections;
  return { ...body, hiddenSections, homepage: { ...fields, sections } };
}

export type HomepageEditorData = {
  draft: HomeBody;
  published: HomeBody;
  revisions: Partial<Record<HomepageSegmentId, number>>;
};

export type HomepageSegmentVersion = {
  revision: number;
  draft: HomepageSegmentData;
  published: HomepageSegmentData | null;
};
