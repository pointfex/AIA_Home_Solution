"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { z } from "zod";
import Image from "@/components/ui/image";
import { Icon } from "@/components/ui/icon";
import { readBannerSlides } from "@/lib/business/homepage-segments";
import type { homepageSectionsSchema } from "@/lib/business/validation";

type Content = NonNullable<z.infer<typeof homepageSectionsSchema>["futureTheme"]>;
type Slide = { id: string; image: string; alt: string };

function BannerCarousel({ id, label, slides, style }: { id: string; label: string; slides: Slide[]; style?: CSSProperties }) {
  const track = useRef<HTMLDivElement>(null);
  const dots = useRef<HTMLDivElement>(null);
  const current = useRef(0);
  const drag = useRef<{ x: number; left: number } | null>(null);
  const [active, setActive] = useState(0);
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
    const node = dots.current, button = node?.children[active] as HTMLElement | undefined;
    if (node && button) node.scrollTo({ left: button.offsetLeft - (node.clientWidth - button.offsetWidth) / 2, behavior: "instant" });
  }, [active]);
  function show(index: number) {
    const node = track.current;
    if (!node) return;
    const target = (index + slides.length) % slides.length;
    node.scrollTo({ left: target * node.clientWidth, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }
  return <section id={id} style={style} className="storefront-banner-carousel" aria-label={label} aria-roledescription="carousel">
    <div id={`${id}-track`} className="storefront-banner-track" ref={track} tabIndex={slides.length > 1 ? 0 : undefined} role="group" aria-label="Banner images"
      onScroll={event => {
        const node = event.currentTarget;
        current.current = Math.min(slides.length - 1, Math.max(0, Math.round(node.scrollLeft / Math.max(1, node.clientWidth))));
        setActive(current.current);
      }}
      onPointerDown={event => {
        if (event.pointerType !== "mouse" || event.button !== 0 || slides.length < 2) return;
        drag.current = { x: event.clientX, left: event.currentTarget.scrollLeft };
        event.currentTarget.setPointerCapture(event.pointerId);
        event.currentTarget.dataset.dragging = "true";
      }}
      onPointerMove={event => {
        if (drag.current) event.currentTarget.scrollLeft = drag.current.left + drag.current.x - event.clientX;
      }}
      onLostPointerCapture={event => {
        drag.current = null;
        delete event.currentTarget.dataset.dragging;
        show(Math.round(event.currentTarget.scrollLeft / Math.max(1, event.currentTarget.clientWidth)));
      }}
      onKeyDown={event => {
        if (event.target !== event.currentTarget) return;
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") { event.preventDefault(); show(active + (event.key === "ArrowLeft" ? -1 : 1)); }
        if (event.key === "Home" || event.key === "End") { event.preventDefault(); show(event.key === "Home" ? 0 : slides.length - 1); }
      }}>
      {slides.map((slide, index) => <div key={slide.id} className="storefront-banner-slide" role="group" aria-roledescription="slide" aria-label={`${index + 1} of ${slides.length}`} aria-hidden={index !== active}>
        <Image src={slide.image} alt={slide.alt} fill sizes="100vw" loading={index === 0 ? "eager" : "lazy"} draggable={false} />
      </div>)}
    </div>
    {slides.length > 1 && <>
      <button type="button" className="storefront-banner-arrow is-previous" aria-label="Previous banner" aria-controls={`${id}-track`} onClick={() => show(active - 1)}><Icon name="chevron" /></button>
      <button type="button" className="storefront-banner-arrow is-next" aria-label="Next banner" aria-controls={`${id}-track`} onClick={() => show(active + 1)}><Icon name="chevron" /></button>
      <div ref={dots} className="storefront-banner-dots" role="group" aria-label="Choose a banner">
        {slides.map((slide, index) => <button key={slide.id} type="button" aria-label={`Show banner ${index + 1}`} aria-controls={`${id}-track`} aria-current={index === active ? "true" : undefined} onClick={() => show(index)}><span /></button>)}
      </div>
      <span className="sr-only" role="status" aria-live="polite">Banner {active + 1} of {slides.length}</span>
    </>}
  </section>;
}

export function HomeBanner({ id, label = "Banner carousel", content, style }: { id: string; label?: string; content: Content; style?: CSSProperties }) {
  const slides = readBannerSlides(content).filter((slide): slide is Slide => Boolean(slide.image));
  if (!slides.length) return null;
  return <BannerCarousel key={slides.map(slide => `${slide.id}:${slide.image}`).join("|")} id={id} label={label} slides={slides} style={style} />;
}
