import { company } from "@/lib/public-content";
import { infoNavigation } from "@/lib/info-content";
import { officeMapLinks, storefrontOffice } from "@/lib/storefront-content";
import { publishedSite } from "@/lib/server/published";
import { Header } from "@/components/site/header";
import { Footer } from "@/components/site/footer";

// A shared frame keeps navigation, logo images and cart subscription mounted
// while public route content streams. The unified login keeps its own design.
export default async function PublicLayout({ children }: {
  children: React.ReactNode;
}) {
  const lang = "en";
  const site = await publishedSite();
  const info = infoNavigation(site.pages, lang);
  const office = storefrontOffice(site, lang);
  const { directions, hasLocation } = officeMapLinks(office);
  const business = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: site.company.name || company.name,
    url: "https://aiagroupbd.com",
    ...(office.email ? { email: office.email } : {}),
    ...(office.phone ? { telephone: office.phone } : {}),
    ...(office.address
      ? {
          address: {
            "@type": "PostalAddress",
            streetAddress: office.address,
            addressLocality: "Dhaka",
            postalCode: "1229",
            addressCountry: "BD",
          },
        }
      : {}),
    ...(hasLocation ? { hasMap: directions } : {}),
  };
  return <div className="public-storefront"><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(business).replaceAll("<", "\\u003c") }} /><Header info={info} />{children}<Footer /></div>;
}
