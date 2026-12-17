import { publishedCatalogDomains } from "./catalog-taxonomy";
import { organizationProfileType } from "./business/organization-profiles";
import { parseGoogleMapsCoordinates, phoneHref } from "./business/contact-inquiry";
import { youtubeVideoId } from "./business/youtube";
import { dictionaries, type Locale } from "./i18n";
import { media } from "./public-content";
import type { PublishedPage, PublicSnapshot } from "./public-snapshot";

type HomeBody = PublishedPage["body"];

function canonicalCta<T extends { href: string }>(cta: T): T {
  const href = cta.href.replace(/^\/(?:en|bn)(?=\/|\?|#|$)/, "");
  return { ...cta, href: !href || href.startsWith("?") || href.startsWith("#") ? `/${href}` : href };
}

export function homepagePresentation(site: PublicSnapshot, body: HomeBody | undefined = site.pages.home?.en?.body) {
  const copy = { ...dictionaries.en, ...site.pages.global?.en?.body.copy, ...body?.copy } as typeof dictionaries.en;
  const fields = body?.homepage;
  return {
    eyebrow: fields?.eyebrow ?? copy.intro,
    headline: fields?.headline ?? `${copy.heroTitle} ${copy.heroAccent}`,
    subtitle: fields?.subtitle ?? copy.heroDescription,
    primaryCta: canonicalCta(fields?.primaryCta ?? { label: "Explore Catalogs", href: "/products" }),
    secondaryCta: canonicalCta(fields?.secondaryCta ?? { label: "Request Quotation", href: "/request?entry=direct&type=quotation" }),
    image: body?.heroImage ?? media.home.src,
    videoId: fields?.heroYoutubeUrl === undefined ? site.heroYoutubeId : youtubeVideoId(fields.heroYoutubeUrl),
    footerTagline: fields?.footerTagline ?? copy.footerCopy,
    footerCopyright: fields?.footerCopyright ?? "© 2026 AI Home Solution BD Limited",
    footerAddressSummary: fields?.footerAddressSummary ?? "",
  };
}

export function homepageFutureTheme(site: PublicSnapshot, body: HomeBody | undefined = site.pages.home?.en?.body) {
  const saved = body?.homepage?.futureTheme;
  const legacy = site.pages["future-theme"]?.en;
  return {
    heading: "",
    body: "",
    image: saved?.image === undefined ? legacy?.body.heroImage : saved.image,
    imageAlt: saved?.imageAlt ?? "",
    slides: saved?.slides,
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
      if (!page || !page.title.trim()) return [];
      const profile = page.body.organizationProfile;
      if (organizationProfileType(slug, profile?.type) !== "partner") return [];
      return [{ slug, ...page, image: profile?.photoUrl || page.body.heroImage, details: profile?.details || page.seo.description }];
    }),
    reviews: site.reviews.filter(({ quote }) => quote.en.trim()),
  };
}
