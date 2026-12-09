"use client";

import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { publishedCatalogDomains } from "@/lib/catalog-taxonomy";
import { companySettings } from "@/lib/business/company-settings";
import { Brand } from "./brand";
import { CatalogDomainIcon } from "./home-content";
import { SocialLinks } from "./contact-details";
import { usePublished, useSiteCopy } from "./published-provider";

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
  const { company, connected, categories } = usePublished();
  const { address, email, phone, whatsapp } = company.contact;
  const hasSocialLinks = Object.values(company.socialLinks).some(Boolean) || company.social.some(({ url }) => url) || whatsapp;
  const copy = useSiteCopy("en");
  const office = address?.en.trim() || companySettings.contact.address.en;
  const directions = `https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query: office })}`;
  const map = `https://maps.google.com/maps?${new URLSearchParams({ q: office, output: "embed" })}`;
  const domains = connected ? publishedCatalogDomains(categories) : [];

  return (
    <footer className="storefront-footer" lang="en">
      <div className="storefront-footer-body">
        <div className="storefront-wrap">
          <div className="storefront-footer-grid">
            <div>
              <div className="storefront-footer-brand" data-custom={company.logos.footer.dark.src === company.logos.footer.light.src}>
                <Brand locale="en" placement="footer" appearance="dark" />
              </div>
              <p className="storefront-footer-summary">{copy.footerCopy}</p>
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
              <h2>Dhaka office</h2>
              <address className="storefront-footer-contact">
                <p><Icon name="pin" /><span>{office}</span></p>
                {phone && <a href={`tel:${phone}`}>{phone}</a>}
                {email && <a href={`mailto:${email}`}>{email}</a>}
              </address>
              <iframe className="storefront-footer-map" src={map} title="Google Maps — Dhaka office"
                loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
              <a className="storefront-footer-map-link" href={directions} target="_blank" rel="noopener noreferrer">
                Open in Google Maps <Icon name="diagonal" />
              </a>
              <Link className="storefront-footer-cta" href={quoteUrl}>Request Quotation <Icon name="arrow" /></Link>
            </div>
          </div>
          <p className="storefront-footer-copyright">© 2026 AI Home Solution BD Limited</p>
        </div>
      </div>
      <nav className="storefront-after-footer" aria-label="Lighting and catalogs">
        <ul className="storefront-wrap">
          {domains.length ? domains.map(({ id, name, href }) => (
            <li key={id}><Link href={href}><CatalogDomainIcon domain={id} /> <span>{name}</span></Link></li>
          )) : <li><Link href="/en/products">Browse the catalog</Link></li>}
        </ul>
      </nav>
    </footer>
  );
}
