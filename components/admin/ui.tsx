"use client";

import {
  cloneElement,
  isValidElement,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type KeyboardEvent,
} from "react";
import { Icon, type IconName } from "@/components/ui/icon";

let dialogLockCount = 0;
let dialogPreviousOverflow = "";
let dialogPreviousGutter = "";

export function Button({
  children,
  onClick,
  secondary = false,
  disabled = false,
  danger = false,
}: {
  children: ReactNode;
  onClick?: () => void;
  secondary?: boolean;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      className={`a-button ${secondary ? "a-button-secondary" : ""} ${danger ? "a-button-danger-outline" : ""}`}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export function Field({
  label,
  children,
  wide = false,
  error,
}: {
  label: string;
  children: ReactNode;
  wide?: boolean;
  error?: string;
}) {
  const errorId = useId();
  const control = error && isValidElement<{ "aria-describedby"?: string }>(children) && typeof children.type === "string"
    ? cloneElement(children, { "aria-describedby": [children.props["aria-describedby"], errorId].filter(Boolean).join(" ") })
    : children;
  return (
    <label className={`a-field ${wide ? "a-wide" : ""}`}>
      <span>{label}</span>
      {control}
      {error && <small id={errorId} className="a-field-error">{error}</small>}
    </label>
  );
}

export function useDialogFocus(open: boolean) {
  const ref = useRef<HTMLElement>(null);
  function controls(dialog: HTMLElement) {
    return Array.from(dialog.querySelectorAll<HTMLElement>(
      "button,input,textarea,select,a[href],[tabindex],summary",
    )).filter((element) =>
      element.tabIndex >= 0 &&
      !element.matches(":disabled") &&
      element.getClientRects().length > 0 &&
      getComputedStyle(element).visibility === "visible",
    );
  }
  useEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;
    if (dialogLockCount === 0) {
      dialogPreviousOverflow = document.documentElement.style.overflow;
      dialogPreviousGutter = document.documentElement.style.scrollbarGutter;
      if (window.innerWidth > document.documentElement.clientWidth) document.documentElement.style.scrollbarGutter = "stable";
      document.documentElement.style.overflow = "hidden";
    }
    dialogLockCount += 1;
    const previous = document.activeElement;
    (controls(dialog)[0] ?? dialog).focus({ preventScroll: true });
    return () => {
      dialogLockCount = Math.max(0, dialogLockCount - 1);
      if (dialogLockCount === 0) {
        document.documentElement.style.overflow = dialogPreviousOverflow;
        document.documentElement.style.scrollbarGutter = dialogPreviousGutter;
      }
      if (previous instanceof HTMLElement && previous.isConnected) {
        previous.focus({ preventScroll: true });
      }
    };
  }, [open]);
  function onKeyDown(event: KeyboardEvent) {
    const dialog = ref.current;
    if (event.key !== "Tab" || !dialog) return;
    const nodes = controls(dialog);
    const index = nodes.indexOf(document.activeElement as HTMLElement);
    const end = event.shiftKey ? 0 : nodes.length - 1;
    if (index === -1 || index === end) {
      event.preventDefault();
      ((event.shiftKey ? nodes.at(-1) : nodes[0]) ?? dialog).focus();
    }
  }
  return { ref, tabIndex: -1, onKeyDown };
}

export function Empty({
  icon = "layers",
  title,
  children,
  action,
}: {
  icon?: IconName;
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="a-empty">
      <span className="a-empty-icon">
        <Icon name={icon} />
      </span>
      <h3>{title}</h3>
      <p>{children}</p>
      {action}
    </div>
  );
}

export function getFontCss() {
  const rules: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      for (const rule of Array.from(sheet.cssRules)) {
        if (rule instanceof CSSFontFaceRule)
          rules.push(
            rule.cssText.replace(
              /url\(["']?([^)'" ]+)["']?\)/g,
              (_, url) =>
                `url("${new URL(url, sheet.href || location.href).href}")`,
            ),
          );
      }
    } catch {
      /* External stylesheets are not read. */
    }
  }
  return rules.join("\n");
}

export function download(
  name: string,
  text: string,
  type = "application/json",
) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function DocumentPreview({
  html,
  label,
  presentation='review',
  onClose,
}: {
  html: string;
  label: string;
  presentation?: 'review'|'draft'|'issued';
  onClose?: () => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const holder = useRef<HTMLDivElement>(null);
  const resizeDocument = useRef<ResizeObserver | null>(null);
  const [scale, setScale] = useState(0.6);
  const [pageHeight, setPageHeight] = useState(1123);
  const [actualSize, setActualSize] = useState(false);
  useEffect(() => {
    const observer = new ResizeObserver((entries) =>
      setScale(Math.min(1, entries[0].contentRect.width / 794)),
    );
    if (holder.current) observer.observe(holder.current);
    return () => {
      observer.disconnect();
      resizeDocument.current?.disconnect();
    };
  }, []);
  function measureDocument() {
    resizeDocument.current?.disconnect();
    const body = frame.current?.contentDocument?.body;
    if (!body) return;
    const measure = () => setPageHeight(Math.max(1123, Math.ceil(body.getBoundingClientRect().height)));
    measure();
    resizeDocument.current = new ResizeObserver(measure);
    resizeDocument.current.observe(body);
  }
  const zoom = actualSize ? 1 : scale;
  return (
    <section className="a-preview">
      <header>
        <div>
          <span className="a-overline">DOCUMENT PREVIEW</span>
          <h3>{label}</h3>
        </div>
        <div className="a-register-actions">
          {scale < 1 && <Button secondary onClick={() => setActualSize(!actualSize)}>
            {actualSize ? "Fit to width" : "Actual size"}
          </Button>}
          <Button secondary onClick={() => frame.current?.contentWindow?.print()}>
            <Icon name="download" /> Print / Save PDF
          </Button>
          {onClose && (
            <Button secondary onClick={onClose}>
              Close PDF
            </Button>
          )}
        </div>
      </header>
      <div className="a-paper-frame">
        <div ref={holder} className="a-paper-viewport" tabIndex={actualSize && scale < 1 ? 0 : undefined}
          role="region" aria-label={`${label} document`}>
          <div className="a-paper-sheet" style={{ width: 794 * zoom, height: pageHeight * zoom }}>
            <iframe
              ref={frame}
              title={label}
              srcDoc={html}
              onLoad={measureDocument}
              sandbox="allow-same-origin allow-modals"
              style={{
                width: 794,
                height: pageHeight,
                transform: `scale(${zoom})`,
                transformOrigin: "top left",
              }}
            />
          </div>
        </div>
      </div>
      <p className="a-caption">
        {presentation==='issued'?'White A4 · Persisted issued snapshot · Print or save as PDF.':presentation==='draft'?'White A4 · Unapproved draft · Print or save as PDF.':'White A4 · Local draft or DEMO specimen · Print or save as PDF.'}
      </p>
    </section>
  );
}
