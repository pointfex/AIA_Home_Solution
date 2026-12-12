"use client";
import {usePublished,useSiteCopy} from "./published-provider";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { href, type Locale } from "@/lib/i18n";
import { BrandedLoading } from "./branded-loading";
import { Catalog } from "./catalog";
import { MediaGallery } from "./media-gallery";
import CareerApplication from './career-application';
import { ServiceCatalog } from "./service-catalog";

import { flattenCategories } from "@/lib/category-tree";
import { CartPage } from "./cart-page";
import { RequestFlow } from "./request-flow";
import { requestCopy } from "@/lib/request-copy";
import { ClosingCTA } from "./home-content";
import { ServiceActions } from "./service-actions";

import { ContactDetails, SocialLinks } from "./contact-details";
import { ContactInquiryForm } from "./contact-inquiry-form";
import { RelatedProducts } from "./related-products";



function PageIntro({
  title,
  description,
  label,
}: {
  title: string;
  description?: string;
  label?: string;
}) {
  return (
    <div className="page-intro">
      {label && <p className="section-label">{label}</p>}
      <h1>{title}</h1>
      {description && <p>{description}</p>}
    </div>
  );
}
function PageSubnav({
  label,
  items,
  current,
}: {
  label: string;
  items: { label: string; href: string; active?: boolean }[];
  current?: string;
}) {
  return (
    <nav className="page-subnav" aria-label={label}>
      {items.map((item) => {
        const isCurrent = item.active ?? (current ? item.href === current : false);
        return (
          <Link
            key={item.href + item.label}
            href={item.href}
            aria-current={isCurrent ? "page" : undefined}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
function QuotationCTA({ locale }: { locale: Locale }) {
  return <ClosingCTA locale={locale} />;
}
function ProjectCards({ locale }: { locale: Locale }) {
  const {portfolio}=usePublished();
  const d = useSiteCopy(locale);
  return (
    <div className="project-grid">
      {portfolio
        .filter((p) => p.status === "published")
        .map((project) => (
          <article className="project-card" key={project.slug}>
            <Link href={href(locale, `projects/${project.slug}`)}>
              <div className="project-image">
                <Image
                  src={project.cover.src}
                  alt={project.cover.alt[locale]}
                  fill
                  sizes="(max-width: 767px) 100vw, 50vw"
                />
                <span>
                  {project.contentKind === "completed-project"
                    ? d.verifiedProjects
                    : d.conceptProject}
                </span>
              </div>
              <div className="project-caption">
                <p>{project.category[locale]}</p>
                <h3>{project.name[locale]}</h3>
                <span className="text-link">{d.viewDetails}</span>
              </div>
            </Link>
          </article>
        ))}
    </div>
  );
}
function PageContent({
  locale,
  segments,
}: {
  locale: Locale;
  segments: string[];
}) {
  const {categories,jobs,portfolio,products:productConcepts,services:publicServices,pages,connected}=usePublished();
  const allCategories=flattenCategories(categories);
  const d = useSiteCopy(locale),
    [page, slug] = segments;
  if (page === "cart") return <CartPage locale={locale} />;
  if (page === "request")
    return (
      <section className="section-space">
        <div className="shell request-shell">
          <PageIntro title={requestCopy(locale).consultation} />
          <Suspense fallback={<BrandedLoading locale={locale} compact />}>
            <RequestFlow locale={locale} />
          </Suspense>
        </div>
      </section>
    );
  if (page === "products" && !slug) {
    const publishedProducts = productConcepts.filter((p) => p.status === "published");
    const productCopy = pages.products?.[locale]?.body.copy;
    const rawPageSize = typeof productCopy?.productsPerPage === "string" ? Number(productCopy.productsPerPage) : NaN;
    const adminSearchPlaceholder = typeof productCopy?.searchPlaceholder === "string" ? productCopy.searchPlaceholder : undefined;
    const adminTitle = typeof productCopy?.title === "string" ? productCopy.title : d.featured;
    const adminIntro = typeof productCopy?.catalogIntro === "string" && productCopy.catalogIntro.trim() ? productCopy.catalogIntro : undefined;
    const showNotice = publishedProducts.some((p) => p.contentKind === "concept") || typeof productCopy?.catalogNotice === "string";
    return (
      <section className="section-space catalog-section">
        <div className="shell">
          <PageIntro
            title={adminTitle}
            description={adminIntro}
          />
          {showNotice && <p className="notice">{typeof productCopy?.catalogNotice === "string" ? productCopy.catalogNotice : d.catalogNotice}</p>}
          <Suspense fallback={<BrandedLoading locale={locale} compact />}>
            <Catalog
              locale={locale}
              products={publishedProducts}
              categories={categories}
              pageSize={Number.isFinite(rawPageSize) ? rawPageSize : 6}
              searchPlaceholder={adminSearchPlaceholder}
            />
          </Suspense>
        </div>
      </section>
    );
  }
  if (page === "services" && !slug)
    return (
      <>
        <section className="section-space">
          <div className="shell">
            <PageSubnav
              label="Services navigation"
              current={href(locale, "services")}
              items={[
                { label: d.allServices, href: href(locale, "services") },
                {
                  label: requestCopy(locale).book,
                  href: `${href(locale, "request")}?entry=service&type=service`,
                },
                ...categories.slice(0, 4).map((c) => ({
                  label: c.name[locale],
                  href: `${href(locale, "services")}?${new URLSearchParams({ category: c.id })}`,
                })),
              ]}
            />
            <PageIntro
              label={d.services}
              title={d.servicesTitle}
              description={d.servicesIntro}
            />
            <Suspense fallback={<BrandedLoading locale={locale} compact />}>
              <ServiceCatalog
                locale={locale}
                services={publicServices.filter(
                  (s) => s.status === "published",
                )}
                categories={categories}
              />
            </Suspense>
          </div>
        </section>
        <QuotationCTA locale={locale} />
      </>
    );
  if (page === "services") {
    const service = publicServices.find(
      (s) => s.slug === slug && s.status === "published",
    );
    if (!service) return null;
    return (
      <section className="section-space">
        <div className="shell">
          <PageSubnav
            label="Services navigation"
            items={[
              { label: d.allServices, href: href(locale, "services") },
              {
                label: service.name[locale],
                href: href(locale, `services/${service.slug}`),
                active: true,
              },
              {
                label: requestCopy(locale).book,
                href: `${href(locale, "request")}?${new URLSearchParams({
                  entry: "service",
                  service: service.slug,
                  type: "service",
                })}`,
              },
            ]}
          />
          <Link className="text-link back-link" href={href(locale, "services")}>
            {d.allServices}
          </Link>
          <div className="detail-layout">
            <div className="editorial-image">
              <Image
                src={service.image.src}
                alt={service.image.alt[locale]}
                fill
                sizes="(max-width: 767px) 100vw, 50vw"
              />
              <span className="image-caption">{d.conceptVisual}</span>
            </div>
            <div>
              <PageIntro
                label={d.services}
                title={service.name[locale]}
                description={service.description[locale]}
              />
              <h2 className="subheading">{d.serviceScope}</h2>
              <ul className="scope-list">
                {service.scope.map((item) => (
                  <li key={item.en}>{item[locale]}</li>
                ))}
              </ul>
              <p className="content-note">{d.servicesIntro}</p>
              <ServiceActions locale={locale} id={service.slug} />
            </div>
          </div>
          <RelatedProducts locale={locale} areas={service.areas} />
        </div>
      </section>
    );
  }
  if (page === "our-works") {
    const partners = Object.entries(pages)
      .filter(([key]) => key.startsWith("partner-"))
      .flatMap(([key, entry]) => {
        const localized = entry[locale] || entry.en;
        return localized ? [{ slug: key, ...localized }] : [];
      });
    const publishedProjects = portfolio.filter((p) => p.status === "published");
    return (
      <section className="section-space">
        <div className="shell">
          <PageSubnav
            label="Our works navigation"
            current={href(locale, "our-works")}
            items={[
              { label: "Overview", href: href(locale, "our-works") },
              { label: "Clients", href: `${href(locale, "our-works")}#clients` },
              { label: d.projects, href: href(locale, "projects") },
            ]}
          />
          <PageIntro
            label="Our Works"
            title={d.projectsTitle}
            description={
              publishedProjects.length ? d.projectsPortfolioIntro : d.projectsIntro
            }
          />
          <div id="clients" className="works-section">
            <h2 className="subheading">Clients &amp; partners</h2>
            {partners.length ? (
              <ul className="storefront-partner-list">
                {partners.map((partner) => (
                  <li key={partner.slug}>
                    {partner.body.heroImage && (
                      <span>
                        <Image
                          src={partner.body.heroImage}
                          fill
                          alt=""
                          sizes="150px"
                        />
                      </span>
                    )}
                    {partner.title}
                  </li>
                ))}
              </ul>
            ) : (
              <div className="empty-state compact">
                <p>No client or partner profiles are currently published.</p>
              </div>
            )}
          </div>
          <div id="projects" className="works-section">
            <h2 className="subheading">{d.verifiedProjects}</h2>
            {publishedProjects.length ? (
              <ProjectCards locale={locale} />
            ) : (
              <div className="empty-state compact">
                <p>{d.projectsEmpty}</p>
              </div>
            )}
          </div>
        </div>
      </section>
    );
  }
  if (page === "projects" && !slug) {
    const hasPublishedProjects = portfolio.some(
      (project) => project.status === "published",
    );
    return (
      <section className="section-space">
        <div className="shell">
          <PageSubnav
            label="Our works navigation"
            current={href(locale, "projects")}
            items={[
              { label: "Overview", href: href(locale, "our-works") },
              { label: "Clients", href: `${href(locale, "our-works")}#clients` },
              { label: d.projects, href: href(locale, "projects") },
            ]}
          />
          <PageIntro
            label={d.projects}
            title={d.projectsTitle}
            description={
              hasPublishedProjects ? d.projectsPortfolioIntro : d.projectsIntro
            }
          />
          {!hasPublishedProjects && (
            <div className="empty-state compact">
              <h2 className="subheading">{d.verifiedProjects}</h2>
              <p>{d.projectsEmpty}</p>
            </div>
          )}
          <ProjectCards locale={locale} />
        </div>
      </section>
    );
  }
  if (page === "projects") {
    const project = portfolio.find(
      (p) => p.slug === slug && p.status === "published",
    );
    if (!project) return null;
    return (
      <section className="section-space">
        <div className="shell">
          <PageSubnav
            label="Our works navigation"
            items={[
              { label: "Overview", href: href(locale, "our-works") },
              { label: "Clients", href: `${href(locale, "our-works")}#clients` },
              { label: d.projects, href: href(locale, "projects") },
              {
                label: project.name[locale],
                href: href(locale, `projects/${project.slug}`),
                active: true,
              },
            ]}
          />
          <Link className="text-link back-link" href={href(locale, "projects")}>
            {d.backProjects}
          </Link>
          <PageIntro
            label={project.category[locale]}
            title={project.name[locale]}
            description={project.description[locale]}
          />
          {project.contentKind !== "completed-project" && (
            <p className="notice">{d.projectNotice}</p>
          )}
          <MediaGallery images={project.gallery} locale={locale} />
          <div className="project-information">
            <div>
              <h2 className="subheading">Client</h2>
              <p>{project.client?.[locale] || d.notAssigned}</p>
            </div>
            <div>
              <h2 className="subheading">{d.location}</h2>
              <p>{project.location?.[locale] || d.notAssigned}</p>
            </div>
            <div>
              <h2 className="subheading">{d.scope}</h2>
              {project.scope?.length ? (
                <ul className="scope-list">
                  {project.scope.map((item, index) => (
                    <li key={`${item.en}-${index}`}>{item[locale]}</li>
                  ))}
                </ul>
              ) : (
                <p>{d.notAssigned}</p>
              )}
            </div>
            <div>
              <h2 className="subheading">Deliverables</h2>
              {project.deliverables?.length ? (
                <ul className="scope-list">
                  {project.deliverables.map((item, index) => (
                    <li key={`${item.en}-${index}`}>{item[locale]}</li>
                  ))}
                </ul>
              ) : (
                <p>{d.notAssigned}</p>
              )}
            </div>
            <div>
              <h2 className="subheading">{d.related}</h2>
              <div className="related-links">
                {project.areas.flatMap((id) => {
                  const category = allCategories.find((item) => item.id === id);
                  return category ? (
                    <Link className="text-link" key={id}
                      href={`${href(locale, "products")}?${new URLSearchParams({ category: id })}`}>
                      {category.name[locale]}
                    </Link>
                  ) : [];
                })}
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  }
  if (page === "careers" && !slug) {
    const openJobs = jobs.filter((job) => job.status === "published");
    const bn = locale === "bn";
    return (
      <section className="section-space">
        <div className="shell">
          <PageSubnav
            label="Careers navigation"
            current={href(locale, "careers")}
            items={[
              { label: d.vacancies, href: href(locale, "careers") },
              { label: d.about, href: href(locale, "info/about") },
              { label: d.contact, href: href(locale, "contact") },
            ]}
          />
          <PageIntro
            label={d.careers}
            title={d.careersTitle}
            description={d.careersIntro}
          />
          <div className="empty-state">
            <h2>{d.vacancies}</h2>
            {openJobs.length ? (
              <div className="career-list">
                {openJobs.map((job) => (
                  <article className="career-list-item" key={job.slug}>
                    <div>
                      <h3>
                        <Link className="text-link" href={href(locale, `careers/${job.slug}`)}>
                          {job.title[locale]}
                        </Link>
                      </h3>
                      <p>{[job.team[locale], job.location[locale]].filter(Boolean).join(" · ")}</p>
                    </div>
                    {job.applicationsOpen ? (
                      <Link className="button button-gold" href={`${href(locale, `careers/${job.slug}`)}#apply`}>
                        {bn ? "এখনই আবেদন করুন" : "Apply now"}
                      </Link>
                    ) : (
                      <span className="career-list-closed">{bn ? "আবেদন বন্ধ" : "Applications closed"}</span>
                    )}
                  </article>
                ))}
              </div>
            ) : (
              <>
                <h3>{d.noJobs}</h3>
                <p>{d.noJobsDetail}</p>
              </>
            )}
          </div>
        </div>
      </section>
    );
  }
  if(page==='careers'&&slug!=='preview'){
    const job=jobs.find(j=>j.slug===slug&&j.status==='published');
    return job?<section className="section-space"><div className="shell narrow">
      <PageSubnav
        label="Careers navigation"
        items={[
          { label: d.vacancies, href: href(locale, "careers") },
          { label: job.title[locale], href: href(locale, `careers/${job.slug}`), active: true },
        ]}
      />
      <PageIntro label={d.careers} title={job.title[locale]} description={job.description[locale]}/>
      <p>{job.team[locale]} · {job.location[locale]}</p>
      {job.applicationsOpen&&<div className="career-apply-cta"><a className="button button-gold" href="#apply">{locale==='bn'?'এখনই আবেদন করুন':'Apply now'}</a><p className="content-note">{locale==='bn'?'শুধু PDF আকারে CV (সর্বোচ্চ ২ MB) যুক্ত করতে হবে।':'Attach your CV as a PDF (maximum 2 MB).'}</p></div>}
      <h2 className="subheading">{d.responsibilities}</h2>
      <ul>{job.responsibilities.map((r,i)=><li key={i}>{r[locale]}</li>)}</ul>
      <h2 className="subheading">{d.requirements}</h2>
      <ul>{job.requirements.map((r,i)=><li key={i}>{r[locale]}</li>)}</ul>
      {job.applicationsOpen?<CareerApplication slug={job.slug} locale={locale}/>:<p className="content-note">{locale==='bn'?'আবেদন বন্ধ।':'Applications are closed.'}</p>}
    </div></section>:null;
  }
  if (page === "careers")
    return (
      <section className="section-space">
        <div className="shell narrow">
          <PageIntro
            label={d.jobPreview}
            title={d.jobTemplate}
            description={d.jobPreviewNote}
          />
          <div className="notice">{d.jobTeam}</div>
          <h2 className="subheading">{d.responsibilities}</h2>
          <p>{d.jobResponsibilities}</p>
          <h2 className="subheading">{d.requirements}</h2>
          <p>{d.jobRequirements}</p>
          <button
            className="button button-gold"
            disabled
            aria-describedby="application-status"
          >
            {d.applicationUnavailable}
          </button>
          <p className="content-note" id="application-status">
            {d.noJobsDetail}
          </p>
        </div>
      </section>
    );
  return (
    <section className="section-space">
      <div className="shell">
        <div className="contact-overview">
          <div>
            <PageIntro
              label={d.contact}
              title={d.contactTitle}
              description={d.contactIntro}
            />
            <p className="contact-region-note">{d.contactRegion}</p>
            <ContactDetails locale={locale} showMap />
          </div>
          <Suspense fallback={<BrandedLoading locale={locale} compact />}>
            <ContactInquiryForm locale={locale} />
          </Suspense>
        </div>
        <div className="contact-entry-grid">
          {[
            ["consultation", requestCopy(locale).consultation],
            ["quotation", d.quotation],
            [
              "office",
              locale === "bn"
                ? "অফিসে সাক্ষাতের অনুরোধ"
                : "Request an office visit",
            ],
            [
              "assessment",
              locale === "bn"
                ? "সাইট পরিদর্শনের অনুরোধ"
                : "Request a site assessment",
            ],
          ].map(([type, label]) => (
            <Link
              key={type}
              href={`${href(locale, "request")}?entry=direct&type=${type}`}
            >
              {label}
              <span aria-hidden="true">↗</span>
            </Link>
          ))}
          <Link href={href(locale, "services")}>
            {requestCopy(locale).book}
            <span aria-hidden="true">↗</span>
          </Link>
        </div>
        <div className="contact-faq">
          <h2>{locale === "bn" ? "অনুরোধ সম্পর্কে" : "About your request"}</h2>
          <details>
            <summary>
              {locale === "bn"
                ? "যোগাযোগ বা পরামর্শের জন্য পণ্য বাছতে হবে?"
                : "Do I need to select a product first?"}
            </summary>
            <p>
              {locale === "bn"
                ? "না। উপরের ফর্ম থেকে সরাসরি সাধারণ বার্তা পাঠাতে পারেন বা পরামর্শের অনুরোধ প্রস্তুত করতে পারেন।"
                : "No. You can send a general message directly using the form above or prepare a general consultation request."}
            </p>
          </details>
          <details>
            <summary>
              {locale === "bn"
                ? "পছন্দের সময় কি নিশ্চিত বুকিং?"
                : "Is my preferred time a confirmed booking?"}
            </summary>
            <p>{requestCopy(locale).scheduleNote}</p>
          </details>
          <details>
            <summary>
              {locale === "bn"
                ? "বার্তা পাঠালে কি সরাসরি AIA টিম পাবে?"
                : "Who receives my contact inquiry?"}
            </summary>
            <p>
              {locale === "bn"
                ? connected
                  ? "হ্যাঁ। আপনার পাঠানো বার্তা সরাসরি AIA-এর অ্যাডমিন ও স্টাফ ইনবক্সে পৌঁছে যায় এবং একটি রেফারেন্স নম্বর দেওয়া হয়।"
                  : "অনলাইনে বার্তা পাঠানো এখনো চালু হয়নি। সরাসরি ফোন, WhatsApp বা ইমেইলে যোগাযোগ করুন।"
                : connected
                  ? "Yes. Submitting the form sends your message directly to the AIA Admin & Staff inbox and returns a reference number."
                  : "Online submission is currently unavailable. Please contact AIA directly by phone, WhatsApp, or email."}
            </p>
          </details>
        </div>
        <SocialLinks locale={locale} />
      </div>
    </section>
  );
}
export function PublicPage({
  locale,
  segments,
}: {
  locale: Locale;
  segments: string[];
}) {
  return (
    <>
      <main id="main-content" data-page-path={href(locale, segments.join("/"))}>
        <PageContent locale={locale} segments={segments} />
      </main>
    </>
  );
}
