"use client";
import { Suspense, type CSSProperties } from "react";
import { brandingDefaults } from "@/lib/branding";
import { dictionaries } from "@/lib/i18n";
import { BrandArtwork } from "./brand-artwork";

export function BrandedLoading({ compact = false }: { compact?: boolean }) {
  const logo = brandingDefaults.loading;
  return (
    <div className={`branded-loading ${compact ? "branded-loading-compact" : ""}`}
      role="status" aria-live="polite" aria-busy="true" data-branded-loading>
      <span className="sr-only">{dictionaries.en.loading}</span>
      <span className="branded-loading-visual" aria-hidden="true">
        <BrandArtwork variants={logo} eager>
          {logo.edgeMask && <span className="brand-edge-light"
            style={{ "--brand-edge-mask": `url("${logo.edgeMask.src}")` } as CSSProperties} />}
        </BrandArtwork>
      </span>
    </div>
  );
}

export function RouteLoading() {
  return <main id="main-content" className="brand-loading-page" aria-busy="true"><Suspense fallback={null}><BrandedLoading /></Suspense></main>;
}
