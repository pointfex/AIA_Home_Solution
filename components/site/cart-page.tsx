"use client";
import Image from "@/components/ui/image";
import Link from "next/link";
import { formatPublicPrice } from "@/lib/business/policy";
import { publicLinePrice } from "@/lib/business/public-pricing";
import { Icon } from "@/components/ui/icon";
import { clearCart, setCartQuantity, useCart } from "@/lib/cart";
import { flattenCategories } from "@/lib/category-tree";
import { dictionaries, href, type Locale } from "@/lib/i18n";
import { requestCopy } from "@/lib/request-copy";
import { usePublished } from "./published-provider";
import { SolutionArt } from "./solution-art";

export function CartPage({ locale }: { locale: Locale }) {
  const { products: productConcepts, categories, pages } = usePublished();
  const { items, storageAvailable } = useCart();
  const c = requestCopy(locale);
  const d = dictionaries[locale];
  const cartCopy = pages.cart?.[locale]?.body.copy;
  const heading = typeof cartCopy?.title === "string" ? cartCopy.title : c.cart;
  const note = typeof cartCopy?.cartNote === "string" ? cartCopy.cartNote : c.cartNote;

  const visibleItems = items
    .map((line) => ({
      line,
      product: productConcepts.find((p) => p.slug === line.id),
    }))
    .filter((entry): entry is { line: (typeof items)[number]; product: NonNullable<typeof entry.product> } =>
      Boolean(entry.product),
    );

  const categoryNames = new Map(
    flattenCategories(categories).map((cat) => [cat.id, cat.name[locale]]),
  );
  const totalUnits = visibleItems.reduce((sum, entry) => sum + entry.line.quantity, 0);
  const inStockCount = visibleItems.filter((e) => (e.product.availabilityStatus || "in-stock") === "in-stock").length;
  const preOrderCount = visibleItems.filter(entry=>entry.product.availabilityStatus==='pre-order').length;
  const unavailable=visibleItems.some(entry=>entry.product.availabilityStatus==='out-of-stock');
  const fmt = (n: number) => new Intl.NumberFormat(locale).format(n);

  return (
    <section className="section-space cart-section">
      <div className="shell request-shell">
        <div className="page-intro">
          <p className="section-label">{d.products}</p>
          <h1>{heading}</h1>
          <p>{note}</p>
        </div>
        {!storageAvailable && <p className="notice" role="status">{c.storageNote}</p>}
        {!visibleItems.length ? (
          <div className="empty-state cart-empty">
            <span className="cart-empty-icon" aria-hidden="true">
              <Icon name="clipboard" />
            </span>
            <h2>{locale === "bn" ? "আপনার তালিকাটি খালি" : "Your quotation cart is empty"}</h2>
            <p>{c.empty}</p>
            <div className="cart-empty-actions">
              <Link className="button button-gold" href={href(locale, "products")}>
                {c.browse}
              </Link>
              <Link
                className="button button-outline"
                href={`${href(locale, "request")}?entry=direct&type=consultation`}
              >
                {c.consultation}
              </Link>
            </div>
          </div>
        ) : (
          <div className="cart-layout">
            <div className="cart-items-pane">
              <div className="cart-pane-bar">
                <p role="status">
                  {locale === "bn"
                    ? `${fmt(visibleItems.length)}টি পণ্য · মোট ${fmt(totalUnits)}টি ইউনিট`
                    : `${fmt(visibleItems.length)} ${visibleItems.length === 1 ? "product" : "products"} · ${fmt(totalUnits)} total ${totalUnits === 1 ? "unit" : "units"}`}
                </p>
                <button type="button" className="filter-reset-link" onClick={clearCart}>
                  {c.clear}
                </button>
              </div>
              <ul className="cart-list">
                {visibleItems.map(({ line, product }) => {
                  const availability = product.availabilityStatus || "in-stock";
                  const categoryLabel = categoryNames.get(product.category);
                  const productUrl = `${href(locale, "products")}?product=${encodeURIComponent(line.id)}`;
                  const topSpecs = product.specifications.slice(0, 4);
                  return (
                    <li key={line.id} className="cart-item-card">
                      <Link href={productUrl} className="cart-item-thumb" aria-label={product.name[locale]}>
                        {product.images[0] ? (
                          <Image
                            src={product.images[0].src}
                            alt={product.images[0].alt[locale] || product.name[locale]}
                            fill
                            sizes="120px"
                          />
                        ) : (
                          <SolutionArt shape={product.illustration} />
                        )}
                      </Link>
                      <div className="cart-item-body">
                        <div className="cart-item-meta">
                          <div className="cart-item-eyebrow">
                            {product.brand && <span className="card-brand">{product.brand}</span>}
                            {categoryLabel && <span className="cart-item-category">{categoryLabel}</span>}
                          </div>
                          <span className="availability-badge" data-status={availability}>
                            {availability === "out-of-stock" ? "Out of stock" : availability === "pre-order" ? "Pre Order" : "In Stock"}
                          </span>
                        </div>
                        <h2 className="cart-item-title">
                          <Link href={productUrl}>{product.name[locale]}</Link>
                        </h2>
                        {product.publicPrice && <p className="product-price">
                          {formatPublicPrice(product.publicPrice.amount,product.publicPrice.currency)} {locale==='bn'?'প্রতি পিস':'each'}
                          <small> · {locale==='bn'?'মোট':'Line total'}: {formatPublicPrice(publicLinePrice(product.publicPrice,line.quantity)?.lineTotal||"0.00",product.publicPrice.currency)}</small>
                        </p>}
                        {product.description[locale] && (
                          <p className="cart-item-desc">{product.description[locale]}</p>
                        )}
                        {product.contentKind === "concept" && (
                          <p className="cart-concept-note">{d.illustration}</p>
                        )}
                        {!!topSpecs.length && (
                          <dl className="cart-spec-chips">
                            {topSpecs.map((spec, idx) => (
                              <div key={`${spec.label.en}-${idx}`}>
                                <dt>{spec.label[locale]}</dt>
                                <dd>{spec.value[locale]}</dd>
                              </div>
                            ))}
                          </dl>
                        )}
                        <div className="cart-item-footer">
                          <div className="cart-item-price-slot">
                            <span className="cart-price-quote-note">
                              {locale === "bn" ? "অফিশিয়াল কোটেশনে মূল্য নির্ধারিত হবে" : "Pricing provided via official quotation"}
                            </span>
                            {product.manufacturerUrl && (
                              <a
                                className="text-link cart-manufacturer-link"
                                href={product.manufacturerUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                {locale === "bn" ? "প্রস্তুতকারকের তথ্য" : "Manufacturer spec"}
                              </a>
                            )}
                          </div>
                          <div className="cart-item-controls">
                            <div className="qty-stepper" role="group" aria-label={`${c.quantity}: ${product.name[locale]}`}>
                              <button
                                type="button"
                                className="qty-step-btn"
                                disabled={line.quantity <= 1}
                                aria-label={`${locale === "bn" ? "পরিমাণ কমান" : "Decrease quantity"}: ${product.name[locale]}`}
                                onClick={() => setCartQuantity(line.id, line.quantity - 1)}
                              >
                                <Icon name="minus" />
                              </button>
                              <input
                                name={`quantity-${line.id}`}
                                aria-label={`${c.quantity}: ${product.name[locale]}`}
                                type="number"
                                inputMode="numeric"
                                min="1"
                                max="99"
                                value={line.quantity}
                                onChange={(e) =>
                                  setCartQuantity(
                                    line.id,
                                    Math.max(1, Math.min(99, Math.trunc(Number(e.target.value) || 1))),
                                  )
                                }
                              />
                              <button
                                type="button"
                                className="qty-step-btn"
                                disabled={line.quantity >= 99}
                                aria-label={`${locale === "bn" ? "পরিমাণ বাড়ান" : "Increase quantity"}: ${product.name[locale]}`}
                                onClick={() => setCartQuantity(line.id, line.quantity + 1)}
                              >
                                <Icon name="plus" />
                              </button>
                            </div>
                            <button
                              type="button"
                              className="cart-remove-btn"
                              aria-label={`${c.remove}: ${product.name[locale]}`}
                              onClick={() => setCartQuantity(line.id, 0)}
                            >
                              <Icon name="close" />
                              <span>{c.remove}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>

            <aside className="cart-summary-card" aria-label={locale === "bn" ? "কোটেশন সারসংক্ষেপ" : "Quotation summary"}>
              <h2>{locale === "bn" ? "কোটেশন সারসংক্ষেপ" : "Quotation Summary"}</h2>
              <dl className="cart-summary-rows">
                <div>
                  <dt>{locale === "bn" ? "নির্বাচিত পণ্য" : "Selected products"}</dt>
                  <dd>{fmt(visibleItems.length)}</dd>
                </div>
                <div>
                  <dt>{locale === "bn" ? "মোট পরিমাণ" : "Total units"}</dt>
                  <dd>{fmt(totalUnits)}</dd>
                </div>
                <div>
                  <dt>{locale === "bn" ? "স্টকে আছে" : "In Stock"}</dt>
                  <dd>{fmt(inStockCount)}</dd>
                </div>
                {preOrderCount > 0 && (
                  <div>
                    <dt>{locale === "bn" ? "প্রি-অর্ডার" : "Pre Order"}</dt>
                    <dd>{fmt(preOrderCount)}</dd>
                  </div>
                )}
              </dl>
              <p className="cart-summary-note">
                {locale === "bn"
                  ? "কোটেশন অনুরোধ জমা দিলে আমাদের টিম যাচাই করে চূড়ান্ত মূল্য ও ইনস্টলেশন বিস্তারিত পাঠাবে।"
                  : "Submit your selection for an official quotation with verified pricing, availability, and installation scope."}
              </p>
              <div className="cart-summary-actions">
                {unavailable?<><p role="status">{locale==='bn'?'অনুরোধ পাঠাতে স্টকে নেই এমন পণ্য সরিয়ে দিন।':'Remove out-of-stock products to continue with a request.'}</p><Link className="button button-outline" href={href(locale,'products')}>{c.browse}</Link></>:<>
                <Link
                  className="button button-gold"
                  href={`${href(locale, "request")}?entry=cart&type=quotation`}
                >
                  {c.proceed}
                </Link>
                <Link
                  className="button button-outline"
                  href={`${href(locale, "request")}?entry=cart&type=consultation`}
                >
                  {c.consultation}
                </Link>
                <div className="cart-summary-links">
                  <Link className="text-link" href={href(locale, "products")}>
                    {c.browse}
                  </Link>
                  <Link
                    className="text-link"
                    href={`${href(locale, "request")}?entry=cart&type=service`}
                  >
                    {c.book}
                  </Link>
                </div>
                </>}
              </div>
            </aside>
          </div>
        )}
      </div>
    </section>
  );
}
