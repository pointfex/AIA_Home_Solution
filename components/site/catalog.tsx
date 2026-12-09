"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { dictionaries, type Locale } from "@/lib/i18n";
import { type ProductConcept, type categories as CategoryList } from "@/lib/public-content";
import { ProductCard, ProductQuickView } from "./product-card";
import { CategoryFilter } from "./category-filter";
import { requestCopy } from "@/lib/request-copy";
import { categoryBranchIds, categoryNodes, flattenCategories } from "@/lib/category-tree";

const cameraTypes = ["Bullet", "Dome", "Turret", "PTZ", "IP", "Analog"] as const;
const cameraBrands = ["Hikvision", "Dahua"] as const;

export function Catalog({
  locale,
  products,
  categories,
}: {
  locale: Locale;
  products: ProductConcept[];
  categories: typeof CategoryList;
}) {
  const d = dictionaries[locale];
  const params = useSearchParams();
  const paramQuery = params.get("q") || "";
  const paramProduct = params.get("product") || "";
  const [localQuery, setLocalQuery] = useState(paramQuery);
  const [quickViewSlug, setQuickViewSlug] = useState(paramProduct);

  useEffect(() => {
    const syncFromUrl = () => {
      const next = new URLSearchParams(window.location.search);
      setLocalQuery(next.get("q") || "");
      setQuickViewSlug(next.get("product") || "");
    };
    window.addEventListener("popstate", syncFromUrl);
    const frame = requestAnimationFrame(() => {
      const next = new URLSearchParams(window.location.search);
      const urlQuery = next.get("q") || "";
      const urlProduct = next.get("product") || "";
      if (paramQuery === urlQuery) {
        setLocalQuery((prev) => (prev === urlQuery ? prev : urlQuery));
      }
      if (paramProduct === urlProduct) {
        setQuickViewSlug((prev) => (prev === urlProduct ? prev : urlProduct));
      }
    });
    return () => {
      window.removeEventListener("popstate", syncFromUrl);
      cancelAnimationFrame(frame);
    };
  }, [paramQuery, paramProduct]);

  const requested = params.get("category") || "";
  const allCategories = flattenCategories(categories);
  const category = allCategories.some((item) => item.id === requested) ? requested : "";
  const selectedIds = categoryBranchIds(categories, category);
  const collections = ["featured", "new-arrivals", "new-designs"] as const;
  const collection = collections.includes(params.get("collection") as (typeof collections)[number])
    ? params.get("collection")!
    : "";
  const availability = ["in-stock", "pre-order"].includes(params.get("availability") || "")
    ? params.get("availability")!
    : "";
  const brand = cameraBrands.includes(params.get("brand") as (typeof cameraBrands)[number])
    ? params.get("brand")!
    : "";
  const cameraType = cameraTypes.map((item) => item.toLowerCase()).includes(params.get("type") || "")
    ? params.get("type")!
    : "";
  const securityNode = categories.find((item) => item.id === "security");
  const isCctvCategory = (id: string) => id === "security" || Boolean(securityNode?.children?.some((child) => child.id === id));
  const isCctv = isCctvCategory(category);
  const normalized = localQuery.trim().toLocaleLowerCase(locale);
  const c = requestCopy(locale);
  const visible = products.filter(
    (p) =>
      (!category || selectedIds.includes(p.category)) &&
      (!availability || (p.availabilityStatus || "in-stock") === availability) &&
      (!isCctv || !brand || p.brand === brand) &&
      (!isCctv || !cameraType || p.cameraType?.toLowerCase() === cameraType) &&
      (!collection || p.collections?.includes(collection as "featured" | "new-arrivals" | "new-designs")) &&
      `${p.name[locale]} ${p.description[locale]} ${p.brand || ""} ${allCategories.find((item) => item.id === p.category)?.name[locale] || ""}`
        .toLocaleLowerCase(locale)
        .includes(normalized),
  );

  function update(key: string, value: string) {
    const next = new URLSearchParams(
      typeof window !== "undefined" ? window.location.search : params.toString(),
    );
    if (value) next.set(key, value);
    else next.delete(key);
    if (key === "category" && !isCctvCategory(value)) {
      next.delete("brand");
      next.delete("type");
    }
    if (key === "product") {
      setQuickViewSlug(value);
    }
    window.history.replaceState(null, "", `${window.location.pathname}${next.size ? `?${next}` : ""}`);
  }

  return (
    <div className="catalog-layout">
      <ProductQuickView product={products.find((item) => item.slug === quickViewSlug)} locale={locale} onClose={() => update("product", "")} />
      <aside>
        <CategoryFilter
          locale={locale}
          nodes={categoryNodes(categories, locale)}
          selected={category}
          onSelect={(value) => update("category", value)}
          label={d.categories}
          allLabel={d.all}
        />
      </aside>
      <div className="catalog-results">
        {isCctv && <div className="catalog-collection-intro">
          <h2>CCTV Cameras &amp; Security</h2>
          <p>Browse selected Hikvision and Dahua models. Confirm the exact lens, revision, availability and installation suitability with our team.</p>
        </div>}
        <label className="search-field">
          <span>{d.search}</span>
          <input
            name="q"
            type="search"
            autoComplete="off"
            spellCheck={false}
            value={localQuery}
            onChange={(event) => {
              const value = event.target.value;
              setLocalQuery(value);
              update("q", value);
            }}
            placeholder={d.searchPlaceholder}
          />
        </label>
        <p className="results-count" role="status">{d.results}: {new Intl.NumberFormat(locale).format(visible.length)}</p>
        <div className="catalog-filter-row">
          <label className="collection-filter">
            {c.collections}
            <select name="collection" value={collection} onChange={(event) => update("collection", event.target.value)}>
              <option value="">{c.allCollections}</option>
              <option value="featured">{c.featured}</option>
              <option value="new-arrivals">{c.newArrivals}</option>
              <option value="new-designs">{c.newDesigns}</option>
            </select>
          </label>
          <label className="collection-filter">
            Availability
            <select name="availability" value={availability} onChange={(event) => update("availability", event.target.value)}>
              <option value="">All availability</option>
              <option value="in-stock">In Stock</option>
              <option value="pre-order">Pre Order</option>
            </select>
          </label>
        </div>
        {isCctv && <div className="catalog-camera-filters">
          <label className="collection-filter">
            {locale === "bn" ? "ব্র্যান্ড" : "Brand"}
            <select name="brand" value={brand} onChange={(event) => update("brand", event.target.value)}>
              <option value="">{locale === "bn" ? "সব ব্র্যান্ড" : "All brands"}</option>
              {cameraBrands.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <label className="collection-filter">
            {locale === "bn" ? "ধরন" : "Type"}
            <select name="type" value={cameraType} onChange={(event) => update("type", event.target.value)}>
              <option value="">{locale === "bn" ? "সব ধরন" : "All types"}</option>
              {cameraTypes.map((item) => <option key={item} value={item.toLowerCase()}>{item}</option>)}
            </select>
          </label>
        </div>}
        <div className="product-grid">
          {visible.map((product) => <ProductCard key={product.slug} product={product} locale={locale} onQuickView={() => update("product", product.slug)} />)}
        </div>
        {!visible.length && <div className="empty-state">
          <p>{d.noResults}</p>
          <button
            type="button"
            className="button button-outline"
            onClick={() => {
              setLocalQuery("");
              setQuickViewSlug("");
              window.history.replaceState(null, "", window.location.pathname);
            }}
          >
            {d.clear}
          </button>
        </div>}
      </div>
    </div>
  );
}
