import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { dictionaries, href } from "@/lib/i18n";
import { navigation } from "@/lib/public-content";
import { publishedSite } from "@/lib/server/published";
import { HomeContent } from "@/components/site/home-content";
import { PublicPage } from "@/components/site/public-page";
import { PublishedProductPrices } from "@/components/site/published-provider";
import { InfoPage, infoMetadata } from "@/components/site/info-page";
import { infoPath, infoSlugs, resolveInfoRoute } from "@/lib/info-routes";
import { requestCopy } from "@/lib/request-copy";

type Props = { params: Promise<{ slug?: string[] }> };
const routes = [
  "",
  ...navigation.filter((key) => key !== "home" && key !== "about"),
  "our-works",
  "works",
  "cart",
  "request",
  "info",
  ...infoSlugs.map(infoPath),
];
export function generateStaticParams() {
  return routes.map((route) => ({ slug: route ? route.split("/") : [] }));
}
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug = [] } = await params;
  const lang = "en";
  const info = resolveInfoRoute(slug);
  if (info) return infoMetadata(lang, info);
  const {products:productConcepts,services:publicServices,company,portfolio,pages}=await publishedSite();
  const d = {...dictionaries[lang],...pages[slug[0]||"home"]?.[lang]?.body.copy} as typeof dictionaries.en;
  const path = slug.join("/");
  const key = slug[0] as (typeof navigation)[number];
  const entries =
    key === "products"
      ? productConcepts
      : key === "services"
        ? publicServices
        : key === "projects"
          ? portfolio
          : [];
  const item =
    slug.length === 2
      ? entries.find(
          (item) => item.slug === slug[1] && item.status === "published",
        )
      : undefined;
  const customSeo=pages[slug[0]||"home"]?.[lang]?.seo;
  const title = customSeo?.title||(
    path === "cart"
        ? requestCopy(lang).cart
        : path === "request"
          ? requestCopy(lang).consultation
          : path === "our-works"
        ? "Our Works"
        : path === "careers/preview"
            ? d.jobPreview
            : item
              ? item.name[lang]
              : key && navigation.includes(key)
                ? d[key]
                : company.name);
  return {
    title: !path ? { absolute: customSeo?.title||`${company.name} — ${d.intro}` } : title,
    description: customSeo?.description||(item ? item.description[lang] : d.heroDescription),
    alternates: {
      canonical: href(lang, path),
    },
    openGraph: {
      title,
      description: item ? item.description[lang] : d.heroDescription,
      locale: "en_BD",
      siteName: company.name,
    },
    ...(["careers/preview", "cart", "request"].includes(path)
      ? { robots: { index: false, follow: false } }
      : {}),
  };
}
async function ResolvedPage({ params }: Props) {
  const { slug = [] } = await params;
  const lang = "en";
  if (!slug.length) return <HomeContent locale={lang} />;
  const info = resolveInfoRoute(slug);
  if (info) return <InfoPage locale={lang} page={info} />;
  if (slug[0] === "info") notFound();
  if (slug.length === 1 && slug[0] === "works") redirect(href(lang, "projects"));
  if (slug.length === 1 && slug[0] === "career" || slug.join("/") === "careers/preview") redirect(href(lang, "careers"));
  const {products:productConcepts,services,portfolio,jobs}=await publishedSite();
  if (slug.length === 2 && slug[0] === "products" && productConcepts.some((p) => p.slug === slug[1] && p.status === "published")) {
    redirect(href(lang, "products") + "?product=" + encodeURIComponent(slug[1]));
  }
  const dynamicItem =
    slug.length === 2 &&
    ((slug[0] === "services" &&
      services.some((s) => s.slug === slug[1] && s.status === "published")) ||
      (slug[0] === "projects" &&
        portfolio.some((p) => p.slug === slug[1] && p.status === "published")) ||
      (slug[0] === "careers" &&
        jobs.some((j) => j.slug === slug[1] && j.status === "published")));
  const isServiceDetail = slug.length === 2 && slug[0] === "services";
  if ((isServiceDetail && !dynamicItem) || (!routes.includes(slug.join("/")) && !dynamicItem)) notFound();
  const page = <PublicPage locale={lang} segments={slug} />;
  if (slug[0] === "products" || isServiceDetail) {
    const prices = Object.fromEntries(productConcepts.flatMap(({ slug, publicPrice }) =>
      publicPrice ? [[slug, publicPrice] as const] : [],
    ));
    return <PublishedProductPrices prices={prices}>{page}</PublishedProductPrices>;
  }
  return page;
}

export default function Page({ params }: Props) {
  return <ResolvedPage params={params} />;
}
