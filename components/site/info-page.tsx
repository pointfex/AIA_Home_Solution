import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { href, type Locale } from "@/lib/i18n";
import { infoContactLabel, infoDocument, infoNavigation } from "@/lib/info-content";
import { infoGroups, infoPath, type InfoPageKey } from "@/lib/info-routes";
import { publishedSite } from "@/lib/server/published";
import { InfoImage, InfoSections } from "./info-document";
import { ReviewPreview } from "./review-preview";
import "./info-page.css";

export async function infoMetadata(locale: Locale, page: InfoPageKey): Promise<Metadata> {
  const { pages, company } = await publishedSite();
  const { seo, title, intro, image } = infoDocument(pages, page, locale);
  const path = infoPath(page);
  const description = seo.description?.trim() || intro;
  return {
    metadataBase: new URL("https://aiagroupbd.com"),
    title: seo.title?.trim() || title,
    description,
    alternates: {
      canonical: href(locale, path),
      languages: { en: href("en", path), bn: href("bn", path) },
    },
    openGraph: {
      title: seo.title?.trim() || title,
      description,
      locale: locale === "bn" ? "bn_BD" : "en_BD",
      siteName: company.name,
      ...(image && { images: [image.src] }),
    },
  };
}

export async function InfoPage({ locale, page }: { locale: Locale; page: InfoPageKey }) {
  const { pages } = await publishedSite();
  const { title, intro, image, sections, contactLabel = infoContactLabel[locale] } = infoDocument(pages, page, locale);
  const navigation = infoNavigation(pages, locale);
  const path = infoPath(page);
  const bangla = locale === "bn";
  const policy = infoGroups.policies.some(slug => slug === page);
  const sectionLinks = policy ? sections.flatMap(({ heading }, index) => heading ? [{ heading, id: `info-section-${index + 1}` }] : []) : [];
  return (
    <main id="main-content" className="info-page" data-page-path={href(locale, path)} data-info-page={page} lang={locale}>
      <div className="storefront-wrap">
        <nav className="info-context" aria-label={bangla ? "তথ্যপাতার নেভিগেশন" : "Information navigation"}>
          {page !== "info" && <Link className="info-back" href={navigation.href}><Icon name="chevron" />{navigation.label}</Link>}
          <Link className="info-language" href={href(bangla ? "en" : "bn", path)}
            hrefLang={bangla ? "en" : "bn"} lang={bangla ? "en" : "bn"}><Icon name="globe" />{bangla ? "English" : "বাংলা"}</Link>
        </nav>
        <header className="info-hero" data-enter data-image={Boolean(image)}>
          <div>
            <h1>{title}</h1>
            {intro && <p>{intro}</p>}
          </div>
          {image && <InfoImage image={image} primary />}
        </header>
        {page === "info" ? (
          <>
            <InfoSections page={page} sections={sections} locale={locale} />
            <div className="info-directory">
              {navigation.groups.map(group => (
                <section className="info-directory-group" key={group.id} aria-labelledby={`info-group-${group.id}`}>
                  <h2 id={`info-group-${group.id}`}>{group.label}</h2>
                  <ul>
                    {group.links.map(item => {
                      const { summary } = infoDocument(pages, item.slug, locale);
                      return <li key={item.slug}>
                        <Link href={item.href}>
                          <span className="info-entry-icon"><Icon name={item.icon} /></span>
                          <div><h3>{item.label}</h3>{summary && <p>{summary}</p>}</div>
                          <Icon className="info-entry-arrow" name="arrow" />
                        </Link>
                      </li>;
                    })}
                  </ul>
                </section>
              ))}
            </div>
          </>
        ) : (
          <article className="info-article">
            <div className={sectionLinks.length > 1 ? "info-policy-layout" : undefined}>
              {sectionLinks.length > 1 && (
                <nav className="info-jump" aria-labelledby="info-jump-title">
                  <h2 id="info-jump-title">{bangla ? "এই পাতায়" : "On this page"}</h2>
                  <ul>
                    {sectionLinks.map(({ heading, id }) => (
                      <li key={id}><a href={`#${id}`}><Icon name="down" />{heading}</a></li>
                    ))}
                  </ul>
                </nav>
              )}
              <InfoSections page={page} sections={sections} locale={locale} />
            </div>
            {page === "about" && <ReviewPreview locale={locale} />}
            <nav className="info-related" aria-label={bangla ? "সংশ্লিষ্ট তথ্য" : "Related information"}>
              {navigation.groups.find(group => group.id === (policy ? "policies" : "company"))?.links
                .filter(item => item.slug !== page)
                .map(item => <Link key={item.slug} href={item.href}>{item.label}<Icon name="arrow" /></Link>)}
              {contactLabel && <Link href={href(locale, "contact")}>{contactLabel}<Icon name="arrow" /></Link>}
            </nav>
          </article>
        )}
      </div>
    </main>
  );
}
