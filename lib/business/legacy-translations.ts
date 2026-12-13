// Block changes that would discard stored translations before the approved cleanup.
export function hasLegacyTranslations(value: unknown): boolean {
  const meaningful = (entry: unknown): boolean => {
    if (typeof entry === "string") return entry.trim().length > 0;
    if (Array.isArray(entry)) return entry.some(meaningful);
    if (entry && typeof entry === "object") return Object.values(entry).some(meaningful);
    return entry !== null && entry !== undefined && entry !== false;
  };
  if (typeof value === "string") return /[\u0980-\u09ff]/u.test(value);
  if (Array.isArray(value)) return value.some(hasLegacyTranslations);
  if (!value || typeof value !== "object") return false;
  return Object.entries(value).some(([key, entry]) =>
    key === "bn" ? meaningful(entry) : hasLegacyTranslations(entry),
  );
}

export function hasPublicEditorialTranslations(value: { action: string; review?: unknown; navigation?: unknown }): boolean {
  return value.action === "save" && hasLegacyTranslations([value.review, value.navigation]);
}

export function hasPublicImageTranslations(visibility: "PUBLIC" | "PRIVATE", alt: unknown): boolean {
  return visibility === "PUBLIC" && hasLegacyTranslations(alt);
}
