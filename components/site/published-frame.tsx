import { publishedSite } from "@/lib/server/published";
import { infoPageKeys } from "@/lib/info-routes";
import { PublishedProvider } from "./published-provider";

export async function PublishedFrame({ children }: { children: React.ReactNode }) {
  const site = await publishedSite();
  const pages = { ...site.pages };
  for (const key of infoPageKeys) {
    const page = pages[key];
    if (!page) continue;
    pages[key] = { ...page };
    for (const locale of ["en", "bn"] as const) {
      const entry = page[locale];
      if (!entry?.body.infoPage) continue;
      pages[key][locale] = { ...entry, body: { ...entry.body, infoPage: undefined } };
    }
  }
  return <PublishedProvider value={{ ...site, pages }}>{children}</PublishedProvider>;
}
