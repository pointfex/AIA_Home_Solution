// The editors may load legacy shapes, but only English fields are submitted.
export function englishContent(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(englishContent);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value)
    .filter(([key]) => key !== "bn")
    .map(([key, entry]) => [key, englishContent(entry)]));
}
