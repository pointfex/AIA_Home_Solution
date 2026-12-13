"use client";
import Image from "@/components/ui/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { CART_ADDED_EVENT, type CartAddedDetail } from "@/lib/cart-fly";
import { href } from "@/lib/i18n";

const VISIBLE_MS = 5600;
const copy = {
  en: { title: "Added to your consultation cart", view: "View cart", more: "Continue browsing", close: "Dismiss", qty: "Qty", note: "Saved for this visit only; your browser storage is unavailable." },
  bn: { title: "আপনার কনসালটেশন কার্টে যুক্ত হয়েছে", view: "কার্ট দেখুন", more: "ব্রাউজ চালিয়ে যান", close: "বন্ধ করুন", qty: "পরিমাণ", note: "শুধু এই ভিজিটের জন্য সংরক্ষিত; ব্রাউজার স্টোরেজ পাওয়া যাচ্ছে না।" },
} as const;

/** @purpose Global add-to-cart confirmation popup: appears after the fly animation, the progress bar pauses on hover/focus and dismisses it when it ends. */
export function CartToast() {
  const [toast, setToast] = useState<(CartAddedDetail & { id: number }) | null>(null);
  const regionRef = useRef<HTMLDivElement>(null);
  const delay = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seq = useRef(0);

  useEffect(() => {
    const el = regionRef.current as (HTMLDivElement & { showPopover?: () => void; hidePopover?: () => void }) | null;
    if (!el) return;
    try {
      if (toast) {
        if (el.matches(":popover-open")) el.hidePopover?.();
        el.showPopover?.();
      } else if (el.matches(":popover-open")) {
        el.hidePopover?.();
      }
    } catch {
      // Fallback cleanly when Popover API is unavailable.
    }
  }, [toast]);

  useEffect(() => {
    const onAdded = (event: Event) => {
      const detail = (event as CustomEvent<CartAddedDetail>).detail;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (delay.current) clearTimeout(delay.current);
      // Let the thumbnail finish flying into the header cart first.
      delay.current = setTimeout(() => {
        setToast({ ...detail, id: ++seq.current });
      }, reduced ? 0 : 640);
    };
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setToast(null);
    window.addEventListener(CART_ADDED_EVENT, onAdded);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener(CART_ADDED_EVENT, onAdded);
      window.removeEventListener("keydown", onKey);
      if (delay.current) clearTimeout(delay.current);
    };
  }, []);

  const c = toast ? copy[toast.locale] : copy.en;
  return (
    <div ref={regionRef} {...({ popover: "manual" } as Record<string, string>)} className="cart-toast-region" role="status" aria-live="polite">
      {toast && (
        <div
          key={toast.id}
          className="cart-toast"
          style={{ "--toast-ms": `${VISIBLE_MS}ms` } as React.CSSProperties}
        >
          <div className="cart-toast-main">
            <span className="cart-toast-badge" aria-hidden="true">
              <Icon name="check" />
            </span>
            {toast.image && <Image className="cart-toast-thumb" src={toast.image} alt="" width={56} height={56} />}
            <div className="cart-toast-body">
              <p className="cart-toast-title">{c.title}</p>
              <p className="cart-toast-name">
                {toast.name} <span>· {c.qty} {toast.quantity}</span>
              </p>
              {toast.storageNote && <p className="cart-toast-note">{c.note}</p>}
            </div>
            <button type="button" className="cart-toast-close" aria-label={c.close} onClick={() => setToast(null)}>
              <Icon name="close" />
            </button>
          </div>
          <div className="cart-toast-actions">
            <Link className="cart-toast-primary" href={href(toast.locale, "cart")} onClick={() => setToast(null)}>
              {c.view} <span aria-hidden="true">→</span>
            </Link>
            <button type="button" className="cart-toast-secondary" onClick={() => setToast(null)}>
              {c.more}
            </button>
          </div>
          <span className="cart-toast-progress" aria-hidden="true" onAnimationEnd={() => setToast(null)} />
        </div>
      )}
    </div>
  );
}
