"use client";

import type { PublicCatalogPrices } from "@/lib/business/public-pricing";

const CACHE_TTL_MS = 5_000;
let cached: { value: PublicCatalogPrices; timer: ReturnType<typeof setTimeout> } | null = null;
let inFlight: Promise<PublicCatalogPrices> | null = null;
let generation = 0;

function setCached(value: PublicCatalogPrices, requestGeneration: number) {
  if (requestGeneration !== generation) return;
  if (cached) clearTimeout(cached.timer);
  const timer = setTimeout(() => {
    if (cached?.timer === timer) cached = null;
  }, CACHE_TTL_MS);
  cached = { value, timer };
}

function withAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(new DOMException("The operation was aborted.", "AbortError"));
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new DOMException("The operation was aborted.", "AbortError"));
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
  });
}

export async function fetchPublicCatalog(options: { signal?: AbortSignal; force?: boolean } = {}) {
  if (options.force) {
    const requestGeneration = ++generation;
    if (cached) clearTimeout(cached.timer);
    cached = null;
    inFlight = null;
    const response = await fetch("/api/catalog", { cache: "no-store", signal: options.signal });
    if (!response.ok) throw new Error("Catalog unavailable");
    const result = await response.json() as PublicCatalogPrices;
    setCached(result, requestGeneration);
    return result;
  }
  if (cached) return withAbort(Promise.resolve(cached.value), options.signal);
  if (!inFlight) {
    const requestGeneration = generation;
    const request = (async () => {
      const response = await fetch("/api/catalog", { cache: "no-store" });
      if (!response.ok) throw new Error("Catalog unavailable");
      const result = await response.json() as PublicCatalogPrices;
      setCached(result, requestGeneration);
      return result;
    })();
    const shared = request.finally(() => {
      if (inFlight === shared) inFlight = null;
    });
    inFlight = shared;
  }
  return withAbort(inFlight, options.signal);
}
