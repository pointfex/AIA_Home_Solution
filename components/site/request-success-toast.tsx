"use client";

import { useEffect, useRef } from "react";
import { Icon } from "@/components/ui/icon";

export function RequestSuccessToast({ reference, quotation, onDismiss }: {
  reference: string;
  quotation: boolean;
  onDismiss: () => void;
}) {
  const region = useRef<HTMLDivElement>(null);
  const title = quotation ? "Quotation request sent" : "Your request has been sent";
  const close = "Dismiss";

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
          <p className="cart-toast-name">Reference: {reference}</p>
          <p className="cart-toast-note">AIA will review your request and follow up. This does not confirm an appointment.</p>
        </div>
        <button type="button" className="cart-toast-close" aria-label={close} onClick={onDismiss}><Icon name="close" /></button>
      </div>
      <div className="cart-toast-actions">
        <button type="button" className="cart-toast-primary" onClick={onDismiss}>Got it<Icon name="check" /></button>
      </div>
    </div>
  </div>;
}
