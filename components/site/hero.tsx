"use client";

import Image from "@/components/ui/image";
import Link from "next/link";
import Script from "next/script";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { homepageHeroPoster, homepagePresentation } from "@/lib/storefront-content";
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

function HeroVideo({ videoId, ready, onPlayback, onFailure }: {
  videoId: string; ready: boolean; onPlayback: () => void; onFailure: () => void;
}) {
  const container = useRef<HTMLDivElement>(null);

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
      if (state === 1) { // YouTube's PLAYING state
        window.clearTimeout(deadline);
        onPlayback();
      }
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
  }, [videoId, onPlayback, onFailure]);

  return <>
    <Script src="https://www.youtube.com/iframe_api" strategy="afterInteractive" onError={onFailure} />
    <div ref={container} className="storefront-hero-player" data-ready={ready} aria-hidden="true" />
  </>;
}

export function Hero({ preview }: { preview?: ReturnType<typeof homepagePresentation> } = {}) {
  const site = usePublished();
  const { photo, video, image, videoId } = preview ?? homepagePresentation(site);
  const previewTitle = useId();
  const titleId = preview ? previewTitle : "storefront-hero-title";
  const Heading = preview ? "h3" : "h1";
  const [failedVideoId, setFailedVideoId] = useState<string | null>(null);
  const [startedVideoId, setStartedVideoId] = useState<string | null>(null);
  const [prefersMotion, setPrefersMotion] = useState(false);
  const [playbackChoice, setPlaybackChoice] = useState<boolean>();
  const playing = Boolean(videoId && videoId !== failedVideoId && (playbackChoice ?? (!preview && prefersMotion)));
  const videoVisible = playing && startedVideoId === videoId;
  const onVideoPlayback = useCallback(() => setStartedVideoId(videoId), [videoId]);
  const onVideoFailure = useCallback(() => {
    setFailedVideoId(videoId);
    setStartedVideoId(null);
  }, [videoId]);
  const { headline, subtitle, primaryCta, secondaryCta } = videoVisible ? video : photo;
  const actions = [primaryCta, secondaryCta] as const;
  const hasActions = actions.some(cta => cta?.label.trim() && cta.href.trim());
  const hasOverlay = Boolean(headline.trim() || subtitle.trim() || hasActions);

  useEffect(() => {
    if (!videoId) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncPreference = () => setPrefersMotion(!motion.matches);
    syncPreference();
    motion.addEventListener("change", syncPreference);
    return () => motion.removeEventListener("change", syncPreference);
  }, [videoId]);

  return (
    <section className="storefront-hero" data-preview={preview ? true : undefined}
      data-panorama={(!videoVisible && image === homepageHeroPoster) || undefined}
      aria-labelledby={titleId}>
      <div className="storefront-hero-media" aria-hidden="true">
        <div className="storefront-hero-backdrop">
          <Image src={image} alt="" fill sizes={preview ? "(max-width: 768px) 100vw, 75vw" : "100vw"} fetchPriority={preview ? "auto" : "high"} loading="eager" />
        </div>
        {playing && videoId && <HeroVideo key={videoId} videoId={videoId} ready={videoVisible}
          onPlayback={onVideoPlayback} onFailure={onVideoFailure} />}
        {hasOverlay && <div className="storefront-hero-scrim" />}
      </div>
      <div className="storefront-wrap storefront-hero-inner">
        {hasOverlay ? <div className="storefront-hero-copy">
          <Heading className={headline.trim() ? "storefront-hero-heading" : "sr-only"} id={titleId}>
            {headline.trim() || site.company.name}
          </Heading>
          {subtitle.trim() && <p className="storefront-hero-description">{subtitle}</p>}
          {hasActions && <div className="storefront-hero-actions">
            {actions.map((cta, index) => {
              if (!cta?.label.trim() || !cta.href.trim()) return null;
              const className = `storefront-button${index === 1 ? " storefront-button-outline" : ""}`;
              return preview
                ? <span key={index} className={className}>{cta.label} <Icon name="arrow" /></span>
                : <Link key={index} className={className} href={cta.href}>{cta.label} <Icon name="arrow" /></Link>;
            })}
          </div>}
        </div> : <Heading className="sr-only" id={titleId}>{site.company.name}</Heading>}
        {videoId && (
          <button className="storefront-video-toggle" type="button" onClick={() => {
            setFailedVideoId(null);
            setStartedVideoId(null);
            setPlaybackChoice(!playing);
          }}>
            <Icon name={playing ? "pause" : "play"} /> {playing ? "Stop video" : "Play video"}
          </button>
        )}
      </div>
    </section>
  );
}
