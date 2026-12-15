import { publishedCatalogDomains } from "./catalog-taxonomy";
import { parseGoogleMapsCoordinates, phoneHref } from "./business/contact-inquiry";
import { youtubeVideoId } from "./business/youtube";
import { dictionaries, type Locale } from "./i18n";
import type { PublishedPage, PublicSnapshot } from "./public-snapshot";

type HomeBody = PublishedPage["body"];
type HomeOverlay = Pick<NonNullable<HomeBody["homepage"]>, "headline" | "subtitle" | "primaryCta" | "secondaryCta">;

export const homepageHeroPoster = "/images/daylight-dining-hero.webp";

function canonicalCta(cta: HomeOverlay["primaryCta"]) {
  if (!cta) return null;
  if (!cta.href.trim()) return cta;
  const href = cta.href.replace(/^\/(?:en|bn)(?=\/|\?|#|$)/, "");
  if (href.startsWith("//")) return cta;
  return { ...cta, href: !href || href.startsWith("?") || href.startsWith("#") ? `/${href}` : href };
}

function heroOverlay(fields?: HomeOverlay, fallback?: HomeOverlay) {
  const { headline = fallback?.headline ?? "", subtitle = fallback?.subtitle ?? "",
    primaryCta = fallback?.primaryCta, secondaryCta = fallback?.secondaryCta } = fields ?? {};
  return { headline, subtitle, primaryCta: canonicalCta(primaryCta), secondaryCta: canonicalCta(secondaryCta) };
}

export function homepagePresentation(site: PublicSnapshot, body: HomeBody | undefined = site.pages.home?.en?.body) {
  const overrides = { ...site.pages.global?.en?.body.copy, ...body?.copy } as Partial<typeof dictionaries.en>;
  const copy = { ...dictionaries.en, ...overrides };
  const fields = body?.homepage;
  const stockPhoto = !body?.heroImage || body.heroImage === homepageHeroPoster;
  const photoDefaults = {
    headline: overrides.heroTitle !== undefined || overrides.heroAccent !== undefined
      ? `${copy.heroTitle} ${copy.heroAccent}` : stockPhoto ? "Modern Living with Smart Control" : "",
    subtitle: overrides.heroDescription ?? (stockPhoto ? "Lighting, access, security and automation designed around your everyday life." : ""),
    primaryCta: stockPhoto ? { label: "Explore Products", href: "/products" } : null,
    secondaryCta: stockPhoto ? { label: "Request a Quotation", href: "/request?entry=direct&type=quotation" } : null,
  };
  return {
    photo: heroOverlay(fields, photoDefaults),
    // Existing CMS entries used their saved photo fields for both media types.
    video: heroOverlay(fields?.videoOverlay ?? fields),
    image: body?.heroImage ?? homepageHeroPoster,
    videoId: fields?.heroYoutubeUrl === undefined ? site.heroYoutubeId : youtubeVideoId(fields.heroYoutubeUrl),
    footerTagline: fields?.footerTagline ?? copy.footerCopy,
    footerCopyright: fields?.footerCopyright ?? "© 2026 AI Home Solution BD Limited",
    footerAddressSummary: fields?.footerAddressSummary ?? "",
  };
}

export function storefrontOffice(site: PublicSnapshot, locale: Locale) {
  const location = (site.pages.contact?.[locale]?.body.officeLocation ?? site.pages.contact?.en?.body.officeLocation);
  return location ?? {
    address: site.company.contact.address?.[locale] ?? "",
    phone: site.company.contact.phone ?? "",
    whatsapp: site.company.contact.whatsapp ?? "",
    email: site.company.contact.email ?? "",
    coordinates: null,
  };
}

export function officeMapLinks({ address, coordinates }: ReturnType<typeof storefrontOffice>) {
  const query = coordinates ? `${coordinates.latitude},${coordinates.longitude}` : address.trim();
  return {
    hasLocation: Boolean(query),
    directions: `https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query })}`,
    embed: `https://maps.google.com/maps?${new URLSearchParams({ q: query, output: "embed" })}`,
  };
}

export { parseGoogleMapsCoordinates, phoneHref };

export function homepageCollections(site: PublicSnapshot) {
  const products = site.products.filter(({ status }) => status === "published");
  return {
    products,
    featured: products.filter(({ collections }) => collections?.includes("featured")),
    domains: site.connected ? publishedCatalogDomains(site.categories) : [],
    services: site.services.filter(({ status }) => status === "published"),
    projects: site.portfolio.filter(({ status }) => status === "published"),
    partners: Object.keys(site.pages).sort().flatMap(slug => {
      const page = site.pages[slug]?.en;
      return slug.startsWith("partner-") && page?.title.trim() ? [{ slug, ...page }] : [];
    }),
    reviews: site.reviews.filter(({ quote }) => quote.en.trim()),
  };
}
