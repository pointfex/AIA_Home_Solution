export const infoGroups = {
  company: ["about", "our-team", "certificate"],
  policies: ["terms", "privacy", "return-policy"],
} as const;
export const infoSlugs = [...infoGroups.company, ...infoGroups.policies] as const;
export type InfoSlug = (typeof infoSlugs)[number];
export type InfoPageKey = "info" | InfoSlug;

export function isInfoSlug(value: string): value is InfoSlug {
  return infoSlugs.some(slug => slug === value);
}

export function infoPath(page: InfoPageKey) {
  return page === "info" ? "info" : `info/${page}`;
}

export function resolveInfoRoute(segments: string[]): InfoPageKey | undefined {
  if (segments[0] !== "info") return undefined;
  if (segments.length === 1) return "info";
  if (segments.length === 2 && isInfoSlug(segments[1])) return segments[1];
}

export const infoPageKeys = ["info", ...infoSlugs] as const;
