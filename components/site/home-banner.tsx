"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import type { z } from "zod";
import Image from "@/components/ui/image";
import { readBannerSlides } from "@/lib/business/homepage-segments";
import { homepageBannerSlideSchema, type homepageSectionsSchema } from "@/lib/business/validation";

type Content = NonNullable<z.infer<typeof homepageSectionsSchema>["futureTheme"]>;
type Slide = { id: string; image: string; alt: string; href?: string };

function BannerCarousel({ id, label, slides, style }: { id: string; label: string; slides: Slide[]; style?: CSSProperties }) {
  const track = useRef<HTMLDivElement>(null);
  const current = useRef(0);
  const gesture = useRef<{ x: number; y: number; left: number; started: number; moved: boolean; mouse: boolean } | null>(null);
  const suppressClick = useRef(false);
  const [active, setActive] = useState(0);
  const [holding, setHolding] = useState(false);
  const [keyboardFocus, setKeyboardFocus] = useState(false);
  const [canAutoplay, setCanAutoplay] = useState(false);

  const show = useCallback((index: number) => {
    const node = track.current;
    if (!node) return;
    const target = (index + slides.length) % slides.length;
    const instant = window.matchMedia("(prefers-reduced-motion: reduce)").matches || Math.abs(target - current.current) > 1;
    node.scrollTo({ left: target * node.clientWidth, behavior: instant ? "instant" : "smooth" });
  }, [slides.length]);

  useEffect(() => {
    const node = track.current;
    if (!node) return;
    let width = node.clientWidth;
    const observer = new ResizeObserver(() => {
      if (node.clientWidth === width) return;
      width = node.clientWidth;
      node.scrollTo({ left: current.current * width, behavior: "instant" });
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const node = track.current;
    if (!node) return;
    let visible = false;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setCanAutoplay(visible && !document.hidden && !motion.matches);
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); });
    observer.observe(node);
    document.addEventListener("visibilitychange", sync);
    motion.addEventListener("change", sync);
    return () => { observer.disconnect(); document.removeEventListener("visibilitychange", sync); motion.removeEventListener("change", sync); };
  }, []);

  useEffect(() => {
    if (slides.length < 2 || !canAutoplay || holding || keyboardFocus) return;
    const timer = window.setTimeout(() => show(current.current + 1), 5000);
    return () => window.clearTimeout(timer);
  }, [active, slides.length, canAutoplay, holding, keyboardFocus, show]);

  function release() {
    const pressed = gesture.current;
    if (!pressed) return;
    suppressClick.current = pressed.moved || performance.now() - pressed.started >= 400;
    gesture.current = null;
    setHolding(false);
    if (track.current) delete track.current.dataset.dragging;
    if (pressed.mouse && pressed.moved && track.current) show(Math.round(track.current.scrollLeft / Math.max(1, track.current.clientWidth)));
  }

  return <section id={id} style={style} className="storefront-banner-carousel" aria-label={label} aria-roledescription="carousel">
    <div id={`${id}-track`} className="storefront-banner-track" ref={track} tabIndex={slides.length > 1 ? 0 : undefined} role="group" aria-label="Banner images" aria-describedby={slides.length > 1 ? `${id}-instructions` : undefined}
      onScroll={event => {
        const node = event.currentTarget;
        current.current = Math.min(slides.length - 1, Math.max(0, Math.round(node.scrollLeft / Math.max(1, node.clientWidth))));
        setActive(current.current);
      }}
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0) return;
        const node = event.currentTarget;
        setHolding(true);
        setKeyboardFocus(false);
        suppressClick.current = false;
        gesture.current = { x: event.clientX, y: event.clientY, left: node.scrollLeft, started: performance.now(), moved: false, mouse: event.pointerType === "mouse" };
        node.scrollTo({ left: node.scrollLeft, behavior: "instant" });
        if (event.pointerType === "mouse") {
          const target = event.target instanceof Element ? event.target.closest("a") ?? node : node;
          target.setPointerCapture(event.pointerId);
          node.dataset.dragging = "true";
        }
      }}
      onPointerMove={event => {
        const pressed = gesture.current;
        if (!pressed) return;
        if (Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > 8) pressed.moved = true;
        if (pressed.mouse) event.currentTarget.scrollLeft = pressed.left + pressed.x - event.clientX;
      }}
      onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}
      onClickCapture={event => { if (event.detail !== 0 && suppressClick.current) { event.preventDefault(); event.stopPropagation(); } }}
      onContextMenu={event => { if (gesture.current) event.preventDefault(); }}
      onFocusCapture={event => { if (event.target.matches(":focus-visible")) setKeyboardFocus(true); }}
      onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget)) setKeyboardFocus(false); }}
      onKeyDown={event => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key) || slides.length < 2) return;
        event.preventDefault();
        event.currentTarget.focus({ preventScroll: true });
        setKeyboardFocus(true);
        if (event.key === "Home" || event.key === "End") show(event.key === "Home" ? 0 : slides.length - 1);
        else show(active + (event.key === "ArrowLeft" ? -1 : 1));
      }}>
      {slides.map((slide, index) => {
        const destination = homepageBannerSlideSchema.shape.href.safeParse(slide.href);
        const href = destination.success ? destination.data : undefined;
        const media = <Image src={slide.image} alt={slide.alt} fill sizes="(min-width: 1296px) 1200px, 100vw" loading={index === 0 ? "eager" : "lazy"} draggable={false} />;
        return <div key={slide.id} className="storefront-banner-slide" role="group" aria-roledescription="slide" aria-label={`${index + 1} of ${slides.length}`} aria-hidden={index !== active} inert={index !== active}>
          {href ? <Link href={href} prefetch={false} draggable={false} aria-label={slide.alt || `Open banner ${index + 1}`}>{media}</Link> : media}
        </div>;
      })}
    </div>
    {slides.length > 1 && <span id={`${id}-instructions`} className="sr-only">When motion is allowed, banners change every five seconds while visible. Press and hold to pause. Use Left and Right arrow keys or Home and End to browse; keyboard focus pauses automatic changes.</span>}
    <span className="sr-only" role="status" aria-live={keyboardFocus ? "polite" : "off"}>Banner {active + 1} of {slides.length}</span>
  </section>;
}

export function HomeBanner({ id, label = "Banner carousel", content, style }: { id: string; label?: string; content: Content; style?: CSSProperties }) {
  const slides = readBannerSlides(content).filter((slide): slide is Slide => Boolean(slide.image));
  if (!slides.length) return null;
  return <BannerCarousel key={slides.map(slide => `${slide.id}:${slide.image}`).join("|")} id={id} label={label} slides={slides} style={style} />;
}
