const videoIdPattern = /^[A-Za-z0-9_-]{11}$/;
const youtubeHosts = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com"]);

export function readHeroYoutubeUrl(branding: unknown): string | null {
  if (!branding || typeof branding !== "object" || !("heroYoutubeUrl" in branding)) return null;
  return typeof branding.heroYoutubeUrl === "string" && youtubeVideoId(branding.heroYoutubeUrl)
    ? branding.heroYoutubeUrl
    : null;
}

export function youtubeVideoId(value: string | null | undefined): string | null {
  const input = value?.trim();
  if (!input || /[\s\\]/.test(input)) return null;

  try {
    const url = new URL(input.includes("://") ? input : `https://${input}`);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.port) return null;
    const [, path, id, ...extra] = url.pathname.replace(/\/$/, "").split("/");
    let candidate: string | null | undefined;
    if (url.hostname === "youtu.be" && id === undefined) candidate = path;
    if (youtubeHosts.has(url.hostname)) {
      if (url.pathname === "/watch" && url.searchParams.getAll("v").length === 1) candidate = url.searchParams.get("v");
      else if (["embed", "shorts", "live"].includes(path) && !extra.length) candidate = id;
    }
    return candidate && videoIdPattern.test(candidate) ? candidate : null;
  } catch {
    return null;
  }
}
