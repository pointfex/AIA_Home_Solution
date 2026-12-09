"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { media } from "@/lib/public-content";
import { usePublished, useSiteCopy } from "./published-provider";

function youtubeVideoId(value: unknown) {
  if (typeof value !== "string" || !value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    const [, segment, id] = url.pathname.split("/");
    let videoId: string | null = null;
    if (url.hostname === "youtu.be") videoId = segment ?? null;
    if (["www.youtube.com", "youtube.com", "m.youtube.com", "www.youtube-nocookie.com", "youtube-nocookie.com"].includes(url.hostname)) {
      if (url.pathname === "/watch") videoId = url.searchParams.get("v");
      else if (["embed", "shorts", "live"].includes(segment)) videoId = id ?? null;
    }
    return videoId && /^[\w-]{11}$/.test(videoId) ? videoId : null;
  } catch {
    return null;
  }
}

export function Hero() {
  const { company, pages } = usePublished();
  const copy = useSiteCopy("en");
  const image = pages.home?.en?.body.heroImage || media.home.src;
  const videoId = youtubeVideoId(pages["home-video"]?.en?.body.copy.heroDescription)
    || youtubeVideoId(company.socialLinks.youtubeUrl);
  const [prefersMotion, setPrefersMotion] = useState(false);
  const [playbackChoice, setPlaybackChoice] = useState<boolean>();
  const playing = Boolean(videoId && (playbackChoice ?? prefersMotion));

  useEffect(() => {
    if (!videoId) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncPreference = () => setPrefersMotion(!motion.matches);
    syncPreference();
    motion.addEventListener("change", syncPreference);
    return () => motion.removeEventListener("change", syncPreference);
  }, [videoId]);

  return (
    <section className="storefront-hero" aria-labelledby="storefront-hero-title">
      <div className="storefront-hero-backdrop" aria-hidden="true">
        <Image src={image} alt="" fill sizes="100vw" fetchPriority="high" loading="eager" />
      </div>
      <div className="storefront-wrap storefront-hero-inner" data-playing={playing}>
        <div className="storefront-hero-copy">
          <p className="storefront-eyebrow">{copy.intro}</p>
          <h1 id="storefront-hero-title">{copy.heroTitle} {copy.heroAccent}</h1>
          <p className="storefront-hero-description">{copy.heroDescription}</p>
          <div className="storefront-hero-actions">
            <Link className="storefront-button" href="/en/products">Explore Catalogs <Icon name="arrow" /></Link>
            <Link className="storefront-button storefront-button-outline" href="/en/request?entry=direct&type=quotation">Request Quotation</Link>
          </div>
        </div>
        {videoId && (
          <div className="storefront-hero-media">
            {playing && (
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&mute=1&loop=1&playlist=${videoId}&playsinline=1`}
                title="AI Home Solution BD Limited hero video"
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
              />
            )}
            <button className="storefront-video-toggle" type="button" onClick={() => setPlaybackChoice(!playing)}>
              <Icon name={playing ? "pause" : "play"} /> {playing ? "Stop video" : "Play video"}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
