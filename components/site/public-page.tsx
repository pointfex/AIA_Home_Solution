"use client";
import {usePublished,useSiteCopy} from "./published-provider";
import Image from "@/components/ui/image";
import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { href, type Locale } from "@/lib/i18n";
import { formatCareerDate, jobApplicationWindow } from "@/lib/careers-schedule";
import { BrandedLoading } from "./branded-loading";
import { Catalog } from "./catalog";
import { MediaGallery } from "./media-gallery";
import {CareerApplication} from './career-application';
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
import { organizationProfileType } from "@/lib/business/organization-profiles";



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
  return <ClosingCTA locale={locale} variant="services" />;
}
function clientInitials(name: string) {
  const parts = name.trim().replace(/[^\p{L}\p{N}\s]+/gu, " ").split(/\s+/).filter(Boolean);
  if (!parts.length) return "CL";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

type PublicOrganization = { slug: string; title: string; details: string; subtitle: string; role: string; website: string; photoUrl: string };

function OrganizationCards({ entries, type }: { entries: PublicOrganization[]; type: "client" | "partner" }) {
  if (!entries.length) return <div className="empty-state compact"><p>No published {type} profiles yet.</p></div>;
  return (
    <ul className={`storefront-client-grid storefront-client-grid-${type}`}>
      {entries.map((entry) => (
        <li key={entry.slug} className={`storefront-client-card storefront-client-card-${type}`}>
          <div className={`storefront-client-logo storefront-client-media-${type}`}>
            {entry.photoUrl ? <Image src={entry.photoUrl} fill alt="" sizes="160px" /> : (
              <span className="storefront-client-initials" aria-hidden="true">{clientInitials(entry.title)}</span>
            )}
          </div>
          <div className="storefront-client-meta">
            <strong>{entry.title}</strong>
            {(entry.subtitle || entry.role) && <span>{[entry.subtitle, entry.role].filter(Boolean).join(" · ")}</span>}
            {entry.details && <p className="storefront-client-desc">{entry.details}</p>}
            {entry.website && <a href={entry.website} target="_blank" rel="noreferrer">Visit website</a>}
          </div>
        </li>
      ))}
    </ul>
  );
}

function OurWorksView({ locale }: { locale: Locale }) {
  const { portfolio, pages } = usePublished();
  const d = useSiteCopy(locale);
  const searchParams = useSearchParams();
  const viewParam = searchParams.get("view");
  const [hashView, setHashView] = useState<string>("");

  useEffect(() => {
    const syncHash = () => setHashView(window.location.hash.replace(/^#/, ""));
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, []);

  const activeView: "overview" | "clients" | "partners" | "projects" =
    viewParam === "clients" || (!viewParam && hashView === "clients")
      ? "clients"
      : viewParam === "partners" || (!viewParam && hashView === "partners")
        ? "partners"
      : viewParam === "projects" || (!viewParam && hashView === "projects")
        ? "projects"
        : "overview";

  const organizations = Object.entries(pages).flatMap(([key, entry]) => {
      const localized = entry[locale] || entry.en;
      if (!localized) return [];
      const profile = localized.body.organizationProfile;
      const type = organizationProfileType(key, profile?.type);
      if (!type) return [];
      return [{ slug: key, title: localized.title, type, details: profile?.details || localized.seo.description || "", subtitle: profile?.subtitle || "", role: profile?.role || "", website: profile?.website || "", photoUrl: profile?.photoUrl || localized.body.heroImage || "" }];
    });
  const clients = organizations.filter((entry) => entry.type === "client");
  const partners = organizations.filter((entry) => entry.type === "partner");
  const publishedProjects = portfolio.filter((p) => p.status === "published");
  const base = href(locale, "our-works");

  return (
    <section className="section-space storefront-our-works-page">
      <div className="shell">
        <PageSubnav
          label="Our works navigation"
          items={[
            { label: "Overview", href: `${base}?view=overview#overview`, active: activeView === "overview" },
            { label: d.projects, href: `${base}?view=projects#projects`, active: activeView === "projects" },
            { label: "Clients", href: `${base}?view=clients#clients`, active: activeView === "clients" },
            { label: "Partners", href: `${base}?view=partners#partners`, active: activeView === "partners" },
          ]}
        />
        <div id="overview">
          <PageIntro
            label="Our Works"
            title={activeView === "overview" ? "Our Works" : activeView === "projects" ? "Projects" : activeView === "clients" ? "Our Clients" : "Our Partners"}
            description={activeView === "clients" ? "Organizations and residences we have worked with."
              : activeView === "partners" ? "Trusted teams and organizations we work alongside."
                : activeView === "projects" ? (publishedProjects.length ? d.projectsPortfolioIntro : d.projectsIntro)
                  : "Explore completed projects, client relationships, and our trusted partners."}
          />
        </div>
        {(activeView === "overview" || activeView === "clients") && (
          <div id="clients" className="works-section">
            <h2 className="subheading">Our Clients</h2>
            <OrganizationCards entries={clients} type="client" />
          </div>
        )}
        {(activeView === "overview" || activeView === "partners") && (
          <div id="partners" className="works-section">
            <h2 className="subheading">Our Partners</h2>
            <OrganizationCards entries={partners} type="partner" />
          </div>
        )}
        {(activeView === "overview" || activeView === "projects") && (
          <div id="projects" className="works-section">
            <h2 className="subheading">Projects</h2>
            {publishedProjects.length ? (
              <ProjectCards locale={locale} />
            ) : (
              <div className="empty-state compact">
                <p>{d.projectsEmpty}</p>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

function ProjectCards({ locale }: { locale: Locale }) {
  const {portfolio}=usePublished();
  const d = useSiteCopy(locale);
  return (
    <div className="storefront-project-grid">
      {portfolio
        .filter((p) => p.status === "published")
        .map((project) => {
          const category = project.category[locale]?.trim();
          const location = project.location?.[locale]?.trim();
          const client = project.client?.[locale]?.trim();
          const description = project.description[locale]?.trim();
          const badge =
            category ||
            (project.contentKind === "completed-project"
              ? d.verifiedProjects
              : d.conceptProject);
          const coverSrc = project.cover?.src?.trim();
          return (
            <article className="storefront-project-card" key={project.slug}>
              <Link href={href(locale, `projects/${project.slug}`)} className="storefront-project-link">
                <div className="storefront-project-media">
                  {coverSrc ? (
                    <Image
                      src={coverSrc}
                      alt={project.cover.alt[locale] || project.name[locale]}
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
                  <span className="storefront-project-badge">{badge}</span>
                </div>
                <div className="storefront-project-body">
                  {(location || client) && (
                    <div className="storefront-project-meta">
                      {location && <span>{location}</span>}
                      {client && <span>{client}</span>}
                    </div>
                  )}
                  <h3>{project.name[locale]}</h3>
                  {description && <p className="storefront-project-desc">{description}</p>}
                  <span className="storefront-project-cta">{d.viewDetails} <Icon name="arrow" /></span>
                </div>
              </Link>
            </article>
          );
        })}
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
  const [applyJob, setApplyJob] = useState<{
    slug: string;
    title: string;
    meta?: string;
    deadline?: string;
  } | null>(null);
  if (page === "cart") return <CartPage locale={locale} />;
  if (page === "request")
    return (
      <section className="section-space request-section">
        <div className="shell request-shell">
          <PageIntro
            label={d.contact}
            title={requestCopy(locale).consultation}
            description="Confirm your selections, share your contact details, and choose how our team should follow up."
          />
          <Suspense fallback={<BrandedLoading compact />}>
            <RequestFlow locale={locale} />
          </Suspense>
        </div>
      </section>
    );
  if (page === "products" && !slug) {
    const publishedProducts = productConcepts.filter((p) => p.status === "published");
    const productCopy = pages.products?.[locale]?.body.copy;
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
          <Suspense fallback={<BrandedLoading compact />}>
            <Catalog
              locale={locale}
              products={publishedProducts}
              categories={categories}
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
        <section className="section-space storefront-services-page">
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
            <Suspense fallback={<BrandedLoading compact />}>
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
              {service.image?.src ? (
                <>
                  <Image
                    src={service.image.src}
                    alt={service.image.alt[locale] || service.name[locale]}
                    fill
                    loading="eager"
                    sizes="(max-width: 767px) 100vw, 50vw"
                  />
                  <span className="image-caption">{d.conceptVisual}</span>
                </>
              ) : (
                <div className="storefront-project-fallback" aria-hidden="true">
                  <span className="storefront-project-fallback-icon">
                    <Icon name="controls" />
                  </span>
                </div>
              )}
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
    return (
      <Suspense fallback={<BrandedLoading compact />}>
        <OurWorksView locale={locale} />
      </Suspense>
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
              { label: "Clients", href: `${href(locale, "our-works")}?view=clients#clients` },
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
          {hasPublishedProjects ? (
            <ProjectCards locale={locale} />
          ) : (
            <div className="empty-state compact">
              <h2 className="subheading">{d.verifiedProjects}</h2>
              <p>{d.projectsEmpty}</p>
            </div>
          )}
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
              { label: "Clients", href: `${href(locale, "our-works")}?view=clients#clients` },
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
          <MediaGallery
            images={project.gallery?.length ? project.gallery : project.cover?.src ? [project.cover] : []}
            locale={locale}
          />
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
          {openJobs.length ? (
            <div className="storefront-career-grid">
              {openJobs.map((job) => {
                const title = job.title[locale];
                const team = job.team[locale]?.trim();
                const location = job.location[locale]?.trim();
                const description = job.description[locale]?.trim();
                const win = jobApplicationWindow(job);
                const meta = [team, location].filter(Boolean).join(" · ");
                const deadlineText = job.closingDate
                  ? win.isPastDeadline
                    ? `Closed on ${formatCareerDate(job.closingDate)}`
                    : `Deadline: ${formatCareerDate(job.closingDate)}`
                  : job.startDate && win.isBeforeStart
                    ? `Opens ${formatCareerDate(job.startDate)}`
                    : "";
                return (
                  <article key={job.slug} className="storefront-career-card">
                    <div className="storefront-career-card-top">
                      <div className="storefront-career-badges">
                        {team && <span className="storefront-career-badge">{team}</span>}
                        <span className={win.isOpen ? "storefront-career-open" : "storefront-career-closed"}>
                          {win.statusLabel}
                        </span>
                      </div>
                      <h3>{title}</h3>
                      {(location || deadlineText) && (
                        <p className="storefront-career-location">
                          {[location, deadlineText].filter(Boolean).join(" · ")}
                        </p>
                      )}
                    </div>
                    {description && <p className="storefront-career-desc">{description}</p>}
                    <div className="storefront-career-actions">
                      <Link className="text-link" href={href(locale, `careers/${job.slug}`)}>
                        {d.viewDetails}
                      </Link>
                      {win.isOpen && (
                        <button
                          type="button"
                          className="button button-gold"
                          onClick={() =>
                            setApplyJob({
                              slug: job.slug,
                              title,
                              meta: meta || undefined,
                              deadline: deadlineText || win.statusLabel,
                            })
                          }
                        >
                          Apply now
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="empty-state">
              <h2>{d.vacancies}</h2>
              <h3>{d.noJobs}</h3>
              <p>{d.noJobsDetail}</p>
            </div>
          )}
        </div>
        {applyJob && (
          <div
            className="storefront-career-backdrop"
            onClick={(event) => {
              if (event.target === event.currentTarget) setApplyJob(null);
            }}
          >
            <section
              className="storefront-career-modal"
              role="dialog"
              aria-modal="true"
              aria-label={`Apply for ${applyJob.title}`}
              onKeyDown={(event) => {
                if (event.key === "Escape") setApplyJob(null);
              }}
            >
              <div className="storefront-career-modal-head">
                <div>
                  <strong>{applyJob.title}</strong>
                  {(applyJob.meta || applyJob.deadline) && (
                    <p className="storefront-career-modal-sub">
                      {[applyJob.meta, applyJob.deadline].filter(Boolean).join(" · ")}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  className="button button-ghost"
                  onClick={() => setApplyJob(null)}
                >
                  Close
                </button>
              </div>
              <CareerApplication
                slug={applyJob.slug}
                jobTitle={applyJob.title}
                onClose={() => setApplyJob(null)}
              />
            </section>
          </div>
        )}
      </section>
    );
  }
  if(page==='careers'&&slug!=='preview'){
    const job=jobs.find(j=>j.slug===slug&&j.status==='published');
    if(!job)return null;
    const win=jobApplicationWindow(job);
    const meta=[job.team[locale]?.trim(),job.location[locale]?.trim()].filter(Boolean).join(" · ");
    const deadlineText=job.closingDate?(win.isPastDeadline?`Closed on ${formatCareerDate(job.closingDate)}`:`Deadline: ${formatCareerDate(job.closingDate)}`):"";
    return <section className="section-space"><div className="shell narrow">
      <PageSubnav
        label="Careers navigation"
        items={[
          { label: d.vacancies, href: href(locale, "careers") },
          { label: job.title[locale], href: href(locale, `careers/${job.slug}`), active: true },
        ]}
      />
      <PageIntro label={d.careers} title={job.title[locale]} description={job.description[locale]}/>
      <div className="storefront-career-badges" style={{marginBottom:"16px"}}>
        <span className={win.isOpen?"storefront-career-open":"storefront-career-closed"}>{win.statusLabel}</span>
        {meta&&<span className="storefront-career-badge">{meta}</span>}
        {deadlineText&&<span className="storefront-career-badge">{deadlineText}</span>}
      </div>
      {job.responsibilities.length>0&&<>
        <h2 className="subheading">{d.responsibilities}</h2>
        <ul>{job.responsibilities.map((r,i)=><li key={i}>{r[locale]}</li>)}</ul>
      </>}
      {job.requirements.length>0&&<>
        <h2 className="subheading">{d.requirements}</h2>
        <ul>{job.requirements.map((r,i)=><li key={i}>{r[locale]}</li>)}</ul>
      </>}
      {win.isOpen?<CareerApplication slug={job.slug} jobTitle={job.title[locale]}/>:<p className="empty-state compact">Applications are closed for this opportunity.</p>}
    </div></section>;
  }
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
          <Suspense fallback={<BrandedLoading compact />}>
            <ContactInquiryForm locale={locale} />
          </Suspense>
        </div>
        <div className="contact-entry-grid">
          {[
            ["consultation", requestCopy(locale).consultation],
            ["quotation", d.quotation],
            [
              "office",
              ("Request an office visit"),
            ],
            [
              "assessment",
              ("Request a site assessment"),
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
          <h2>{("About your request")}</h2>
          <details>
            <summary>
              {("Do I need to select a product first?")}
            </summary>
            <p>
              {("No. You can send a general message directly using the form above or prepare a general consultation request.")}
            </p>
          </details>
          <details>
            <summary>
              {("Is my preferred time a confirmed booking?")}
            </summary>
            <p>{requestCopy(locale).scheduleNote}</p>
          </details>
          <details>
            <summary>
              {("Who receives my contact inquiry?")}
            </summary>
            <p>
              {(connected
                  ? "Yes. Submitting the form sends your message directly to the AIA Admin & Staff inbox and returns a reference number."
                  : "Online submission is currently unavailable. Please contact AIA directly by phone, WhatsApp, or email.")}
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
