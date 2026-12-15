"use client";

import Image from "@/components/ui/image";
import Link from "next/link";
import Script from "next/script";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { homepagePresentation } from "@/lib/storefront-content";
import { usePublished } from "./published-provider";

type YouTubePlayer = {
  mute: () => void;
  playVideo: () => void;
  getPlayerState: () => number;
  destroy: () => void;
};
type YouTubeWindow = Window & {
  YT?: {
    Player?: new (iframe: HTMLIFrameElement, options: { events: {
      onReady: (event: { target: YouTubePlayer }) => void;
      onStateChange: (event: { data: number }) => void;
      onError: () => void;
      onAutoplayBlocked: () => void;
    } }) => YouTubePlayer;
  };
};

function HeroVideo({ videoId, onFailure }: { videoId: string; onFailure: () => void }) {
  const container = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const host = container.current;
    if (!host) return;

    const params = new URLSearchParams({
      autoplay: "1", mute: "1", loop: "1", playlist: videoId,
      controls: "0", modestbranding: "1", rel: "0", playsinline: "1",
      disablekb: "1", iv_load_policy: "3", cc_load_policy: "0",
      enablejsapi: "1", origin: window.location.origin,
    });
    const iframe = document.createElement("iframe");
    iframe.src = `https://www.youtube-nocookie.com/embed/${videoId}?${params}`;
    iframe.title = "AI Home Solution BD Limited hero video";
    iframe.tabIndex = -1;
    iframe.allow = "autoplay; encrypted-media";
    iframe.addEventListener("error", onFailure);
    host.append(iframe);

    let active = true;
    let player: YouTubePlayer | undefined;
    const deadline = window.setTimeout(onFailure, 12_000);
    function syncPlayback(state: number) {
      if (!active) return;
      const playing = state === 1; // YouTube's PLAYING state
      if (playing) window.clearTimeout(deadline);
      setReady(playing);
    }
    // The external loader can finish before the player constructor is available.
    const waitForPlayer = window.setInterval(() => {
      const Player = (window as YouTubeWindow).YT?.Player;
      if (!Player) return;
      window.clearInterval(waitForPlayer);
      try {
        player = new Player(iframe, { events: {
          onReady: ({ target }) => {
            if (!active) return;
            target.mute();
            target.playVideo();
            syncPlayback(target.getPlayerState());
          },
          onStateChange: ({ data }) => syncPlayback(data),
          onError: () => { if (active) onFailure(); },
          onAutoplayBlocked: () => { if (active) onFailure(); },
        } });
      } catch {
        onFailure();
      }
    }, 100);

    return () => {
      active = false;
      window.clearTimeout(deadline);
      window.clearInterval(waitForPlayer);
      iframe.removeEventListener("error", onFailure);
      player?.destroy();
      iframe.remove();
    };
  }, [videoId, onFailure]);

  return <>
    <Script src="https://www.youtube.com/iframe_api" strategy="afterInteractive" onError={onFailure} />
    <div ref={container} className="storefront-hero-player" data-ready={ready} aria-hidden="true" />
  </>;
}

export function Hero({ preview }: { preview?: ReturnType<typeof homepagePresentation> } = {}) {
  const site = usePublished();
  const { eyebrow, headline, subtitle, primaryCta, secondaryCta, image, videoId } = preview ?? homepagePresentation(site);
  const previewTitle = useId();
  const titleId = preview ? previewTitle : "storefront-hero-title";
  const Heading = preview ? "h3" : "h1";
  const [failedVideoId, setFailedVideoId] = useState<string | null>(null);
  const [motionAllowed, setMotionAllowed] = useState(false);
  const [playbackChoice, setPlaybackChoice] = useState<boolean>();
  const playing = Boolean(videoId && videoId !== failedVideoId && motionAllowed && (playbackChoice ?? !preview));
  const onVideoFailure = useCallback(() => setFailedVideoId(videoId), [videoId]);

  useEffect(() => {
    if (!videoId) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncPreference = () => setMotionAllowed(!motion.matches);
    syncPreference();
    motion.addEventListener("change", syncPreference);
    return () => motion.removeEventListener("change", syncPreference);
  }, [videoId]);

  return (
    <section className="storefront-hero" aria-labelledby={titleId}>
      <div className="storefront-wrap storefront-hero-inner">
        <div className="storefront-hero-copy">
          <p className="storefront-eyebrow">{eyebrow}</p>
          <Heading className="storefront-hero-heading" id={titleId}>{headline}</Heading>
          {subtitle && <p className="storefront-hero-description">{subtitle}</p>}
          <div className="storefront-hero-actions">
            {preview ? <>
              <span className="storefront-button">{primaryCta.label} <Icon name="arrow" /></span>
              <span className="storefront-button storefront-button-outline">{secondaryCta.label}</span>
            </> : <>
              <Link className="storefront-button" href={primaryCta.href}>{primaryCta.label} <Icon name="arrow" /></Link>
              <Link className="storefront-button storefront-button-outline" href={secondaryCta.href}>{secondaryCta.label}</Link>
            </>}
            {videoId && motionAllowed && videoId !== failedVideoId && (
              <button className="storefront-video-toggle" type="button" onClick={() => {
                setFailedVideoId(null);
                setPlaybackChoice(!playing);
              }}>
                <Icon name={playing ? "pause" : "play"} /> {playing ? "Stop video" : "Play video"}
              </button>
            )}
          </div>
        </div>
        <div className="storefront-hero-media">
          <div className="storefront-hero-backdrop" aria-hidden="true">
            <Image src={image} alt="" fill sizes="(max-width: 767px) 100vw, 55vw" fetchPriority={preview ? "auto" : "high"} loading="eager" />
          </div>
          {playing && videoId && <HeroVideo key={videoId} videoId={videoId} onFailure={onVideoFailure} />}
        </div>
      </div>
    </section>
  );
}
