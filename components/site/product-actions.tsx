"use client";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { href, type Locale } from "@/lib/i18n";
import { requestCopy } from "@/lib/request-copy";
import { usePublished } from "./published-provider";
import { inquiryEmail, inquiryWhatsApp, contactText } from "@/lib/public-contact";
import { addToCart, useCart } from "@/lib/cart";
import { announceCartAdded, flyToCart } from "@/lib/cart-fly";

export function CartLink({ locale }: { locale: Locale }) {
  const { products } = usePublished();
  const { items } = useCart(),
    c = requestCopy(locale);
  const count = items
    .filter((line) => products.some((p) => p.slug === line.id))
    .reduce((total, line) => total + line.quantity, 0);
  return (
    <Link
      className="cart-link"
      href={href(locale, "cart")}
      aria-label={`${c.cart}: ${count}`}
    >
      Cart{" "}
      <span aria-live="polite">
        {new Intl.NumberFormat(locale).format(count)}
      </span>
    </Link>
  );
}
export function ProductActions({
  locale,
  id,
  detail = false,
}: {
  locale: Locale;
  id: string;
  detail?: boolean;
}) {
  const c = requestCopy(locale);
  const { products: productConcepts } = usePublished();
  const product = productConcepts.find((p) => p.slug === id);
  const unavailable=!product||product.availabilityStatus==='out-of-stock';
  const message = `Hello AIA Home Solutions BD, I would like to inquire about ${product?.name[locale] || id}.`;
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const [justAdded, setJustAdded] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const qtyId = useId();
  const { storageAvailable } = useCart();

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const updateQuantity = (next: number) => {
    setQuantity(Math.max(1, Math.min(99, Math.trunc(next) || 1)));
    setAdded(false);
    setJustAdded(false);
  };

  const handleAddToCart = (event: React.MouseEvent<HTMLButtonElement>) => {
    if(unavailable)return;
    const inDialog = Boolean(event.currentTarget.closest("dialog[open]"));
    addToCart(id, quantity);
    setAdded(true);
    if (!inDialog) {
      flyToCart(event.currentTarget);
      announceCartAdded({
        name: product?.name[locale] || id,
        image: product?.images[0]?.src ?? null,
        quantity,
        locale,
        storageNote: !storageAvailable,
      });
    }
    setJustAdded(false);
    requestAnimationFrame(() => setJustAdded(true));
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setJustAdded(false), 1800);
  };

  return (
    <div className="product-actions">
      {detail && (
        <div className="qty-field">
          <label htmlFor={qtyId}>{c.quantity}</label>
          <div className="qty-stepper" role="group" aria-label={c.quantity}>
            <button
              type="button"
              className="qty-step-btn"
              aria-label={locale === "bn" ? "পরিমাণ কমান" : "Decrease quantity"}
              disabled={unavailable||quantity <= 1}
              onClick={() => updateQuantity(quantity - 1)}
            >
              <Icon name="minus" />
            </button>
            <input
              id={qtyId}
              name={`quantity-${id}`}
              disabled={unavailable}
              aria-label={c.quantity}
              type="number"
              inputMode="numeric"
              min="1"
              max="99"
              value={quantity}
              onChange={(e) => updateQuantity(Number(e.target.value))}
            />
            <button
              type="button"
              className="qty-step-btn"
              aria-label={locale === "bn" ? "পরিমাণ বাড়ান" : "Increase quantity"}
              disabled={unavailable||quantity >= 99}
              onClick={() => updateQuantity(quantity + 1)}
            >
              <Icon name="plus" />
            </button>
          </div>
        </div>
      )}
      <div className="action-row">
        <button
          type="button"
          className="product-action-primary"
          data-just-added={justAdded ? "true" : undefined}
          onClick={handleAddToCart}
          disabled={unavailable}
        >
          {justAdded ? (
            <>
              <span className="cart-add-check" aria-hidden="true">
                <Icon name="check" />
              </span>
              <span className="cart-add-label">{locale === "bn" ? "কার্টে যুক্ত হয়েছে" : "Added to Cart"}</span>
            </>
          ) : (
            <span className="cart-add-label">{unavailable?(locale==='bn'?'স্টকে নেই':'Out of stock'):c.add}</span>
          )}
        </button>
        {unavailable?<button type="button" className="product-action-secondary" disabled>{locale==='bn'?'কোটেশন অনুরোধ':'Request Quotation'}</button>:<Link
          className="product-action-secondary"
          href={`${href(locale, "request")}?entry=product&type=quotation&product=${encodeURIComponent(id)}&quantity=${quantity}`}
        >
          Request Quotation
        </Link>}
        <div className="product-contact">
          <p className="product-contact-label">
            <span>{locale === "bn" ? "সরাসরি জিজ্ঞাসা করুন" : "Ask us directly"}</span>
          </p>
          <div className="product-contact-row">
            <a
              className="product-consultation product-consultation-whatsapp"
              href={inquiryWhatsApp(`${message} Quantity: ${quantity}`) || inquiryEmail(message)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <span className="consult-icon"><Icon name="whatsapp" /></span>
              <span>{contactText(locale, "whatsapp")}</span>
            </a>
            <a
              className="product-consultation product-consultation-email"
              href={inquiryEmail(`${message} Quantity: ${quantity}`)}
            >
              <span className="consult-icon"><Icon name="mail" /></span>
              <span>{contactText(locale, "email")}</span>
            </a>
          </div>
        </div>
      </div>
      {detail && added && (
        <div role="status" className="action-feedback" data-visible="true">
          <span>
            {c.added}
            {!storageAvailable ? ` ${c.storageNote}` : ""}
          </span>
          <Link className="action-feedback-link" href={href(locale, "cart")}>
            {locale === "bn" ? "কার্ট দেখুন" : "View cart"} →
          </Link>
        </div>
      )}
    </div>
  );
}
