"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";

async function copyText(value: string) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      // Fallback below when Clipboard API is blocked.
    }
  }
  const textarea = document.createElement("textarea");
  textarea.value = value;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    textarea.remove();
  }
}

export function RequestSuccessToast({ reference, quotation, printing, onPrintPdf, onDismiss }: {
  reference: string;
  quotation: boolean;
  printing: boolean;
  onPrintPdf: () => void;
  onDismiss: () => void;
}) {
  const titleId = useId();
  const title = quotation ? "Quotation request received" : "Your request has been received";
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !printing) onDismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDismiss, printing]);

  useEffect(() => () => {
    if (copyTimer.current) clearTimeout(copyTimer.current);
  }, []);

  async function handleCopy() {
    if (await copyText(reference)) {
      setCopied(true);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(false), 2500);
    }
  }

  return (
    <div
      className="storefront-career-backdrop"
      role="presentation"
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
          <div className="storefront-career-ref-box storefront-request-ref-box">
            <div className="storefront-request-ref-meta">
              <span>Reference Number</span>
              <strong>{reference}</strong>
            </div>
            <button
              type="button"
              className="button button-outline storefront-ref-copy-btn"
              data-copied={copied || undefined}
              aria-label={copied ? "Reference code copied" : `Copy reference number ${reference}`}
              onClick={handleCopy}
            >
              <Icon name={copied ? "check" : "clipboard"} />
              <span>{copied ? "Copied" : "Copy code"}</span>
            </button>
          </div>
          <p className="content-note">
            Save or copy this reference number for follow-up, and download a PDF copy of your request if needed. Submission does not confirm an appointment until our team contacts you.
          </p>
          <div className="storefront-career-form-footer storefront-request-modal-footer">
            <button type="button" className="button button-outline storefront-request-pdf-btn" onClick={onPrintPdf} disabled={printing}>
              <Icon name="download" />
              <span>{printing ? "Preparing PDF…" : "Download / Save PDF"}</span>
            </button>
            <button type="button" className="button button-gold" onClick={onDismiss} disabled={printing} autoFocus>
              Done &amp; Continue
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
