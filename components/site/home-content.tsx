"use client";

import Image from "@/components/ui/image";
import type { ImageProps } from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/icon";
import { flattenCategories } from "@/lib/category-tree";
import { type CatalogDomainId } from "@/lib/catalog-taxonomy";
import { href, type Locale } from "@/lib/i18n";
import { requestCopy } from "@/lib/request-copy";
import { homepageCollections } from "@/lib/storefront-content";
import { Hero } from "./hero";
import { usePublished, useSiteCopy } from "./published-provider";

function reviewInitials(name: string) {
  const parts = name.trim().replace(/[^\p{L}\p{N}\s]+/gu, " ").split(/\s+/).filter(Boolean);
  if (!parts.length) return "CR";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function clampReviewRating(rating: number) {
  if (!Number.isFinite(rating)) return 5;
  return Math.min(5, Math.max(1, Math.round(rating)));
}

function AutoScrollStrip({
  label,
  className = "",
  header,
  dragToScroll = false,
  boundedControls = false,
  children,
}: {
  label: string;
  className?: string;
  header?: ReactNode;
  dragToScroll?: boolean;
  boundedControls?: boolean;
  children: ReactNode;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ x: number; scrollLeft: number } | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const canScroll = canScrollLeft || canScrollRight;

  const checkOverflow = useCallback(() => {
    const node = trackRef.current;
    if (!node) return;
    const overflows = node.querySelectorAll(".storefront-hscroll-item").length > 1 && node.scrollWidth > node.clientWidth + 4;
    setCanScrollLeft(overflows && node.scrollLeft > 4);
    setCanScrollRight(overflows && node.scrollLeft < node.scrollWidth - node.clientWidth - 4);
  }, []);

  useEffect(() => {
    checkOverflow();
    const node = trackRef.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(checkOverflow);
    observer.observe(node);
    return () => observer.disconnect();
  }, [checkOverflow, children]);

  function nudge(direction: -1 | 1) {
    const node = trackRef.current;
    if (!node) return;
    const width = node.querySelector<HTMLElement>(".storefront-hscroll-item")?.offsetWidth ?? node.clientWidth;
    const gap = parseFloat(getComputedStyle(node.firstElementChild ?? node).columnGap) || 0;
    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
    node.scrollBy({ left: direction * (width + gap), behavior });
  }

  const controls = canScroll && <div className="storefront-hscroll-controls">
    <button type="button" className="storefront-hscroll-btn" aria-label={`Scroll ${label} left`} disabled={boundedControls && !canScrollLeft} onClick={() => nudge(-1)}>
      <Icon name="chevron" />
    </button>
    <button type="button" className="storefront-hscroll-btn is-next" aria-label={`Scroll ${label} right`} disabled={boundedControls && !canScrollRight} onClick={() => nudge(1)}>
      <Icon name="chevron" />
    </button>
  </div>;

  return (
    <div className={`storefront-hscroll ${className}`}>
      {header && <div className="storefront-hscroll-header">{header}{controls}</div>}
      <div ref={trackRef} className="storefront-hscroll-track" role="region" aria-label={label} tabIndex={0}
        onScroll={checkOverflow}
        data-drag-scroll={dragToScroll || undefined}
        onPointerDown={(event) => {
          if (!dragToScroll || event.pointerType !== "mouse" || event.button !== 0) return;
          dragRef.current = { x: event.clientX, scrollLeft: event.currentTarget.scrollLeft };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          const drag = dragRef.current;
          if (!drag) return;
          event.currentTarget.scrollLeft = drag.scrollLeft - (event.clientX - drag.x);
        }}
        onPointerUp={() => { dragRef.current = null; }}
        onPointerCancel={() => { dragRef.current = null; }}>
        {children}
      </div>
      {!header && controls}
    </div>
  );
}

export function ClosingCTA({ locale, variant }: { locale: Locale; variant?: "services" }) {
  const c = requestCopy(locale),
    d = useSiteCopy(locale);
  return (
    <section className={`quotation-strip closing-cta${variant ? ` closing-cta-${variant}` : ""}`}>
      <div className="shell">
        <div>
          <p className="section-label">
            {("Your next step")}
          </p>
          <h2>{d.footerContact}</h2>
          <p>
            {("One idea, one room, or an entire project. Start with a conversation.")}
          </p>
        </div>
        <div className="closing-actions">
          <Link
            className="button button-gold"
            href={`${href(locale, "request")}?entry=direct&type=consultation`}
          >
            {c.consultation}
          </Link>
          <Link className="text-link service-secondary" href={href(locale, "services")}>
            {c.book}
          </Link>
          <Link className="text-link" href={href(locale, "products")}>
            {d.products}
          </Link>
          <Link className="text-link" href={href(locale, "contact")}>
            {d.contact}
          </Link>
        </div>
      </div>
    </section>
  );
}
const catalogArtwork = {
  lighting: <>
    <path data-fill="" d="M12 25h16l8 10H4z" />
    <path d="M8 6h24M20 6v18m-4 16-3 3m7-3v4m4-4 3 3M14 35a6 6 0 0 0 12 0" />
    <path d="M14 25v-1a6 6 0 0 1 12 0v1" />
  </>,
  automation: <>
    <path data-fill="" d="m6 29 14-5 14 5v8l-14 5-14-5z" />
    <path d="m6 29 14 5 14-5M20 34v8m-9-9v2m5-1v2m8 2 4-1" />
    <path d="m6 20 14-12 14 12m-21-1a10 10 0 0 1 14 0m-10 3a4 4 0 0 1 6 0" />
  </>,
  access: <>
    <rect data-fill="" x="9" y="5" width="16" height="38" rx="3" />
    <circle cx="17" cy="20" r="4" />
    <path d="M17 11v1m-3 5a4 4 0 0 1 6 0m-5 6 2-4 2 4m-2 7h16a3 3 0 1 1 0 6H17a3 3 0 1 1 0-6z" />
  </>,
  switches: <>
    <rect data-fill="" x="7" y="8" width="26" height="32" rx="3" />
    <rect x="11" y="12" width="18" height="24" rx="1.5" />
    <path d="M20 17v6m-3-4a4 4 0 1 0 6 0m-8 12h2m6 0h2" />
  </>,
  sensors: <>
    <path data-fill="" d="M8 9h24v13c0 8-5 13-12 13S8 30 8 22z" />
    <path d="M13 22a7 7 0 0 1 14 0v4H13zm-1 17a15 15 0 0 0 16 0m-20 4a22 22 0 0 0 24 0M20 15v1" />
    <path d="M16.5 23h7" />
  </>,
  security: <>
    <path data-fill="" d="m7 13 26 2-1 7c-1 10-7 17-13 17S7 33 7 22z" />
    <path d="m7 13 5-5 20 2 3 5-28-2zm0 10 24 3" />
    <ellipse cx="20" cy="28" rx="6.5" ry="5" transform="rotate(-12 20 28)" />
    <circle cx="20" cy="28" r="2.5" />
  </>,
  audio: <>
    <ellipse data-fill="" cx="20" cy="23" rx="15" ry="12" />
    <ellipse cx="20" cy="24" rx="11.5" ry="8.5" />
    <path d="m6 28 1 6c5 7 21 8 27-1l1-6M14 20h12m-14 4h16m-14 4h12" />
  </>,
  outdoor: <>
    <path data-fill="" d="m9 13 3-6h16l3 6zm3 2h16v11H12z" />
    <path d="M9 15h22m-13 12h4v12h-4zm-3 16h10m-5-4v4M15 8l-1 4m6-4v4m5-4 1 4M5 22l3-2m24 0 3 2M7 28l3-3m20 0 3 3" />
    <path d="M16 20h8" />
  </>,
  "digital-commercial": <>
    <rect data-fill="" x="5" y="8" width="30" height="23" rx="2" />
    <path d="M10 14h9v6h-9zm13 0h7m-7 4h7m-20 8h20M16 31v5m8-5v5m-11 2h14" />
    <path d="m12 17 2 2 4-5m-7 11 4-2 4 2" />
  </>,
} satisfies Partial<Record<CatalogDomainId | "digital-commercial", ReactNode>>;

const catalogImages: Record<string, string> = {
  lighting: "/images/lighting-hero.webp",
  automation: "/images/residential-concept.webp",
  access: "/images/categories/access.webp",
  switches: "/images/categories/switches.webp",
  sensors: "/images/categories/sensors.webp",
  security: "/images/products/cctv/hikvision-ds-2cd2143g2-is.webp",
  audio: "/images/categories/audio.webp",
  outdoor: "/images/categories/outdoor.webp",
  digital: "/images/categories/digital.webp",
  "digital-commercial": "/images/categories/digital.webp",
};
const containCatalogImages = new Set(["security"]);

export function CatalogDomainIcon({ domain }: { domain: string }) {
  const art = Object.hasOwn(catalogArtwork, domain)
    ? catalogArtwork[domain as CatalogDomainId | "digital-commercial"]
    : (
        <>
          <rect x="8" y="10" width="24" height="28" rx="3" />
          <path d="M14 18h12M14 24h12M14 30h8" />
        </>
      );
  return (
    <svg className="storefront-domain-icon" width="40" height="48" viewBox="0 0 40 48"
      fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true" focusable="false">
      {art}
    </svg>
  );
}

const assurances = [
  { icon: "clipboard", title: "Written coverage", description: "Ask for the warranty period, coverage, and any exclusions for your proposed products." },
  { icon: "controls", title: "Installation details", description: "Confirm who will install your equipment and which installation terms apply before work starts." },
  { icon: "shield", title: "After-sales support", description: "Keep your invoice and warranty documents so our team can identify the product and review your request." },
] satisfies { icon: IconName; title: string; description: string }[];

const defaultSpaces: {
  id: string;
  title: string;
  description: string;
  matchCategories: CatalogDomainId[];
  image: string;
}[] = [
  {
    id: "living-lounge",
    title: "Living & Lounge",
    description: "Layered architectural lighting, dimming scenes, and whole-room ambiance.",
    matchCategories: ["lighting"],
    image: "/images/residential-concept.webp",
  },
  {
    id: "kitchen-dining",
    title: "Kitchen & Dining",
    description: "Task illumination, warm pendant control, and smart switch automation.",
    matchCategories: ["switches"],
    image: "/images/hospitality-concept.webp",
  },
  {
    id: "bedroom-suites",
    title: "Bedroom & Private Suites",
    description: "Soft bedside scenes, curtain automation, and occupancy-aware comfort.",
    matchCategories: ["automation"],
    image: "/images/residential-concept.webp",
  },
  {
    id: "office-commercial",
    title: "Office & Commercial",
    description: "Energy-efficient workspace lighting, scheduling, and digital infrastructure.",
    matchCategories: ["audio"],
    image: "/images/hospitality-concept.webp",
  },
  {
    id: "entry-security",
    title: "Entry & Security",
    description: "Smart door locks, access control, and perimeter CCTV surveillance.",
    matchCategories: ["access"],
    image: "/images/categories/access.webp",
  },
  {
    id: "outdoor-facade",
    title: "Outdoor & Facade",
    description: "Weather-rated architectural floodlights, pathway lighting, and exterior monitoring.",
    matchCategories: ["outdoor"],
    image: "/images/categories/outdoor.webp",
  },
];

function resolveSpaceImage(id: string, title: string, spaceId?: string, categoryId?: string) {
  const normalizedTitle = title.trim().toLocaleLowerCase("en");
  const preset = defaultSpaces.find((space) =>
    space.id === id || space.id === spaceId ||
    space.title.toLocaleLowerCase("en") === normalizedTitle ||
    (categoryId ? space.matchCategories.includes(categoryId as CatalogDomainId) : false) ||
    space.matchCategories.includes(id as CatalogDomainId),
  );
  return preset?.image || catalogImages[categoryId ?? ""] || catalogImages[id] || defaultSpaces[0].image;
}

function LocalFallbackImage({ src, fallback, ...props }: Omit<ImageProps, "src" | "onError"> & { src: string; fallback: string }) {
  return <LocalFallbackImageSource key={`${src}:${fallback}`} src={src} fallback={fallback} props={props} />;
}

function LocalFallbackImageSource({ src, fallback, props }: {
  src: string;
  fallback: string;
  props: Omit<ImageProps, "src" | "onError">;
}) {
  const [currentSrc, setCurrentSrc] = useState(src);
  const { alt, ...imageProps } = props;
  return <Image {...imageProps} src={currentSrc} alt={alt} onError={() => setCurrentSrc(fallback)} />;
}

function SectionLink({ href, label }: { href: string; label: string }) {
  return <Link className="storefront-section-link" href={href}>{label}<Icon name="arrow" /></Link>;
}

function HomeListing({ items, empty }: { items: { label: string; href: string }[]; empty: string }) {
  return items.length ? (
    <ul className="storefront-catalog-grid">
      {items.map(item => (
        <li key={item.href} className="storefront-domain-card">
          <Link href={item.href} className="storefront-domain-link">
            <span className="storefront-domain-name"><strong>{item.label}</strong><Icon name="arrow" /></span>
          </Link>
        </li>
      ))}
    </ul>
  ) : <p className="storefront-empty">{empty}</p>;
}

export function HomeContent({ locale }: { locale: Locale }) {
  const site = usePublished();
  const { categories, connected, pages } = site;
  const { domains, projects, partners, products, featured, services, reviews } = homepageCollections(site);
  const home = pages.home?.en?.body;
  const homepage = home?.homepage;
  const sectionSettings = homepage?.sections ?? {};
  const sectionOrder = homepage?.sectionOrder ?? ["spaces","catalogs","services","future","warranty","certificates","projects","partners","reviews"];
  const sectionStyle = (id: typeof sectionOrder[number]) => ({ order: sectionOrder.indexOf(id) < 0 ? 99 : sectionOrder.indexOf(id) + 1 });
  const sectionVisible = (id: typeof sectionOrder[number]) => sectionSettings[id]?.visible !== false;
  const entries = Object.keys(pages).sort().flatMap((slug) => {
    const page = pages[slug]?.en;
    return page?.title.trim() ? [{ slug, ...page }] : [];
  });
  const spacePages = new Map(entries.filter(({ slug }) => slug.startsWith("space-")).map((page) => [page.slug.slice(6), page]));
  const spaceCategory = categories.find(({ id }) => id === "spaces");
  const spaceIds = new Set(spaceCategory?.children?.map(({ id }) => id));
  const productCategoryIds = new Set(flattenCategories(categories.filter(({ id }) => id !== "spaces")).map(({ id }) => id));
  const getSpaceDestination = (id: string, title: string) => {
    const preset = defaultSpaces.find((space) => space.id === id || space.title.toLocaleLowerCase("en") === title.toLocaleLowerCase("en"));
    const categoryId = preset?.matchCategories.find((category) => productCategoryIds.has(category));
    return categoryId
      ? `/products?${new URLSearchParams({ category: categoryId })}`
      : `/products?${new URLSearchParams({ q: preset?.title ?? title })}`;
  };
  const spaces = connected && !home?.hiddenSections.includes("categories") ? flattenCategories(categories).flatMap((category) => {
    const page = spacePages.get(category.id);
    const title = page?.title.trim() || category.name.en.trim();
    if (!title || (!page && !spaceIds.has(category.id))) return [];
    const preset = defaultSpaces.find((space) =>
      space.id === category.id || space.title.toLocaleLowerCase("en") === title.toLocaleLowerCase("en") ||
      space.matchCategories.includes(category.id as CatalogDomainId),
    );
    return [{
      id: category.id,
      title,
      description: page?.seo.description || category.description.en,
      image: page?.body.heroImage || preset?.image || catalogImages[category.id] || defaultSpaces[0].image,
      href: productCategoryIds.has(category.id) ? `/products?${new URLSearchParams({ category: category.id })}` : getSpaceDestination(category.id, title),
      spaceId: preset?.id,
    }];
  }) : [];
  const domainIds = new Set(domains.map((domain) => domain.id));
  const customSpaces = homepage?.spaces;
  const displaySpaces = customSpaces?.length
    ? customSpaces.filter(space=>space.visible&&space.published).sort((a,b)=>a.sortOrder-b.sortOrder).map(space=>({id:space.id,title:space.title,description:space.description,image:space.image||resolveSpaceImage(space.id,space.title,space.id,space.categoryId),href:space.href??(space.categoryId?`/products?${new URLSearchParams({category:space.categoryId})}`:"/products"),spaceId:space.id}))
    : customSpaces?.length === 0 && spaces.length
      ? spaces
      : customSpaces?.length === 0
        ? defaultSpaces.map((space) => ({id:space.id,title:space.title,description:space.description,image:space.image,href:`/products?${new URLSearchParams({q:space.title})}`,spaceId:space.id}))
        : spaces.length
    ? spaces
    : defaultSpaces.map((space) => {
        const matched = space.matchCategories.find((cat) => domainIds.has(cat));
        return {
          id: space.id,
          title: space.title,
          description: space.description,
          image: space.image,
          href: matched ? `/products?${new URLSearchParams({ category: matched })}` : `/products?${new URLSearchParams({ q: space.title })}`,
          spaceId: space.id,
        };
      });
  const visibleSpaces = displaySpaces.slice(0,sectionSettings.spaces?.limit??8);
  const [activeSpace, setActiveSpace] = useState(0);
  const scopeTrack = useRef<HTMLDivElement>(null);
  const moveSpace = (next: number) => {
    const target = (next + visibleSpaces.length) % visibleSpaces.length;
    setActiveSpace(target);
    requestAnimationFrame(() => {
      const track = scopeTrack.current;
      const card = track?.querySelectorAll<HTMLElement>(".storefront-scope-card")[target];
      if (track && card && window.matchMedia("(width < 768px)").matches) {
        track.scrollTo({ left: card.offsetLeft - (track.clientWidth - card.offsetWidth) / 2, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      }
    });
  };
  const future = pages["future-theme"]?.en;
  const warranty = pages.warranty?.en;
  const warrantyPoints = warranty?.body.copy.approachItems;
  const approvedAssurances = Array.isArray(warrantyPoints) ? warrantyPoints.filter((point) => point.trim()).slice(0, 3) : [];
  const warrantyCards = homepage?.warrantyCards ?? assurances.map(({icon,title,description})=>({icon,title,description}));
  const certificates = entries.filter(({ slug }) => slug.startsWith("certificate-"));

  return (
    <main id="main-content" className="storefront-home" data-page-path={href(locale)} lang="en">
      <div style={{order:0}}><Hero /></div>
      {sectionVisible("spaces") && !home?.hiddenSections.includes("categories") && visibleSpaces.length>0 && <section style={sectionStyle("spaces")} className="storefront-section" aria-labelledby="storefront-spaces-title">
        <div className="storefront-wrap">
          <div className="storefront-section-head">
            <div>
              <h2 id="storefront-spaces-title">{sectionSettings.spaces?.heading||"Shop by space"}</h2>
              <p>{sectionSettings.spaces?.subtitle||"Start with the environment you’re designing."}</p>
            </div>
            <SectionLink href={sectionSettings.spaces?.ctaHref||"/products"} label={sectionSettings.spaces?.ctaLabel||"Browse the catalog"} />
          </div>
          {visibleSpaces.length > 0 && <div className="storefront-scope-showcase">
            {visibleSpaces.length > 1 && <div className="storefront-scope-controls">
              <button type="button" aria-label="Previous scope" onClick={() => moveSpace(activeSpace - 1)}><Icon name="chevron" /></button>
              <button type="button" aria-label="Next scope" onClick={() => moveSpace(activeSpace + 1)}><Icon name="chevron" /></button>
            </div>}
            <div className="storefront-scope-track" ref={scopeTrack} onScroll={() => {
              const track = scopeTrack.current;
              if (!track) return;
              const center = track.scrollLeft + track.clientWidth / 2;
              const cards = Array.from(track.querySelectorAll<HTMLElement>(".storefront-scope-card"));
              const closest = cards.reduce((best, card, index) => Math.abs(card.offsetLeft + card.offsetWidth / 2 - center) < Math.abs(cards[best].offsetLeft + cards[best].offsetWidth / 2 - center) ? index : best, 0);
              if (closest !== activeSpace) setActiveSpace(closest);
            }}>
              {visibleSpaces.map(({ id, title, description, image, href: spaceHref, spaceId }, index) => {
                const offset = (index - activeSpace + visibleSpaces.length) % visibleSpaces.length;
                const signedOffset = offset > visibleSpaces.length / 2 ? offset - visibleSpaces.length : offset;
                const spaceFallback = resolveSpaceImage(id, title, spaceId);
                const spaceImage = image || spaceFallback;
                return <Link key={id} href={spaceHref}
                  className={`storefront-scope-card${index === activeSpace ? " is-active" : ""}`}
                  data-offset={signedOffset} aria-current={index === activeSpace ? "true" : undefined}>
                  <span className="storefront-scope-image" data-space={spaceId ?? id}>
                    <LocalFallbackImage fill src={spaceImage} fallback={spaceFallback} alt="" sizes="(max-width: 767px) 80vw, 34vw" />
                  </span>
                  <span className="storefront-scope-copy"><strong>{title}</strong>{description && <span>{description}</span>}
                    <span className="storefront-space-cta">Explore space <Icon name="arrow" /></span></span>
                </Link>;
              })}
            </div>
            {visibleSpaces.length > 1 && <div className="storefront-scope-dots" aria-label="Choose a scope">
              {visibleSpaces.map((space, index) => <button type="button" key={space.id} aria-label={`Show ${space.title}`} aria-current={index === activeSpace ? "true" : undefined} onClick={() => moveSpace(index)} />)}
            </div>}
          </div>}
        </div>
      </section>}

      {sectionVisible("catalogs") && domains.length>0 && <section style={sectionStyle("catalogs")} className="storefront-section storefront-catalogs" aria-labelledby="storefront-catalogs-title">
        <div className="storefront-wrap">
          <div className="storefront-section-head">
            <div>
              <h2 id="storefront-catalogs-title">{sectionSettings.catalogs?.heading||"Top catalogs"}</h2>
              <p>{sectionSettings.catalogs?.subtitle||"Browse by product category and request a quotation for your project."}</p>
            </div>
            <SectionLink href={sectionSettings.catalogs?.ctaHref||"/products"} label={sectionSettings.catalogs?.ctaLabel||"View all products"} />
          </div>
          {domains.length ? (
            <ul className="storefront-catalog-grid storefront-top-catalog-grid">
              {domains.slice(0,sectionSettings.catalogs?.limit??8).map(({ id, name, href, image }) => {
                const categoryFallback = catalogImages[id] || catalogImages.automation;
                const categoryImage = image || categoryFallback;
                const imageMode = containCatalogImages.has(id) ? "contain" : "cover";
                return <li className="storefront-domain-card" key={id}>
                  <Link className="storefront-domain-link" href={href}>
                    <span className="storefront-domain-art" data-domain={id} data-image-mode={imageMode}>
                      <LocalFallbackImage className="storefront-domain-photo" src={categoryImage} fallback={categoryFallback} alt="" fill sizes="(max-width: 767px) 100vw, (max-width: 1023px) 33vw, 25vw" />
                    </span>
                    <span className="storefront-domain-name"><strong>{name}</strong><Icon name="arrow" /></span>
                  </Link>
                </li>;
              })}
            </ul>
          ) : null}
          {domains.length > 0 && !products.length && (
            <p className="storefront-catalog-note">No products are currently published.</p>
          )}
          {featured.length > 0 && (
            <div className="mt-8">
              <h3 className="mb-4 text-2xl">Featured products</h3>
              <HomeListing items={featured.slice(0, 4).map(product => ({
                label: product.name.en,
                href: `/products?${new URLSearchParams({ product: product.slug })}`,
              }))} empty="No featured products are currently published." />
            </div>
          )}
        </div>
      </section>}

      {!home?.hiddenSections.includes("services") && sectionVisible("services") && services.length>0 && (
        <section style={sectionStyle("services")} className="storefront-section" aria-labelledby="storefront-services-title">
          <div className="storefront-wrap">
            {services.length ? (
              <AutoScrollStrip label="Services" className="storefront-hscroll-services" boundedControls header={
                <div className="storefront-section-head">
                  <div>
                    <h2 id="storefront-services-title">{sectionSettings.services?.heading||"Services"}</h2>
                    <p>{sectionSettings.services?.subtitle||"Architectural planning, smart integration, and technical support."}</p>
                  </div>
                  <SectionLink href={sectionSettings.services?.ctaHref||"/services"} label={sectionSettings.services?.ctaLabel||"View all services"} />
                </div>
              }>
                <ul className="storefront-service-grid storefront-hscroll-list">
                  {services.slice(0,sectionSettings.services?.limit??8).map((service) => {
                    const description = service.description.en.trim();
                    const imageSrc = service.image?.src?.trim();
                    const fallbackImage = /cctv|security|camera/i.test(service.slug)
                      ? "/images/services/cctv-installation.svg"
                      : /light/i.test(service.slug)
                        ? "/images/services/lighting-design.svg"
                        : /smart|automation|connected/i.test(service.slug)
                          ? "/images/services/connected-spaces.svg"
                          : "/images/services/project-support.svg";
                    return (
                      <li key={service.slug} className="storefront-service-card storefront-hscroll-item">
                        <Link href={href("en", `services/${service.slug}`)} className="storefront-service-link">
                          <div className="storefront-service-visual">
                            <Image src={imageSrc || fallbackImage} alt="" fill sizes="(max-width: 767px) 88vw, 30vw" />
                          </div>
                          <div className="storefront-service-copy">
                            <h3>{service.name.en}</h3>
                            {description && <p className="storefront-service-desc">{description}</p>}
                            <span className="storefront-service-cta">
                              Explore service <Icon name="arrow" />
                            </span>
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </AutoScrollStrip>
            ) : <>
              <div className="storefront-section-head">
                <div>
                  <h2 id="storefront-services-title">Services</h2>
                  <p>Architectural planning, smart integration, and technical support.</p>
                </div>
                <SectionLink href="/services" label="View all services" />
              </div>
              <p className="storefront-empty">No services are currently published.</p>
            </>}
          </div>
        </section>
      )}

      {sectionVisible("future") && <section style={sectionStyle("future")} className="storefront-future" aria-labelledby="storefront-future-title">
        <div className="storefront-wrap storefront-future-grid" data-has-image={Boolean(future?.body.heroImage)}>
          <div className="storefront-future-copy">
            <h2 id="storefront-future-title">{homepage?.futureTheme?.heading || future?.title || "Our future theme"}</h2>
            <p>{homepage?.futureTheme?.body || future?.seo.description || "We see architectural lighting and smart controls as part of the same design. The aim is a space that feels right at different times of day, with lighting that’s easy to adjust as the way you use it changes."}</p>
            {homepage?.futureTheme?.cta&&<SectionLink href={homepage.futureTheme.cta.href} label={homepage.futureTheme.cta.label}/>}
          </div>
          {future?.body.heroImage && <div className="storefront-future-visual" aria-hidden="true">
            <Image src={future.body.heroImage} fill alt="" sizes="(max-width: 760px) 100vw, 50vw" />
          </div>}
        </div>
      </section>}

      {sectionVisible("warranty") && <section style={sectionStyle("warranty")} className="storefront-section storefront-warranty" aria-labelledby="storefront-warranty-title">
        <div className="storefront-wrap">
          <div className="storefront-section-head">
            <div>
              <h2 id="storefront-warranty-title">{sectionSettings.warranty?.heading||warranty?.title || "Warranty & support"}</h2>
              <p>{sectionSettings.warranty?.subtitle||warranty?.seo.description || "Coverage depends on the product and the written terms supplied with it."}</p>
            </div>
            <SectionLink href={sectionSettings.warranty?.ctaHref||"/info/return-policy"} label={sectionSettings.warranty?.ctaLabel||"Read the return policy"} />
          </div>
          <ul className="storefront-assurances">
            {homepage?.warrantyCards ? warrantyCards.map(({icon,title,description},index)=>(<li key={index}><span className="storefront-assurance-icon"><Icon name={icon}/></span><h3>{title}</h3><p>{description}</p></li>)) : approvedAssurances.length ? approvedAssurances.map((point, index) => (
              <li key={index}><span className="storefront-assurance-icon"><Icon name={assurances[index]?.icon ?? "shield"} /></span><h3>{assurances[index]?.title ?? "Support guidance"}</h3><p>{point}</p></li>
            )) : assurances.map(({ icon, title, description }) => (
              <li key={title}><span className="storefront-assurance-icon"><Icon name={icon} /></span><h3>{title}</h3><p>{description}</p></li>
            ))}
          </ul>
        </div>
      </section>}

      {sectionVisible("certificates") && certificates.length>0 && <section style={sectionStyle("certificates")} className="storefront-section storefront-certificates-section" aria-labelledby="storefront-certificates-title">
        <div className="storefront-wrap">
          {certificates.length ? (
            <AutoScrollStrip label="Certificates and accreditations" dragToScroll className={`storefront-hscroll-certificates${certificates.length === 1 ? " is-single" : ""}`}
              header={<div className="storefront-section-head"><div><h2 id="storefront-certificates-title">{sectionSettings.certificates?.heading||"Certificates & accreditations"}</h2><p>{sectionSettings.certificates?.subtitle||"Quality standards, partner authorizations, and safety compliance."}</p></div><SectionLink href={sectionSettings.certificates?.ctaHref||"/info/certificate"} label={sectionSettings.certificates?.ctaLabel||"View credentials"} /></div>}>
              <ul className="storefront-certificates storefront-hscroll-list">
                {certificates.slice(0,sectionSettings.certificates?.limit??8).map(({ slug, title, body, seo }) => {
                  const cert = body.certificate;
                  const certImage = cert?.image || body.heroImage;
                  const issuer = cert?.issuer?.trim();
                  const yearOrCode = cert?.yearOrCode?.trim();
                  const description = (cert?.description ?? seo.description ?? "").trim();
                  return (
                    <li key={slug} className="storefront-certificate-card storefront-hscroll-item">
                      {certImage ? (
                        <a className="storefront-certificate-image" href={certImage} aria-label={`View certificate: ${title}`}>
                          <Image src={certImage} fill alt="" sizes="(max-width: 760px) 100vw, 320px" />
                        </a>
                      ) : (
                        <div className="storefront-certificate-emblem" aria-hidden="true">
                          <span className="storefront-certificate-seal">
                            <Icon name="shield" />
                          </span>
                          {yearOrCode && <span className="storefront-certificate-code">{yearOrCode}</span>}
                        </div>
                      )}
                      <div className="storefront-certificate-body">
                        {certImage && yearOrCode && <span className="storefront-certificate-code">{yearOrCode}</span>}
                        <h3>{title}</h3>
                        {issuer && <p className="storefront-certificate-issuer">Issued by {issuer}</p>}
                        {description && <p className="storefront-certificate-desc">{description}</p>}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </AutoScrollStrip>
          ) : null}
        </div>
      </section>}

      {!home?.hiddenSections.includes("projects") && sectionVisible("projects") && projects.length>0 && (
        <section style={sectionStyle("projects")} className="storefront-section storefront-home-projects" aria-labelledby="storefront-projects-title">
          <div className="storefront-wrap">
            <div className="storefront-section-head">
              <div>
                <h2 id="storefront-projects-title">{sectionSettings.projects?.heading||"Our Works"}</h2>
                <p>{sectionSettings.projects?.subtitle||"Completed smart home, lighting, and security installations."}</p>
              </div>
              <SectionLink href={sectionSettings.projects?.ctaHref||"/projects"} label={sectionSettings.projects?.ctaLabel||"View all projects"} />
            </div>
            {projects.length ? (
              <div className="storefront-project-grid">
              {projects.slice(0, sectionSettings.projects?.limit??6).map(project => {
                  const category = project.category.en.trim();
                  const badge = category || (project.contentKind === "completed-project" ? "Completed project" : "Design concept");
                  const location = project.location?.en?.trim();
                  const client = project.client?.en?.trim();
                  const description = project.description.en.trim();
                  const coverSrc = project.cover?.src?.trim();
                  return (
                    <article key={project.slug} className="storefront-project-card">
                      <Link href={href("en", `projects/${project.slug}`)} className="storefront-project-link">
                        <div className="storefront-project-media">
                          {coverSrc ? (
                            <Image
                              src={coverSrc}
                              alt={project.cover.alt.en || project.name.en}
                              fill
                              sizes="(max-width: 767px) 100vw, (max-width: 1199px) 50vw, 33vw"
                            />
                          ) : (
                            <div className="storefront-project-fallback" aria-hidden="true">
                              <span className="storefront-project-fallback-icon">
                                <Icon name="architecture" />
                              </span>
                            </div>
                          )}
                          {badge && <span className="storefront-project-badge">{badge}</span>}
                        </div>
                        <div className="storefront-project-body">
                          {(location || client) && (
                            <div className="storefront-project-meta">
                              {location && <span>{location}</span>}
                              {client && <span>{client}</span>}
                            </div>
                          )}
                          <h3>{project.name.en}</h3>
                          {description && <p className="storefront-project-desc">{description}</p>}
                          <span className="storefront-project-cta">
                            View project <Icon name="arrow" />
                          </span>
                        </div>
                      </Link>
                    </article>
                  );
                })}
              </div>
            ) : <p className="storefront-empty">No completed projects are currently published.</p>}
          </div>
        </section>
      )}

      {!home?.hiddenSections.includes("trust") && sectionVisible("partners") && partners.length>0 && (
        <section style={sectionStyle("partners")} className="storefront-section storefront-partners" aria-labelledby="storefront-partners-title">
          <div className="storefront-wrap">
            {partners.length ? (
              <AutoScrollStrip label="Our partners" className="storefront-hscroll-clients" dragToScroll
                header={<div className="storefront-section-head"><div><h2 id="storefront-partners-title">{sectionSettings.partners?.heading||"Our Partners"}</h2><p>{sectionSettings.partners?.subtitle||"Trusted teams and organizations we work alongside."}</p></div><SectionLink href={sectionSettings.partners?.ctaHref||`${href(locale,"our-works")}?view=partners#partners`} label={sectionSettings.partners?.ctaLabel||"View all partners"} /></div>}>
                <ul className="storefront-client-grid storefront-hscroll-list">
                  {partners.slice(0,sectionSettings.partners?.limit??8).map(({ slug, title, image, details }) => (
                    <li key={slug} className="storefront-client-card storefront-hscroll-item">
                      <div className="storefront-client-logo">
                        {image ? (
                          <Image src={image} fill alt="" sizes="160px" />
                        ) : (
                          <span className="storefront-client-initials" aria-hidden="true">
                            {reviewInitials(title)}
                          </span>
                        )}
                      </div>
                      <div className="storefront-client-meta storefront-partner-meta">
                        <strong>{title}</strong>
                        <span className="storefront-partner-kind">Partner</span>
                        {details&&<p className="storefront-client-desc">{details}</p>}
                      </div>
                    </li>
                  ))}
                </ul>
              </AutoScrollStrip>
            ) : <><div className="storefront-section-head"><div><h2 id="storefront-partners-title">Our Partners</h2><p>Trusted teams and organizations we work alongside.</p></div><SectionLink href={`${href(locale,"our-works")}?view=partners#partners`} label="View all partners" /></div><p className="storefront-empty">No partner profiles are currently published.</p></>}
          </div>
        </section>
      )}

      {!home?.hiddenSections.includes("reviews") && sectionVisible("reviews") && reviews.length>0 && (
        <section style={sectionStyle("reviews")} className="storefront-section storefront-reviews" aria-labelledby="storefront-reviews-title">
          <div className="storefront-wrap">
            {reviews.length ? (
              <AutoScrollStrip label="Customer reviews" className="storefront-hscroll-reviews" dragToScroll
                header={<div className="storefront-section-head"><div><h2 id="storefront-reviews-title">{sectionSettings.reviews?.heading||"Customer reviews"}</h2>{sectionSettings.reviews?.subtitle&&<p>{sectionSettings.reviews.subtitle}</p>}</div>{sectionSettings.reviews?.ctaHref&&<SectionLink href={sectionSettings.reviews.ctaHref} label={sectionSettings.reviews.ctaLabel||"Read all reviews"}/>}</div>}>
                <div className="storefront-review-grid storefront-hscroll-list">
                  {reviews.slice(0,sectionSettings.reviews?.limit??8).map(({ id, quote, name, context, rating, photo }) => {
                    const stars = clampReviewRating(rating);
                    const roleOrLocation = context?.trim();
                    return (
                      <figure key={id} className="storefront-review-card storefront-hscroll-item">
                        <div className="storefront-review-body">
                          <div className="storefront-review-top">
                            <div className="storefront-review-rating" role="img" aria-label={`Rated ${stars} out of 5 stars`}>
                              {[1, 2, 3, 4, 5].map(star => (
                                <svg
                                  key={star}
                                  viewBox="0 0 20 20"
                                  aria-hidden="true"
                                  className={star <= stars ? "storefront-review-star is-filled" : "storefront-review-star"}
                                >
                                  <path d="m10 2.2 2.38 4.83 5.33.77-3.85 3.76.91 5.31L10 14.36l-4.77 2.51.91-5.31L2.29 7.8l5.33-.77L10 2.2Z" />
                                </svg>
                              ))}
                            </div>
                            <span className="storefront-review-verified">Verified</span>
                          </div>
                          <blockquote className="storefront-review-quote">
                            <p>{quote.en}</p>
                          </blockquote>
                        </div>
                        <figcaption className="storefront-review-author">
                          <span className="storefront-review-avatar" aria-hidden="true">
                            {photo?<Image src={photo} alt="" width={40} height={40}/>:reviewInitials(name)}
                          </span>
                          <div className="storefront-review-meta">
                            <strong>{name}</strong>
                            {roleOrLocation && <span>{roleOrLocation}</span>}
                          </div>
                        </figcaption>
                      </figure>
                    );
                  })}
                </div>
              </AutoScrollStrip>
            ) : <><div className="storefront-section-head"><h2 id="storefront-reviews-title">Customer reviews</h2></div><p className="storefront-empty">No verified customer reviews are currently published.</p></>}
          </div>
        </section>
      )}
    </main>
  );
}
