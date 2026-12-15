"use client";

import Link from "next/link";
import { useId, useRef, useState } from "react";
import Image from "@/components/ui/image";
import { Icon, type IconName } from "@/components/ui/icon";

type Space = {
  id: string;
  title: string;
  description: string;
  href: string;
  icon: IconName;
  photo?: { src: string; alt: string };
};

export function SpaceCarousel({ spaces }: { spaces: Space[] }) {
  const galleryId = useId();
  const [selectedId, setSelectedId] = useState<string>();
  const pointer = useRef<{ id: number; x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const count = spaces.length;
  const index = Math.max(0, spaces.findIndex(({ id }) => id === selectedId));
  const active = spaces[index];
  if (!active) return null;

  function selectNext(direction: number) {
    setSelectedId(spaces[(index + direction + count) % count].id);
  }

  return (
    <div className="storefront-space-carousel" role="group" aria-roledescription="carousel" aria-label="Explore spaces">
      <div
        className="storefront-space-stage"
        id={galleryId}
        onPointerDown={event => {
          swiped.current = false;
          if (count > 1 && event.isPrimary && event.pointerType === "touch") {
            pointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
          }
        }}
        onPointerUp={event => {
          const start = pointer.current;
          if (!start || start.id !== event.pointerId) return;
          pointer.current = null;
          const dx = event.clientX - start.x;
          const dy = event.clientY - start.y;
          if (Math.abs(dx) >= 44 && Math.abs(dx) > Math.abs(dy) * 1.4) {
            swiped.current = true;
            selectNext(dx < 0 ? 1 : -1);
          }
        }}
        onPointerCancel={() => { pointer.current = null; }}
        onClickCapture={event => {
          if (swiped.current && event.detail > 0) event.preventDefault();
          swiped.current = false;
        }}
      >
        {spaces.map(({ id, title, description, href, photo, icon }, position) => {
          const forward = (position - index + count) % count;
          const offset = forward > count / 2 ? forward - count : forward;
          if (Math.abs(offset) > 2) return null;
          const artwork = (
            <div className="storefront-space-art" data-space={id}>
              {photo
                ? <Image src={photo.src} alt={offset === 0 ? photo.alt : ""} fill sizes="(max-width: 700px) 76vw, 400px" />
                : <Icon name={icon} />}
            </div>
          );
          return offset === 0 ? (
            <Link key={id} href={href} className="storefront-space-link" aria-labelledby={`home-space-${id}`}
              aria-describedby={description ? `home-space-desc-${id}` : undefined}>
              {artwork}
              <div className="storefront-space-caption">
                <div>
                  <h3 id={`home-space-${id}`}>{title}</h3>
                  {description && <p id={`home-space-desc-${id}`}>{description}</p>}
                </div>
                <span className="storefront-space-arrow"><Icon name="arrow" /></span>
              </div>
            </Link>
          ) : (
            <div key={id} className="storefront-space-preview" data-offset={offset} aria-hidden="true">{artwork}</div>
          );
        })}
      </div>
      {count > 1 && (
        <div className="storefront-space-controls" onKeyDown={event => {
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          event.preventDefault();
          selectNext(event.key === "ArrowLeft" ? -1 : 1);
        }}>
          <button type="button" className="storefront-hscroll-btn storefront-space-step"
            aria-label="Previous space" aria-controls={galleryId} onClick={() => selectNext(-1)}>
            <Icon name="chevron" />
          </button>
          <p className="storefront-space-position" aria-live="polite" aria-atomic="true">
            <span aria-hidden="true">{index + 1} / {count}</span>
            <span className="sr-only">{active.title}, {index + 1} of {count}</span>
          </p>
          <button type="button" className="storefront-hscroll-btn storefront-space-step is-next"
            aria-label="Next space" aria-controls={galleryId} onClick={() => selectNext(1)}>
            <Icon name="chevron" />
          </button>
        </div>
      )}
    </div>
  );
}
