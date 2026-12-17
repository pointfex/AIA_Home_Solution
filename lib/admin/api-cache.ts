"use client";

const TTL_MS = 30_000;
const MAX_ENTRIES = 100;
type Entry = { value: unknown; timer: ReturnType<typeof setTimeout> };
type Pending = { generation: number; promise: Promise<unknown> };
const values = new Map<string, Entry>();
const pending = new Map<string, Pending>();
let generation = 0;

function clearLocalCache() {
  generation += 1;
  for (const entry of values.values()) clearTimeout(entry.timer);
  values.clear();
  pending.clear();
}

if (typeof window !== "undefined" && typeof BroadcastChannel !== "undefined") {
  const channel = new BroadcastChannel("aia-admin-data-cache");
  channel.addEventListener("message", (event: MessageEvent<unknown>) => {
    if (event.data === "clear") clearLocalCache();
  });
}

export function setAdminApiCache(path: string, value: unknown) {
  const previous = values.get(path);
  if (previous) clearTimeout(previous.timer);
  const timer = setTimeout(() => {
    if (values.get(path)?.timer === timer) values.delete(path);
  }, TTL_MS);
  values.delete(path);
  values.set(path, { value, timer });
  while (values.size > MAX_ENTRIES) {
    const oldest = values.keys().next().value as string | undefined;
    if (!oldest) break;
    const entry = values.get(oldest);
    if (entry) clearTimeout(entry.timer);
    values.delete(oldest);
  }
}

export function invalidateAdminApiCache(path?: string) {
  void path;
  clearLocalCache();
}

export function clearAdminApiCache() {
  clearLocalCache();
  if (typeof BroadcastChannel !== "undefined") {
    const channel = new BroadcastChannel("aia-admin-data-cache");
    channel.postMessage("clear");
    channel.close();
  }
}

export function cachedAdminGet<T>(path: string, load: () => Promise<T>): Promise<T> {
  const cached = values.get(path);
  if (cached) {
    values.delete(path);
    values.set(path, cached);
    return Promise.resolve(cached.value as T);
  }
  const current = pending.get(path);
  if (current) return current.promise as Promise<T>;

  const requestGeneration = generation;
  const request = load().then((value) => {
    if (requestGeneration === generation) setAdminApiCache(path, value);
    return value;
  });
  const entry = { generation: requestGeneration, promise: request as Promise<unknown> };
  pending.set(path, entry);
  void request.finally(() => {
    if (pending.get(path) === entry) pending.delete(path);
  }).catch(() => {});
  return request;
}
