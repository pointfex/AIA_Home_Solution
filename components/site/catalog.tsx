"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { dictionaries, href, type Locale } from "@/lib/i18n";
import { type ProductConcept, type categories as CategoryList } from "@/lib/public-content";
import { Icon } from "@/components/ui/icon";
import { ProductCard, ProductQuickView } from "./product-card";
import { CategoryFilter } from "./category-filter";
import { requestCopy } from "@/lib/request-copy";
import { categoryBranchIds, categoryNodes, flattenCategories } from "@/lib/category-tree";

const cameraTypes = ["Bullet", "Dome", "Turret", "PTZ", "IP", "Analog"] as const;
const cameraBrands = ["Hikvision", "Dahua"] as const;
const DEFAULT_PAGE_SIZE = 12;

export function Catalog({
  locale,
  products,
  categories,
  searchPlaceholder,
}: {
  locale: Locale;
  products: ProductConcept[];
  categories: typeof CategoryList;
  searchPlaceholder?: string;
}) {
  const d = dictionaries[locale];
  const params = useSearchParams();
  const searchId = useId();
  const collectionId = useId();
  const brandId = useId();
  const typeId = useId();
  const resultsTopRef = useRef<HTMLDivElement>(null);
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
      if (urlQuery && !paramQuery) setLocalQuery(urlQuery);
      else if (paramQuery === urlQuery) {
        setLocalQuery((prev) => (prev === urlQuery ? prev : urlQuery));
      }
      if (urlProduct && !paramProduct) setQuickViewSlug(urlProduct);
      else if (paramProduct === urlProduct) {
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
  const collections = ["featured", "new-arrivals", "new-designs", "hikvision"] as const;
  const collection = collections.includes(params.get("collection") as (typeof collections)[number])
    ? params.get("collection")!
    : "";
  const availability = ["in-stock", "pre-order", "out-of-stock"].includes(params.get("availability") || "")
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
      (!collection || p.collections?.includes(collection as "featured" | "new-arrivals" | "new-designs" | "hikvision")) &&
      `${p.name[locale]} ${p.description[locale]} ${p.brand || ""} ${allCategories.find((item) => item.id === p.category)?.name[locale] || ""}`
        .toLocaleLowerCase(locale)
        .includes(normalized),
  );

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const node of flattenCategories(categories)) {
      const branchIds = categoryBranchIds(categories, node.id);
      map[node.id] = products.filter((p) => branchIds.includes(p.category)).length;
    }
    return map;
  }, [categories, products]);

  const resolvedPageSize = DEFAULT_PAGE_SIZE;
  const totalPages = Math.max(1, Math.ceil(visible.length / resolvedPageSize));
  const requestedPage = Number(params.get("page") || 1);
  const currentPage = Number.isFinite(requestedPage)
    ? Math.max(1, Math.min(totalPages, Math.trunc(requestedPage)))
    : 1;
  const pageStart = visible.length ? (currentPage - 1) * resolvedPageSize : 0;
  const paged = visible.slice(pageStart, pageStart + resolvedPageSize);
  const hasFilters = Boolean(category || availability || collection || brand || cameraType || normalized);
  const activeCategoryNode = allCategories.find((item) => item.id === category);
  const activeParentNode = category
    ? categories.find((parent) => parent.children?.some((child) => child.id === category))
    : undefined;
  const activeCategoryLabel = activeCategoryNode?.name[locale];
  const activeCategoryDescription =
    activeCategoryNode?.description[locale]?.trim() ||
    (isCctv
      ? "Browse selected Hikvision and Dahua models. Confirm exact lens, availability, and site installation suitability with our team."
      : "");
  const activeSubcategories = activeCategoryNode?.children?.length
    ? activeCategoryNode.children
    : activeParentNode?.children?.length
      ? activeParentNode.children
      : [];

  function update(key: string, value: string) {
    if (typeof window !== "undefined" && window.location.pathname !== href(locale, "products")) {
      if (key === "product") setQuickViewSlug(value);
      return;
    }
    const next = new URLSearchParams(
      typeof window !== "undefined" ? window.location.search : params.toString(),
    );
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== "product" && key !== "page") {
      next.delete("page");
    }
    if (key === "category" && !isCctvCategory(value)) {
      next.delete("brand");
      next.delete("type");
    }
    if (key === "product") {
      setQuickViewSlug(value);
    }
    window.history.replaceState(null, "", `${window.location.pathname}${next.size ? `?${next}` : ""}`);
  }

  function clearAll() {
    setLocalQuery("");
    setQuickViewSlug("");
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", window.location.pathname);
    }
  }

  function goToPage(nextPage: number) {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    update("page", clamped === 1 ? "" : String(clamped));
    resultsTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const pageNumbers = useMemo(() => {
    if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
    const items: (number | "ellipsis")[] = [1];
    const start = Math.max(2, currentPage - 1);
    const end = Math.min(totalPages - 1, currentPage + 1);
    if (start > 2) items.push("ellipsis");
    for (let n = start; n <= end; n++) items.push(n);
    if (end < totalPages - 1) items.push("ellipsis");
    items.push(totalPages);
    return items;
  }, [currentPage, totalPages]);

  const fmt = (n: number) => new Intl.NumberFormat(locale).format(n);

  return (
    <div className="catalog-layout">
      <ProductQuickView product={products.find((item) => item.slug === quickViewSlug)} locale={locale} onClose={() => update("product", "")} />
      <aside className="catalog-sidebar">
        <CategoryFilter
          locale={locale}
          nodes={categoryNodes(categories, locale)}
          selected={category}
          onSelect={(value) => update("category", value)}
          label={d.categories}
          allLabel={d.all}
          counts={categoryCounts}
          totalCount={products.length}
        />
      </aside>
      <div className="catalog-results" ref={resultsTopRef}>
        {activeCategoryNode && (
          <div className="catalog-collection-intro">
            <div className="catalog-branch-crumbs">
              <button type="button" className="catalog-crumb-link" onClick={() => update("category", "")}>
                {d.all}
              </button>
              {activeParentNode && (
                <>
                  <span aria-hidden="true">/</span>
                  <button
                    type="button"
                    className="catalog-crumb-link"
                    onClick={() => update("category", activeParentNode.id)}
                  >
                    {activeParentNode.name[locale]}
                  </button>
                </>
              )}
              <span aria-hidden="true">/</span>
              <span className="catalog-crumb-current">{activeCategoryNode.name[locale]}</span>
            </div>
            <h2>{activeCategoryNode.name[locale]}</h2>
            {activeCategoryDescription && <p>{activeCategoryDescription}</p>}
            {activeSubcategories.length > 0 && (
              <div className="catalog-subcat-strip" role="group" aria-label={locale === "bn" ? "উপ-ক্যাটাগরি" : "Subcategories"}>
                {activeParentNode && (
                  <button
                    type="button"
                    className="segmented-pill"
                    aria-pressed={category === activeParentNode.id}
                    onClick={() => update("category", activeParentNode.id)}
                  >
                    All {activeParentNode.name[locale]} ({categoryCounts[activeParentNode.id] ?? 0})
                  </button>
                )}
                {activeSubcategories.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    className="segmented-pill"
                    aria-pressed={category === sub.id}
                    onClick={() => update("category", sub.id)}
                  >
                    {sub.name[locale]} ({categoryCounts[sub.id] ?? 0})
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="catalog-toolbar">
          <search className="catalog-search-form" onSubmit={(e) => e.preventDefault()}>
            <label htmlFor={searchId} className="sr-only">{d.search}</label>
            <div className="catalog-search-box">
              <span className="catalog-search-icon" aria-hidden="true"><Icon name="search" /></span>
              <input
                id={searchId}
                name="q"
                type="search"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                value={localQuery}
                onChange={(event) => {
                  const value = event.target.value;
                  setLocalQuery(value);
                  update("q", value);
                }}
                placeholder={searchPlaceholder || d.searchPlaceholder}
              />
              {localQuery && (
                <button
                  type="button"
                  className="catalog-search-clear"
                  aria-label={d.clear}
                  onClick={() => {
                    setLocalQuery("");
                    update("q", "");
                  }}
                >
                  <Icon name="close" />
                </button>
              )}
            </div>
          </search>

          <div className="catalog-controls-bar">
            <div className="catalog-segmented" role="group" aria-label={locale === "bn" ? "প্রাপ্যতা" : "Availability"}>
              <span className="catalog-control-label">{d.availability}</span>
              <div className="segmented-pills">
                {[
                  { id: "", label: locale === "bn" ? "সব" : "All" },
                  { id: "out-of-stock", label: locale === "bn" ? "স্টকে নেই" : "Out of stock" },
                  { id: "in-stock", label: locale === "bn" ? "স্টকে আছে" : "In Stock" },
                  { id: "pre-order", label: locale === "bn" ? "প্রি-অর্ডার" : "Pre Order" },
                ].map((opt) => (
                  <button
                    key={opt.id || "all"}
                    type="button"
                    className="segmented-pill"
                    aria-pressed={availability === opt.id}
                    onClick={() => update("availability", opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="catalog-select-group">
              <div className="catalog-select-field">
                <label htmlFor={collectionId}>{c.collections}</label>
                <select id={collectionId} className="branded-select" name="collection" value={collection} onChange={(event) => update("collection", event.target.value)}>
                  <option value="">{c.allCollections}</option>
                  <option value="hikvision">Hikvision</option>
                  <option value="featured">{c.featured}</option>
                  <option value="new-arrivals">{c.newArrivals}</option>
                  <option value="new-designs">{c.newDesigns}</option>
                </select>
              </div>
              {isCctv && (
                <>
                  <div className="catalog-select-field">
                    <label htmlFor={brandId}>{locale === "bn" ? "ব্র্যান্ড" : "Brand"}</label>
                    <select id={brandId} className="branded-select" name="brand" value={brand} onChange={(event) => update("brand", event.target.value)}>
                      <option value="">{locale === "bn" ? "সব ব্র্যান্ড" : "All brands"}</option>
                      {cameraBrands.map((item) => <option key={item} value={item}>{item}</option>)}
                    </select>
                  </div>
                  <div className="catalog-select-field">
                    <label htmlFor={typeId}>{locale === "bn" ? "ধরন" : "Type"}</label>
                    <select id={typeId} className="branded-select" name="type" value={cameraType} onChange={(event) => update("type", event.target.value)}>
                      <option value="">{locale === "bn" ? "সব ধরন" : "All types"}</option>
                      {cameraTypes.map((item) => <option key={item} value={item.toLowerCase()}>{item}</option>)}
                    </select>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="catalog-status-bar">
            <p className="results-count" role="status">
              {visible.length
                ? locale === "bn"
                  ? `${fmt(pageStart + 1)}–${fmt(pageStart + paged.length)} / মোট ${fmt(visible.length)}টি পণ্য`
                  : `Showing ${fmt(pageStart + 1)}–${fmt(pageStart + paged.length)} of ${fmt(visible.length)} products`
                : `${d.results}: ${fmt(0)}`}
            </p>
            {hasFilters && (
              <div className="active-filter-chips">
                {activeCategoryLabel && (
                  <button type="button" className="filter-chip" onClick={() => update("category", "")}>
                    <span>{activeCategoryLabel}</span>
                    <Icon name="close" />
                  </button>
                )}
                {availability && (
                  <button type="button" className="filter-chip" onClick={() => update("availability", "")}>
                    <span>{availability === "out-of-stock" ? "Out of stock" : availability === "in-stock" ? "In Stock" : "Pre Order"}</span>
                    <Icon name="close" />
                  </button>
                )}
                {collection && (
                  <button type="button" className="filter-chip" onClick={() => update("collection", "")}>
                    <span>{collection}</span>
                    <Icon name="close" />
                  </button>
                )}
                {brand && (
                  <button type="button" className="filter-chip" onClick={() => update("brand", "")}>
                    <span>{brand}</span>
                    <Icon name="close" />
                  </button>
                )}
                {cameraType && (
                  <button type="button" className="filter-chip" onClick={() => update("type", "")}>
                    <span>{cameraType}</span>
                    <Icon name="close" />
                  </button>
                )}
                <button type="button" className="filter-reset-link" onClick={clearAll}>
                  {d.clear}
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="product-grid">
          {paged.map((product) => <ProductCard key={product.slug} product={product} locale={locale} onQuickView={() => update("product", product.slug)} />)}
        </div>

        {totalPages > 1 && (
          <nav className="catalog-pagination" aria-label={locale === "bn" ? "পণ্য পাতা" : "Catalog pagination"}>
            <button
              type="button"
              className="pagination-btn"
              disabled={currentPage <= 1}
              onClick={() => goToPage(currentPage - 1)}
            >
              {locale === "bn" ? "পূর্ববর্তী" : "Previous"}
            </button>
            <div className="pagination-pages">
              {pageNumbers.map((item, idx) =>
                item === "ellipsis" ? (
                  <span key={`e-${idx}`} className="pagination-ellipsis" aria-hidden="true">…</span>
                ) : (
                  <button
                    key={item}
                    type="button"
                    className="pagination-btn pagination-num"
                    aria-current={item === currentPage ? "page" : undefined}
                    onClick={() => goToPage(item)}
                  >
                    {fmt(item)}
                  </button>
                ),
              )}
            </div>
            <button
              type="button"
              className="pagination-btn"
              disabled={currentPage >= totalPages}
              onClick={() => goToPage(currentPage + 1)}
            >
              {locale === "bn" ? "পরবর্তী" : "Next"}
            </button>
          </nav>
        )}

        {!visible.length && <div className="empty-state">
          <p>{d.noResults}</p>
          <button
            type="button"
            className="button button-outline"
            onClick={clearAll}
          >
            {d.clear}
          </button>
        </div>}
      </div>
    </div>
  );
}
