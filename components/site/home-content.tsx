"use client";

/** @jsxRuntime classic */
/** @jsx React.createElement */

import * as React from "react";
import type { ReactNode } from "react";
import Image from "next/image";
import NextLink from "next/link";
import { Icon, type IconName } from "@/components/ui/icon";
import { flattenCategories } from "@/lib/category-tree";
import { type CatalogDomainId } from "@/lib/catalog-taxonomy";
import { href, type Locale } from "@/lib/i18n";
import { requestCopy } from "@/lib/request-copy";
import { homepageCollections } from "@/lib/storefront-content";
import { Hero } from "./hero";
import { usePublished, useSiteCopy } from "./published-provider";

function Link(props: React.ComponentProps<typeof NextLink>) {
  return React.createElement(NextLink, props);
}

export function ClosingCTA({ locale }: { locale: Locale }) {
  const c = requestCopy(locale),
    d = useSiteCopy(locale);
  return React.createElement(
    "section",
    { className: "quotation-strip closing-cta" },
    React.createElement(
      "div",
      { className: "shell" },
      React.createElement(
        "div",
        null,
        React.createElement(
          "p",
          { className: "section-label" },
          locale === "bn" ? "আপনার পরবর্তী পদক্ষেপ" : "Your next step",
        ),
        React.createElement("h2", null, d.footerContact),
        React.createElement(
          "p",
          null,
          locale === "bn"
            ? "একটি ভাবনা, একটি ঘর, অথবা পুরো প্রকল্প—আলোচনা দিয়ে শুরু করুন।"
            : "One idea, one room, or an entire project. Start with a conversation.",
        ),
      ),
      React.createElement(
        "div",
        { className: "closing-actions" },
        React.createElement(
          Link,
          {
            className: "button button-gold",
            href: `${href(locale, "request")}?entry=direct&type=consultation`,
          },
          c.consultation,
        ),
        React.createElement(
          Link,
          { className: "text-link", href: href(locale, "services") },
          c.book,
        ),
        React.createElement(
          Link,
          { className: "text-link", href: href(locale, "products") },
          d.products,
        ),
        React.createElement(
          Link,
          { className: "text-link", href: href(locale, "contact") },
          d.contact,
        ),
      ),
    ),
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
} satisfies Record<CatalogDomainId, ReactNode>;

export function CatalogDomainIcon({ domain }: { domain: string }) {
  const art = Object.hasOwn(catalogArtwork, domain)
    ? catalogArtwork[domain as CatalogDomainId]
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
  const d = useSiteCopy(locale);
  const { categories, connected, pages } = site;
  const { domains, projects, partners, products, featured, services, reviews } = homepageCollections(site, locale);
  const home = pages.home?.en?.body;
  const entries = Object.keys(pages).sort().flatMap((slug) => {
    const page = pages[slug]?.en;
    return page?.title.trim() ? [{ slug, ...page }] : [];
  });
  const spacePages = new Map(entries.filter(({ slug }) => slug.startsWith("space-")).map((page) => [page.slug.slice(6), page]));
  const spaceCategory = categories.find((category: { id: string }) => category.id === "spaces");
  const spaceIds = new Set(spaceCategory?.children?.map(({ id }: { id: string }) => id));
  const spaces = connected && !home?.hiddenSections.includes("categories") ? flattenCategories(categories).flatMap((category) => {
    const page = spacePages.get(category.id);
    const title = page?.title.trim() || category.name.en.trim();
    if (!title || (!page && !spaceIds.has(category.id))) return [];
    return [{
      id: category.id,
      title,
      description: page?.seo.description || category.description.en,
      image: page?.body.heroImage,
    }];
  }) : [];
  const future = pages["future-theme"]?.en;
  const warranty = pages.warranty?.en;
  const warrantyPoints = warranty?.body.copy.approachItems;
  const approvedAssurances = Array.isArray(warrantyPoints) ? warrantyPoints.filter((point) => point.trim()) : [];
  const certificates = entries.filter(({ slug }) => slug.startsWith("certificate-"));

  return (
    <main id="main-content" className="storefront-home" data-page-path={href(locale)} lang="en">
      <Hero />
      <section className="storefront-section" aria-labelledby="storefront-spaces-title">
        <div className="storefront-wrap">
          <div className="storefront-section-head">
            <div>
              <h2 id="storefront-spaces-title">Shop by space</h2>
              <p>Start with the environment you’re designing.</p>
            </div>
            <SectionLink href="/en/products" label="Browse the catalog" />
          </div>
          {spaces.length ? (
            <ul className="storefront-spaces">
              {spaces.map(({ id, title, description, image }) => (
                <li key={id}>
                  <Link href={`/en/products?${new URLSearchParams({ category: id })}`}>
                    {image && <Image fill src={image} alt="" sizes="(max-width: 600px) 100vw, (max-width: 1023px) 50vw, 25vw" />}
                    <span className="storefront-space-copy">
                      <strong>{title}</strong>
                      {description && <span>{description}</span>}
                      <Icon name="diagonal" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className="storefront-empty">Space collections will appear here when they’re published.</p>}
        </div>
      </section>

      <section className="storefront-section storefront-catalogs" aria-labelledby="storefront-catalogs-title">
        <div className="storefront-wrap">
          <div className="storefront-section-head">
            <div>
              <h2 id="storefront-catalogs-title">Top catalogs</h2>
              <p>Browse by product category and request a quotation for your project.</p>
            </div>
            <SectionLink href="/en/products" label="View all products" />
          </div>
          {domains.length ? (
            <ul className="storefront-catalog-grid">
              {domains.map(({ id, name, href, children }) => (
                <li className="storefront-domain-card" key={id}>
                  <Link className="storefront-domain-link" href={href}>
                    <span className="storefront-domain-art"><CatalogDomainIcon domain={id} /></span>
                    <span className="storefront-domain-name"><strong>{name}</strong><Icon name="arrow" /></span>
                  </Link>
                  {children.length > 0 && (
                    <details className="storefront-domain-branches">
                      <summary>
                        <span>
                          Subcategories <span className="storefront-domain-count">{children.length}</span>
                        </span>
                        <Icon name="chevron" />
                      </summary>
                      <ul>
                        {children.map((child) => (
                          <li key={child.id}>
                            <Link href={child.href}>
                              {child.name}
                              {child.description && <small>{child.description}</small>}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </li>
              ))}
            </ul>
          ) : <p className="storefront-empty">No catalog categories are currently published.</p>}
          {domains.length > 0 && !products.length && (
            <p className="storefront-catalog-note">No products are currently published.</p>
          )}
          {featured.length > 0 && (
            <div className="mt-8">
              <h3 className="mb-4 text-2xl">Featured products</h3>
              <HomeListing items={featured.slice(0, 4).map(product => ({
                label: product.name.en,
                href: `/en/products?${new URLSearchParams({ product: product.slug })}`,
              }))} empty="No featured products are currently published." />
            </div>
          )}
        </div>
      </section>

      {!home?.hiddenSections.includes("services") && (
        <section className="storefront-section" aria-labelledby="storefront-services-title">
          <div className="storefront-wrap">
            <div className="storefront-section-head">
              <h2 id="storefront-services-title">Services</h2>
              <SectionLink href="/en/services" label="View all services" />
            </div>
            <HomeListing items={services.slice(0, 4).map(service => ({
              label: service.name.en, href: href("en", `services/${service.slug}`),
            }))} empty="No services are currently published." />
          </div>
        </section>
      )}

      <section className="storefront-future" aria-labelledby="storefront-future-title">
        <div className="storefront-wrap storefront-future-grid">
          <div className="storefront-future-copy">
            <h2 id="storefront-future-title">{future?.title || "Our future theme"}</h2>
            <p>{future?.seo.description || "We see architectural lighting and smart controls as part of the same design. The aim is a space that feels right at different times of day, with lighting that’s easy to adjust as the way you use it changes."}</p>
          </div>
          <div className="storefront-future-visual" aria-hidden="true">
            {future?.body.heroImage && <Image src={future.body.heroImage} fill alt="" sizes="(max-width: 760px) 100vw, 50vw" />}
          </div>
        </div>
      </section>

      <section className="storefront-section storefront-warranty" aria-labelledby="storefront-warranty-title">
        <div className="storefront-wrap">
          <div className="storefront-section-head">
            <div>
              <h2 id="storefront-warranty-title">{warranty?.title || "Warranty & support"}</h2>
              <p>{warranty?.seo.description || "Coverage depends on the product and the written terms supplied with it."}</p>
            </div>
            <SectionLink href="/en/info/return-policy" label="Read the return policy" />
          </div>
          <ul className="storefront-assurances">
            {approvedAssurances.length ? approvedAssurances.map((point, index) => (
              <li key={index}><Icon name="shield" /><p>{point}</p></li>
            )) : assurances.map(({ icon, title, description }) => (
              <li key={title}><Icon name={icon} /><h3>{title}</h3><p>{description}</p></li>
            ))}
          </ul>
        </div>
      </section>

      <section className="storefront-section" aria-labelledby="storefront-certificates-title">
        <div className="storefront-wrap">
          <div className="storefront-section-head"><h2 id="storefront-certificates-title">Certificates</h2></div>
          {certificates.length ? (
            <ul className="storefront-certificates">
              {certificates.map(({ slug, title, body, seo }) => (
                <li key={slug}>
                  {body.heroImage ? (
                    <a className="storefront-certificate-image" href={body.heroImage} aria-label={`View certificate: ${title}`}>
                      <Image src={body.heroImage} fill alt="" sizes="(max-width: 760px) 100vw, 300px" />
                    </a>
                  ) : <Icon name="file" />}
                  <h3>{title}</h3>
                  {seo.description && <p>{seo.description}</p>}
                </li>
              ))}
            </ul>
          ) : <p className="storefront-empty">No certificates are currently published.</p>}
        </div>
      </section>

      {!home?.hiddenSections.includes("projects") && (
        <section className="storefront-section" aria-labelledby="storefront-projects-title">
          <div className="storefront-wrap">
            <div className="storefront-section-head">
              <h2 id="storefront-projects-title">Projects</h2>
              <SectionLink href="/en/projects" label="View all projects" />
            </div>
            <HomeListing items={projects.slice(0, 4).map(project => ({
              label: project.name.en, href: href("en", `projects/${project.slug}`),
            }))} empty="No projects are currently published." />
          </div>
        </section>
      )}

      {!home?.hiddenSections.includes("trust") && (
        <section className="storefront-section storefront-partners" aria-labelledby="storefront-partners-title">
          <div className="storefront-wrap">
            <div className="storefront-section-head"><h2 id="storefront-partners-title">Clients &amp; partners</h2></div>
            {partners.length ? (
              <ul className="storefront-partner-list">
                {partners.map(({ slug, title, body }) => (
                  <li key={slug}>
                    {body.heroImage && <span><Image src={body.heroImage} fill alt="" sizes="150px" /></span>}
                    {title}
                  </li>
                ))}
              </ul>
            ) : <p className="storefront-empty">No client or partner profiles are currently published.</p>}
          </div>
        </section>
      )}

      {!home?.hiddenSections.includes("reviews") && (
        <section className="storefront-section storefront-reviews" aria-labelledby="storefront-reviews-title">
          <div className="storefront-wrap">
            <div className="storefront-section-head"><h2 id="storefront-reviews-title">{d.reviewsTitle}</h2></div>
            {reviews.length ? (
              <div className="storefront-review-grid">
                {reviews.map(({ id, quote, name, companyName, rating }) => (
                  <figure key={id}>
                    <blockquote>{quote[locale] || quote.en}</blockquote>
                    <figcaption><strong>{name}</strong>{companyName && <span>{companyName}</span>}<span aria-label={`${d.rating}: ${rating}/5`}>{rating}/5</span></figcaption>
                  </figure>
                ))}
              </div>
            ) : <p className="storefront-empty">No verified client reviews are currently published.</p>}
          </div>
        </section>
      )}
    </main>
  );
}
