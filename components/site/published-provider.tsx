"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { staticSnapshot, type PublicSnapshot } from "@/lib/public-snapshot";
import type { PublicCatalogPrices, PublicPrice } from "@/lib/business/public-pricing";
import { dictionaries, type Locale } from "@/lib/i18n";

type CatalogState = Pick<PublicSnapshot, "products" | "showPublicPrice"> & { pricesRefreshed: boolean };

const PublishedContext = createContext<PublicSnapshot & { pricesRefreshed?: boolean }>(staticSnapshot);

export function PublishedProvider({ value, children }: { value: PublicSnapshot; children: ReactNode }) {
  const [catalog, setCatalog] = useState<CatalogState>({
    products: value.products,
    showPublicPrice: false,
    pricesRefreshed: false,
  });
  const pathname = usePathname();
  const pricesOnPage = pathname === "/products" || pathname.startsWith("/services/");

  useEffect(() => {
    if (!value.connected || pathname.includes("/admin")) return;
    let active = true;
    let controller: AbortController | null = null;
    async function refresh() {
      if (document.visibilityState === "hidden" || controller) return;
      controller = new AbortController();
      try {
        const url = pricesOnPage ? "/api/catalog" : "/api/catalog?view=availability";
        const response = await fetch(url, { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error("Catalog unavailable");
        const next = await response.json() as PublicCatalogPrices;
        const latest = new Map(next.products.map((product) => [product.slug, product]));
        const updated = {
          products: value.products.flatMap((product) => {
            const published = latest.get(product.slug);
            return published ? [{
              ...product,
              publicPrice: pricesOnPage ? published.publicPrice : undefined,
              availabilityStatus: published.availabilityStatus,
            }] : [];
          }),
          showPublicPrice: pricesOnPage && next.showPublicPrice,
          pricesRefreshed: pricesOnPage,
        };
        if (active) setCatalog((previous) => JSON.stringify(previous) === JSON.stringify(updated) ? previous : updated);
      } catch {
        // Fail closed once a fresh price cannot be confirmed.
        if (active && pricesOnPage) setCatalog((previous) => ({
          products: previous.products.map((product) => ({ ...product, publicPrice: undefined })),
          showPublicPrice: false,
          pricesRefreshed: true,
        }));
      } finally {
        controller = null;
      }
    }
    void refresh();
    const timer = setInterval(() => void refresh(), 5000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      controller?.abort();
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [pathname, pricesOnPage, value.connected, value.products]);

  return <PublishedContext.Provider value={pricesOnPage ? { ...value, ...catalog } : {
    ...value,
    products: catalog.products.map((product) => ({ ...product, publicPrice: undefined })),
  }}>{children}</PublishedContext.Provider>;
}

export function PublishedProductPrices({ prices, children }: {
  prices: Record<string, PublicPrice>;
  children: ReactNode;
}) {
  const site = usePublished();
  const initialSite = site.pricesRefreshed ? site : {
    ...site,
    products: site.products.map((product) => ({
      ...product,
      publicPrice: Object.hasOwn(prices, product.slug) ? prices[product.slug] : undefined,
    })),
  };
  return <PublishedContext.Provider value={initialSite}>{children}</PublishedContext.Provider>;
}

export const usePublished = () => useContext(PublishedContext);

export function useSiteCopy(locale: Locale) {
  const data = usePublished();
  const path = usePathname().split("/").filter(Boolean)[0] || "home";
  return {
    ...dictionaries[locale],
    ...data.pages.global?.[locale]?.body.copy,
    ...data.pages[path]?.[locale]?.body.copy,
  } as typeof dictionaries[typeof locale];
}
