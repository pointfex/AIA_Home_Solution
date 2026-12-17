"use client";

import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { AdminApiError, formatAdminError } from "@/lib/admin/format-error";
import { cachedAdminGet, clearAdminApiCache, invalidateAdminApiCache, setAdminApiCache } from "@/lib/admin/api-cache";
import { englishContent } from "@/lib/business/english-content";

function abortError() {
  return new DOMException("The operation was aborted.", "AbortError");
}

function withAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(abortError());
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(abortError());
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
  });
}

async function loadAdminGet<T>(path: string): Promise<T> {
    const response = await fetch(`/api/admin/${path}`, { method: "GET", cache: "no-store" });
    const result = await response.json().catch(() => ({})) as {
      error?: string;
      issues?: { path?: (string | number)[]; message?: string; code?: string }[];
    };
    if (!response.ok) {
      if (response.status === 401) clearAdminApiCache();
      const message = formatAdminError({ status: response.status, error: result.error, issues: result.issues });
      throw new AdminApiError(message, typeof result.error === "string" ? result.error : undefined, response.status);
    }
    return result as T;
}

export async function api<T>(path: string, method = "GET", body?: unknown, signal?: AbortSignal): Promise<T> {
  const normalizedMethod = method.toUpperCase();
  if (normalizedMethod === "GET") return withAbort(cachedAdminGet(path, () => loadAdminGet<T>(path)), signal);

  clearAdminApiCache();
  const contentWrite = /^(?:content|projects|products|categories|services|company|editorial)(?:\/|\?|$)/.test(path);
  try {
    const response = await fetch(`/api/admin/${path}`, {
      method: normalizedMethod,
      cache: "no-store",
      signal,
      headers: body === undefined ? {} : { "Content-Type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(contentWrite ? englishContent(body) : body) }),
    });
    const result = await response.json().catch(() => ({})) as {
      error?: string;
      issues?: { path?: (string | number)[]; message?: string; code?: string }[];
    };
    if (!response.ok) {
      if (response.status === 401) clearAdminApiCache();
      const message = formatAdminError({ status: response.status, error: result.error, issues: result.issues });
      throw new AdminApiError(message, typeof result.error === "string" ? result.error : undefined, response.status);
    }
    return result as T;
  } finally {
    clearAdminApiCache();
  }
}

export function useRemote<T>(path: string | null, initial?: { path: string; data: T }) {
  const initialData = initial?.path === path ? initial.data : null;
  const [data, setData] = useState<T | null>(initialData);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(initialData === null);
  const [revision, setRevision] = useState(0);
  const [loadedPath, setLoadedPath] = useState<string | null>(initialData === null ? null : path);
  const dataRef = useRef<T | null>(initialData);

  const seedData = revision === 0 && initial?.path === path ? initial.data : undefined;
  const seeded = seedData !== undefined;
  useEffect(() => {
    if (seedData !== undefined && path) setAdminApiCache(path, seedData);
  }, [path, seedData]);
  const setRemoteData = useCallback<Dispatch<SetStateAction<T | null>>>((value) => {
    const next = typeof value === "function" ? (value as (previous: T | null) => T | null)(dataRef.current) : value;
    dataRef.current = next;
    setData(next);
    if (path && next !== null) setAdminApiCache(path, next);
    else if (path) invalidateAdminApiCache(path);
  }, [path]);

  useEffect(() => {
    let active = true;
    if (!path) return;
    if (seeded) {
      return;
    }
    const controller = new AbortController();
    api<T>(path, "GET", undefined, controller.signal)
      .then((result) => {
        if (active) {
          dataRef.current = result;
          setData(result);
          setError("");
        }
      })
      .catch((cause) => {
        if (active && !(cause instanceof DOMException && cause.name === "AbortError")) {
          setRemoteData(null);
          setError(formatAdminError(cause));
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          setLoadedPath(path);
        }
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [path, revision, seeded, setRemoteData]);

  const reload = useCallback(() => {
    if (path) invalidateAdminApiCache(path);
    setError("");
    setLoading(true);
    setRevision((value) => value + 1);
  }, [path]);

  return {
    data: seeded ? seedData as T : loadedPath === path ? data : null,
    setData: setRemoteData,
    reload,
    error: loadedPath === path ? error : "",
    loading: !seeded && !!path && (loading || loadedPath !== path),
  };
}
