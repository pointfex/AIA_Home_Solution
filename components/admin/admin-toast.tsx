"use client";

import { useEffect, useRef } from "react";
import { Icon } from "@/components/ui/icon";

const VISIBLE_MS = 4800;

export type AdminToastItem = {
  id: number;
  message: string;
};

function classifyToast(message: string): { kind: "error" | "success"; heading: string } {
  const lower = message.toLowerCase();
  const isError =
    /\b(failed|error|cannot|invalid|required|denied|unavailable|not found|mismatch|stale|conflict|earlier than)\b/.test(
      lower,
    ) ||
    lower.startsWith("please ") ||
    lower.startsWith("add at least") ||
    lower.startsWith("enter a ") ||
    lower.startsWith("every line item") ||
    lower.startsWith("select an eligible") ||
    lower.startsWith("check line item");

  if (isError) return { kind: "error", heading: "Action needed" };
  if (/\bsaved\b|\barchived\b/.test(lower)) return { kind: "success", heading: "Saved successfully" };
  return { kind: "success", heading: "Done" };
}

/** Top-layer admin notification popup matching the storefront CartToast animation and controls. */
export function AdminToast({
  toast,
  onDismiss,
}: {
  toast: AdminToastItem | null;
  onDismiss: () => void;
}) {
  const regionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = regionRef.current as
      | (HTMLDivElement & { showPopover?: () => void; hidePopover?: () => void })
      | null;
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
    if (!toast) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onDismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toast, onDismiss]);

  const meta = toast ? classifyToast(toast.message) : null;

  return (
    <div
      ref={regionRef}
      {...({ popover: "manual" } as Record<string, string>)}
      className="cart-toast-region admin-toast-region"
      role="status"
      aria-live="polite"
    >
      {toast && meta && (
        <div
          key={toast.id}
          className={`cart-toast admin-toast ${meta.kind === "error" ? "is-error" : "is-success"}`}
          style={{ "--toast-ms": `${VISIBLE_MS}ms` } as React.CSSProperties}
        >
          <div className="cart-toast-main">
            <span className="admin-toast-badge" aria-hidden="true">
              <Icon name={meta.kind === "error" ? "close" : "check"} />
            </span>
            <div className="cart-toast-body">
              <p className="cart-toast-title admin-toast-title">{meta.heading}</p>
              <p className="cart-toast-name admin-toast-message">{toast.message}</p>
            </div>
            <button
              type="button"
              className="cart-toast-close"
              aria-label="Dismiss notification"
              onClick={onDismiss}
            >
              <Icon name="close" />
            </button>
          </div>
          <span
            className="cart-toast-progress"
            aria-hidden="true"
            onAnimationEnd={onDismiss}
          />
        </div>
      )}
    </div>
  );
}
