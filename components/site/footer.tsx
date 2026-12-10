"use client";

import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { publishedCatalogDomains } from "@/lib/catalog-taxonomy";
import { homepagePresentation, officeMapLinks, phoneHref, storefrontOffice } from "@/lib/storefront-content";
import { Brand } from "./brand";
import { CatalogDomainIcon } from "./home-content";
import { SocialLinks } from "./contact-details";
import { usePublished } from "./published-provider";

const siteLinks = [
  { label: "Home", href: "/en" },
  { label: "Products", href: "/en/products" },
  { label: "Services", href: "/en/services" },
  { label: "Our Works", href: "/en/projects" },
  { label: "Career", href: "/en/careers" },
  { label: "Contact Us", href: "/en/contact" },
];

const policyLinks = [
  { label: "About Us", href: "/en/about" },
  { label: "Terms & Conditions", href: "/en/terms" },
  { label: "Privacy Policy", href: "/en/privacy" },
  { label: "Return Policy", href: "/en/return-policy" },
];

const quoteUrl = "/en/request?entry=direct&type=quotation";

export function Footer() {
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
              {policyLinks.map(({ label, href }) => <Link key={href} href={href}>{label}</Link>)}
            </nav>
            <div>
              <h2>Office</h2>
              {footerAddressSummary && <p>{footerAddressSummary}</p>}
              <address className="storefront-footer-contact">
                {address && <p><Icon name="pin" /><span>{address}</span></p>}
                {tel && <a href={tel}>{phone}</a>}
                {email && <a href={`mailto:${email}`}>{email}</a>}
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
          )) : <li><Link href="/en/products" aria-label="Browse the catalog" title="Browse the catalog"><CatalogDomainIcon domain="catalog" /></Link></li>}
        </ul>
      </nav>
    </footer>
  );
}
