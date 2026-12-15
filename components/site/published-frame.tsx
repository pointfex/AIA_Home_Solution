import { publishedSite } from "@/lib/server/published";
import { infoPageKeys } from "@/lib/info-routes";
import { PublishedProvider } from "./published-provider";

export async function PublishedFrame({ children }: { children: React.ReactNode }) {
  const site = await publishedSite();
  const pages = Object.fromEntries(Object.entries(site.pages).map(([key, page]) => {
    const entry = page.en;
    if (!entry) return [key, {}];
    return [key, { en: infoPageKeys.some(slug => slug === key) && entry.body.infoPage
      ? { ...entry, body: { ...entry.body, infoPage: undefined } }
      : entry }];
  }));
  const products = site.products.map((product) => ({ ...product, publicPrice: undefined }));
  return <PublishedProvider value={{ ...site, products, pages, showPublicPrice: false }}>{children}</PublishedProvider>;
}
