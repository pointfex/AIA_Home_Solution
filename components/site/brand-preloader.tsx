"use client";

import { Suspense, useEffect, useState, type CSSProperties } from "react";
import {usePathname} from 'next/navigation';
import { brandName, brandingDefaults } from "@/lib/branding";
import { BrandArtwork } from "./brand-artwork";

const MIN_VISIBLE_MS = 680;
const REDUCED_VISIBLE_MS = 220;
const MAX_WAIT_MS = 2400;
const EXIT_MS = 420;

/** Full-viewport architectural splash preloader showing the company logo and brass edge-light sweep on initial page load. */
export function BrandPreloader() {
  return <Suspense fallback={<PreloaderAnimation/>}><RoutePreloader/></Suspense>;
}
function RoutePreloader(){
  const pathname=usePathname();
  return <PreloaderAnimation key={pathname==='/account'||pathname.startsWith('/account/')?pathname:'site'}/>;
}
function PreloaderAnimation() {
  const [phase, setPhase] = useState<"visible" | "leaving" | "gone">("visible");

  useEffect(() => {
    let minDone = false;
    let loadDone = document.readyState === "complete";
    let closed = false;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const minDelay = reduced ? REDUCED_VISIBLE_MS : MIN_VISIBLE_MS;

    let exitTimer: number | undefined;
    const beginExit = () => {
      if (closed) return;
      closed = true;
      setPhase("leaving");
      exitTimer = window.setTimeout(() => setPhase("gone"), reduced ? 160 : EXIT_MS);
    };

    const tryClose = () => {
      if (minDone && loadDone) beginExit();
    };

    const onLoad = () => {
      loadDone = true;
      tryClose();
    };

    if (!loadDone) window.addEventListener("load", onLoad, { once: true });

    const minTimer = window.setTimeout(() => {
      minDone = true;
      tryClose();
    }, minDelay);

    const maxTimer = window.setTimeout(beginExit, reduced ? REDUCED_VISIBLE_MS : MAX_WAIT_MS);

    return () => {
      window.removeEventListener("load", onLoad);
      window.clearTimeout(minTimer);
      window.clearTimeout(maxTimer);
      if (exitTimer !== undefined) window.clearTimeout(exitTimer);
    };
  }, []);

  if (phase === "gone") return null;

  const logo = brandingDefaults.loading;

  return (
    <div
      className={`aia-preloader${phase === "leaving" ? " is-leaving" : ""}`}
      data-brand-preloader=""
      data-state={phase}
      role="status"
      aria-live="polite"
      aria-label={`Loading ${brandName}`}
      aria-hidden={phase === "leaving"}
    >
      <div className="aia-preloader-inner">
        <span className="aia-preloader-mark" aria-hidden="true">
          <BrandArtwork variants={logo} eager>
            {logo.edgeMask && (
              <span
                className="brand-edge-light aia-preloader-edge"
                style={{ "--brand-edge-mask": `url("${logo.edgeMask.src}")` } as CSSProperties}
              />
            )}
          </BrandArtwork>
        </span>
        <span className="aia-preloader-track" aria-hidden="true">
          <span className="aia-preloader-fill" />
        </span>
      </div>
    </div>
  );
}
