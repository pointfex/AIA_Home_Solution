"use client";
import Image from "@/components/ui/image";
import { useEffect, useId, useRef } from "react";
import { dictionaries, type Locale } from "@/lib/i18n";
import { formatPublicPrice } from "@/lib/business/policy";
import type { ProductConcept } from "@/lib/public-content";
import { flattenCategories } from "@/lib/category-tree";
import { Icon } from "@/components/ui/icon";
import { usePublished } from "./published-provider";
import { SolutionArt } from "./solution-art";
import { MediaGallery } from "./media-gallery";
import { ProductActions } from "./product-actions";

function availabilityLabel(status: ProductConcept["availabilityStatus"]) {
  return status === "out-of-stock" ? "Out of stock" : status === "pre-order" ? "Pre Order" : "In Stock";
}

export function ProductCard({ product, locale, onQuickView }: {
  product: ProductConcept; locale: Locale; onQuickView: () => void;
}) {
  const d = dictionaries[locale];
  const { categories } = usePublished();
  const categoryLabel = flattenCategories(categories).find((cat) => cat.id === product.category)?.name[locale];
  const availability = product.availabilityStatus || "in-stock";
  return (
    <article className="product-card" data-product-id={product.slug}>
      <button type="button" className="product-visual" onClick={onQuickView}
        aria-label={`View details: ${product.name[locale]}`}>
        {product.images[0] ? <Image src={product.images[0].src} alt={product.images[0].alt[locale]}
          fill sizes="(max-width: 599px) 100vw, (max-width: 1100px) 50vw, 33vw" />
          : <SolutionArt shape={product.illustration} />}
      </button>
      <div className="card-copy">
        <div className="card-meta-row">
          {(product.brand || categoryLabel) && <p className="card-brand">{[product.brand, categoryLabel].filter(Boolean).join(" · ")}</p>}
          <span className="availability-badge" data-status={availability}>{availabilityLabel(availability)}</span>
        </div>
        {product.contentKind === "concept" && <p className="card-type">{d.illustration}</p>}
        <h2>{product.name[locale]}</h2>
        <p>{product.description[locale]}</p>
        {product.publicPrice?.amount.trim() ? (
          <p className="product-price" aria-label="Unit price">
            {formatPublicPrice(product.publicPrice.amount, product.publicPrice.currency)}
          </p>
        ) : (
          <p className="product-price-request">Request quotation</p>
        )}
        {product.manufacturerUrl && <a className="text-link manufacturer-source" href={product.manufacturerUrl} target="_blank" rel="noopener noreferrer">Manufacturer reference</a>}
        <button type="button" className="text-link quick-view-trigger" onClick={onQuickView}>
          View details <Icon name="plus" />
        </button>
      </div>
      <ProductActions locale={locale} id={product.slug} />
    </article>
  );
}

export function ProductQuickView({ product, locale, onClose }: {
  product: ProductConcept | undefined; locale: Locale; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cleanupClosing = useRef(false);
  const productSlug=product?.slug;
  const titleId = useId();
  const d = dictionaries[locale];
  useEffect(() => {
    const node = dialog.current;
    if (!productSlug || !node) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    cleanupClosing.current = false;
    node.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      cleanupClosing.current = true;
      node.close();
      cleanupClosing.current = false;
      document.body.style.overflow = overflow;
      previous?.focus({ preventScroll: true });
    };
  }, [productSlug]);
  return (
    <dialog ref={dialog} className="product-quick-view" aria-labelledby={titleId}
      {...({ closedby: "any" } as Record<string, string>)}
      onClose={() => {
        if (product && !cleanupClosing.current) onClose();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          onClose();
        }
      }}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => {
        if ("closedBy" in HTMLDialogElement.prototype) return;
        if (event.target !== event.currentTarget) return;
        const rect = event.currentTarget.getBoundingClientRect();
        const inside =
          rect.top <= event.clientY &&
          event.clientY <= rect.bottom &&
          rect.left <= event.clientX &&
          event.clientX <= rect.right;
        if (!inside) onClose();
      }}>
      {product && <div className="quick-view-content">
        <button type="button" className="quick-view-close" onClick={onClose}
          aria-label="Close Quick View" autoFocus><Icon name="close" /></button>
        {product.images.length ? <MediaGallery images={product.images} locale={locale} /> : <SolutionArt shape={product.illustration} />}
        <div>
          <div className="card-meta-row quick-view-meta-row">
            <p className="section-label">Product details</p>
            {product.brand && <p className="card-brand">{product.brand}</p>}
            <span className="availability-badge" data-status={product.availabilityStatus || "in-stock"}>
              {availabilityLabel(product.availabilityStatus)}
            </span>
          </div>
          <h2 id={titleId}>{product.name[locale]}</h2>
          {product.publicPrice?.amount.trim() ? (
            <p className="product-price product-price-detail" aria-label="Unit price">
              {formatPublicPrice(product.publicPrice.amount, product.publicPrice.currency)}
            </p>
          ) : (
            <p className="product-price-request">Request quotation</p>
          )}
          <p>{product.description[locale]}</p>
          {product.manufacturerUrl && <a className="text-link" href={product.manufacturerUrl} target="_blank" rel="noopener noreferrer">Manufacturer reference</a>}
          {product.contentKind === "concept" && <p className="notice">{d.catalogNotice}</p>}
          <h3>{d.specifications}</h3>
          {product.specifications.length ? <dl className="specifications">
            {product.specifications.map((spec, index) => <div key={`${spec.label.en}-${index}`}><dt>{spec.label[locale]}</dt><dd>{spec.value[locale]}</dd></div>)}
          </dl> : <p>{d.specificationPending}</p>}
          <p>
            {d.availability}: {availabilityLabel(product.availabilityStatus)}
            {product.availabilityStatus !== "pre-order" &&
            typeof product.availableStock === "number" &&
            product.availableStock > 0
              ? ` (${product.availableStock} in stock)`
              : ""}
          </p>
          <ProductActions key={product.slug} locale={locale} id={product.slug} detail />
        </div>
      </div>}
    </dialog>
  );
}
