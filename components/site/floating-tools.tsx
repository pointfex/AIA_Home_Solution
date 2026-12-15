"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLayoutEffect, useId, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { whatsappUrl } from "@/lib/whatsapp";
import { storefrontOffice } from "@/lib/storefront-content";
import { usePublished } from "./published-provider";
import { ThemeToggle } from "./theme-toggle";
import { CartToast } from "./cart-toast";

const protectedControls =
  'footer a, .info-page :is(a, h1, h2, .info-hero p, .info-section-text p, .info-section li), main form :is(input:not([type="hidden"]), select, textarea, button), main :is(.button, .storefront-button, .storefront-video-toggle, .storefront-section-head p, .storefront-section-link, .storefront-hero-description, .product-actions button, .product-actions a, .pagination button, .pagination a, [class*="pagination"] button, [class*="pagination"] a)';

function cornerBottom(width: number, height: number, right: number, minimumBottom: number, obstacles: DOMRect[]) {
  const topLimit = 80;
  let top = window.innerHeight - minimumBottom - height;
  const blocking = obstacles.filter((rect) => rect.right > right - width - 8 && rect.left < right + 8);
  for (const rect of blocking.toSorted((a, b) => b.top - a.top)) {
    if (top < rect.bottom + 8 && top + height > rect.top - 8) top = rect.top - height - 8;
  }
  return top >= topLimit ? window.innerHeight - top - height : null;
}

function ContactDock() {
  const site = usePublished();
  const { company } = site;
  const chat = whatsappUrl(storefrontOffice(site, "en").whatsapp, company.contact.whatsappMessage.en);
  const id = useId();
  const [open, setOpen] = useState(false);
  const [inline, setInline] = useState(false);
  const root = useRef<HTMLElement>(null);
  const dock = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);

  function dismiss(restoreFocus = true) {
    setOpen(false);
    setInline(false);
    if (restoreFocus) trigger.current?.focus({ preventScroll: true });
  }

  useLayoutEffect(() => {
    let frame = 0;
    let layoutChanged = false;
    function place() {
      if (!root.current || !dock.current || !dock.current.offsetWidth) return;
      const box = dock.current.getBoundingClientRect();
      const obstacles = Array.from(document.querySelectorAll(protectedControls)).flatMap((control) => {
        if (root.current?.contains(control) || !control.getClientRects().length) return [];
        const rect = control.getBoundingClientRect();
        return rect.bottom > 0 && rect.top < window.innerHeight ? [rect] : [];
      });
      const bottom = cornerBottom(box.width, box.height, box.right, 20, obstacles);
      dock.current.style.setProperty("--dock-offset", bottom === null ? "" : `${bottom}px`);
      dock.current.toggleAttribute("data-obstructed", bottom === null && !open);

      if (open && panel.current && !layoutChanged) {
        const height = panel.current.offsetHeight;
        const width = Math.min(320, window.innerWidth - 40);
        const position = bottom === null ? null : cornerBottom(width, height, box.right, bottom + box.height + 8, obstacles);
        panel.current.style.setProperty("--chat-offset", position === null ? "" : `${position}px`);
        if (position === null) {
          layoutChanged = true;
          setInline(true);
        }
      }
    }
    function schedule() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(place);
    }
    place();
    const observer = new ResizeObserver(schedule);
    observer.observe(document.body);
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, { passive: true, capture: true });
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule, true);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (open && inline) panel.current?.scrollIntoView({ block: "end", behavior: "instant" });
  }, [open, inline]);

  useLayoutEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) dismiss(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape" && !event.defaultPrevented) dismiss(root.current?.contains(document.activeElement));
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <aside className="site-quick-tools" aria-label="Website tools" ref={root} data-inline={inline || undefined}>
      <div className="site-quick-dock" ref={dock}>
        <ThemeToggle className="site-quick-theme" />
        {chat ? (
          <a className="site-chat-trigger" href={chat} target="_blank" rel="noopener noreferrer" aria-label="Chat on WhatsApp">
            <Icon name="whatsapp" />
          </a>
        ) : (
          <button type="button" className="site-chat-trigger" ref={trigger} aria-label="WhatsApp contact"
            aria-expanded={open} aria-controls={id} onClick={() => open ? dismiss() : setOpen(true)}>
            <Icon name="whatsapp" />
          </button>
        )}
      </div>
      <section id={id} className="site-chat-card" ref={panel} hidden={!open} aria-labelledby={`${id}-title`}>
        <div className="site-chat-heading">
          <h2 id={`${id}-title`}>AI Home Solution BD Limited</h2>
          <button type="button" aria-label="Close WhatsApp contact" onClick={() => dismiss()}><Icon name="close" /></button>
        </div>
        <p>WhatsApp contact is currently unavailable.</p>
        <Link className="site-chat-action" href="/contact" onNavigate={() => dismiss(false)}>Contact Us</Link>
      </section>
    </aside>
  );
}

export function FloatingTools() {
  return <><ContactDock key={usePathname()} /><CartToast /></>;
}
