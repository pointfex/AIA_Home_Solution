"use client";

import { useEffect, useRef } from "react";
import { Icon } from "@/components/ui/icon";
import type { Locale } from "@/lib/i18n";

export function RequestSuccessToast({ reference, quotation, locale, onDismiss }: {
  reference: string;
  quotation: boolean;
  locale: Locale;
  onDismiss: () => void;
}) {
  const region = useRef<HTMLDivElement>(null);
  const bn = locale === "bn";
  const title = quotation
    ? (bn ? "কোটেশনের অনুরোধ পাঠানো হয়েছে" : "Quotation request sent")
    : (bn ? "আপনার অনুরোধ পাঠানো হয়েছে" : "Your request has been sent");
  const close = bn ? "বন্ধ করুন" : "Dismiss";

  useEffect(() => {
    const el = region.current;
    if (!el) return;
    try { el.showPopover?.(); } catch { /* Fixed-position fallback. */ }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onDismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [reference, onDismiss]);

  return <div ref={region} popover="manual" className="cart-toast-region request-success-toast" role="status" aria-live="polite" aria-atomic="true">
    <div className="cart-toast">
      <div className="cart-toast-main">
        <span className="cart-toast-badge" aria-hidden="true"><Icon name="check" /></span>
        <div className="cart-toast-body">
          <p className="cart-toast-title">{title}</p>
          <p className="cart-toast-name">{bn ? "রেফারেন্স" : "Reference"}: {reference}</p>
          <p className="cart-toast-note">{bn ? "AIA আপনার অনুরোধ পর্যালোচনা করে যোগাযোগ করবে। এটি অ্যাপয়েন্টমেন্টের নিশ্চয়তা নয়।" : "AIA will review your request and follow up. This does not confirm an appointment."}</p>
        </div>
        <button type="button" className="cart-toast-close" aria-label={close} onClick={onDismiss}><Icon name="close" /></button>
      </div>
      <div className="cart-toast-actions">
        <button type="button" className="cart-toast-primary" onClick={onDismiss}>{bn ? "ঠিক আছে" : "Got it"}<Icon name="check" /></button>
      </div>
    </div>
  </div>;
}
