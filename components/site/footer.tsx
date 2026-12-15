"use client";

import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { publishedCatalogDomains } from "@/lib/catalog-taxonomy";
import type { InfoNavigation } from "@/lib/info-content";
import { homepagePresentation, officeMapLinks, phoneHref, storefrontOffice } from "@/lib/storefront-content";
import { Brand } from "./brand";
import { CatalogDomainIcon } from "./home-content";
import { SocialLinks } from "./contact-details";
import { usePublished } from "./published-provider";

const siteLinks = [
  { label: "Home", href: "/" },
  { label: "Products", href: "/products" },
  { label: "Services", href: "/services" },
  { label: "Our Works", href: "/our-works" },
  { label: "Career", href: "/careers" },
  { label: "Contact Us", href: "/contact" },
];

const policySlugs = [
  { slug: "about", href: "/about" },
  { slug: "terms", href: "/terms" },
  { slug: "privacy", href: "/privacy" },
  { slug: "return-policy", href: "/return-policy" },
] as const;

const quoteUrl = "/request?entry=direct&type=quotation";

export function Footer({ info }: { info: InfoNavigation }) {
  const site = usePublished();
  const { company, categories } = site;
  const office = storefrontOffice(site, "en");
  const { address, phone, email, whatsapp } = office;
  const hasSocialLinks = Object.values(company.socialLinks).some(Boolean) || company.social.some(({ url }) => url) || whatsapp;
  const { footerTagline, footerCopyright, footerAddressSummary } = homepagePresentation(site);
  const { directions, embed, hasLocation } = officeMapLinks(office);
  const tel = phoneHref(phone);
  const domains = publishedCatalogDomains(categories);

  return (
    <footer className="storefront-footer" lang="en">
      <div className="storefront-footer-body">
        <div className="storefront-wrap">
          <div className="storefront-footer-grid">
            <div>
              <div className="storefront-footer-brand" data-custom={company.logos.footer.dark.src === company.logos.footer.light.src}>
                <Brand locale="en" placement="footer" appearance="dark" />
              </div>
              {footerTagline && <p className="storefront-footer-summary">{footerTagline}</p>}
              {hasSocialLinks && <SocialLinks locale="en" />}
            </div>
            <nav aria-labelledby="footer-explore">
              <h2 id="footer-explore">Explore</h2>
              {siteLinks.map(({ label, href }) => <Link key={href} href={href}>{label}</Link>)}
            </nav>
            <nav aria-labelledby="footer-information">
              <h2 id="footer-information">Company & policies</h2>
              {policySlugs.map(({ slug, href }) => (
                <Link key={href} href={href}>{info.groups.flatMap(group => group.links).find(link => link.slug === slug)?.label}</Link>
              ))}
            </nav>
            <div>
              <h2>Office</h2>
              {footerAddressSummary && <p>{footerAddressSummary}</p>}
              <address className="storefront-footer-contact">
                {address && <p><Icon name="pin" /><span>{address}</span></p>}
                {tel && <a href={tel}><Icon name="phone" /><span>{phone}</span></a>}
                {email && <a href={`mailto:${email}`}><Icon name="mail" /><span>{email}</span></a>}
              </address>
              {hasLocation && (
                <>
                  <iframe className="storefront-footer-map" src={embed} title="Google Maps — office"
                    loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
                  <a className="storefront-footer-map-link" href={directions} target="_blank" rel="noopener noreferrer">
                    Open in Google Maps <Icon name="diagonal" />
                  </a>
                </>
              )}
              <Link className="storefront-footer-cta" href={quoteUrl}>Request Quotation <Icon name="arrow" /></Link>
            </div>
          </div>
          {footerCopyright && <p className="storefront-footer-copyright">{footerCopyright}</p>}
        </div>
      </div>
      <nav className="storefront-after-footer" aria-label="Lighting and catalogs">
        <ul className="storefront-wrap">
          {domains.length ? domains.map(({ id, name, href }) => (
            <li key={id}><Link href={href} aria-label={name} title={name}><CatalogDomainIcon domain={id} /></Link></li>
          )) : <li><Link href="/products" aria-label="Browse the catalog" title="Browse the catalog"><CatalogDomainIcon domain="catalog" /></Link></li>}
        </ul>
        <p className="storefront-after-footer-name">{company.name}</p>
      </nav>
    </footer>
  );
}
