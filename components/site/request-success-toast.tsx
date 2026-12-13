"use client";

import { useEffect, useId } from "react";
import { Icon } from "@/components/ui/icon";

export function RequestSuccessToast({ reference, quotation, onDismiss }: {
  reference: string;
  quotation: boolean;
  onDismiss: () => void;
}) {
  const titleId = useId();
  const title = quotation ? "Quotation request received" : "Your request has been received";

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onDismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDismiss]);

  return (
    <div
      className="storefront-career-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onDismiss();
      }}
    >
      <section
        className="storefront-career-modal storefront-confirm-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="storefront-career-confirmation" role="status" aria-live="polite">
          <span className="storefront-career-confirm-badge" aria-hidden="true">
            <Icon name="check" />
          </span>
          <h2 id={titleId} className="subheading">{title}</h2>
          <p>
            Thank you for contacting AIA Home Solutions BD. Our team will review your request and follow up via your preferred contact method.
          </p>
          <div className="storefront-career-ref-box">
            <span>Reference Number</span>
            <strong>{reference}</strong>
          </div>
          <p className="content-note">
            Please keep this reference number for follow-up. Submission does not confirm an appointment until our team contacts you.
          </p>
          <div className="storefront-career-form-footer" style={{ width: "100%", borderTop: "1px solid var(--ui-border)", paddingTop: "12px" }}>
            <button type="button" className="button button-gold" onClick={onDismiss} autoFocus>
              Done / Close
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
