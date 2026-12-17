"use client";

import {
  createContext,
  useCallback,
  useContext,
  useId,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Button, useDialogFocus } from "./ui";

export type ConfirmOptions = {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "primary" | "danger";
  reasonRequired?: boolean;
  onConfirm: (reason: string) => void | Promise<void>;
  onCancel?: () => void;
};

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  busyLabel = "Please wait…",
  variant = "primary",
  busy = false,
  reasonRequired = false,
  reason = "",
  onReasonChange,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  busyLabel?: string;
  variant?: "primary" | "danger";
  busy?: boolean;
  reasonRequired?: boolean;
  reason?: string;
  onReasonChange?: (value:string) => void;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const titleId = useId();
  const messageId = useId();
  const dialog = useDialogFocus(open);

  if (!open) return null;

  return createPortal(
    <div
      className="a-modal-backdrop a-confirm-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel();
      }}
    >
      <section
        {...dialog}
        className="a-modal a-confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={messageId}
        onKeyDown={(event) => {
          dialog.onKeyDown(event);
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            if (!busy) onCancel();
          }
        }}
      >
        <header>
          <h2 id={titleId}>{title}</h2>
        </header>
        <div className="a-confirm-body">
          <p id={messageId}>{message}</p>
          {reasonRequired&&<label className="a-wide">Reason for deletion<textarea name="deleteReason" rows={3} maxLength={500} value={reason} onChange={event=>onReasonChange?.(event.target.value)} placeholder="Explain why this order is being removed from the accounts" required /></label>}
        </div>
        <footer className="a-modal-footer a-confirm-actions">
          <Button secondary disabled={busy} onClick={onCancel}>
            {cancelLabel}
          </Button>
          <button
            type="button"
            className={`a-button ${variant === "danger" ? "a-button-danger" : ""}`}
            disabled={busy||(reasonRequired&&reason.trim().length<5)}
            onClick={onConfirm}
          >
            {busy ? busyLabel : confirmLabel}
          </button>
        </footer>
      </section>
    </div>,
    document.body,
  );
}

const ConfirmContext = createContext<((options: ConfirmOptions) => void) | null>(
  null,
);

export function useConfirm() {
  const ctx = useContext(ConfirmContext);
  if (!ctx) {
    throw new Error("useConfirm must be used inside ConfirmDialogProvider.");
  }
  return ctx;
}

export function ConfirmDialogProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<ConfirmOptions | null>(null);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState("");

  const openConfirm = useCallback((options: ConfirmOptions) => {
    setReason("");
    setPending(options);
  }, []);

  async function handleConfirm() {
    if (!pending || busy) return;
    setBusy(true);
    try {
      await pending.onConfirm(reason.trim());
    } finally {
      setBusy(false);
      setPending(null);
    }
  }

  return (
    <ConfirmContext.Provider value={openConfirm}>
      {children}
      <ConfirmDialog
        open={!!pending}
        title={pending?.title || ""}
        message={pending?.message || ""}
        confirmLabel={pending?.confirmLabel}
        cancelLabel={pending?.cancelLabel}
        variant={pending?.variant}
        busy={busy}
        reasonRequired={pending?.reasonRequired}
        reason={reason}
        onReasonChange={setReason}
        onConfirm={() => void handleConfirm()}
        onCancel={() => {
          if (!busy) {
            const cancelled = pending;
            setPending(null);
            cancelled?.onCancel?.();
          }
        }}
      />
    </ConfirmContext.Provider>
  );
}

