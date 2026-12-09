"use client";

import { useEffect, useState } from "react";

/** Minimal fetch hook for the data pages: { data, error, loading }. Refetches when `url` changes. */
export function useApi<T>(url: string | null) {
  const [res, setRes] = useState<{ url: string | null; data: T | null; error: string | null }>({ url: null, data: null, error: null });
  useEffect(() => {
    if (!url) return;
    let alive = true;
    fetch(url, { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 120)}`);
        return (await r.json()) as T;
      })
      .then((data) => alive && setRes({ url, data, error: null }))
      .catch((e: unknown) => alive && setRes((p) => ({ url, data: p.data, error: e instanceof Error ? e.message : String(e) })));
    return () => {
      alive = false;
    };
  }, [url]);
  // Keep showing the previous data while a new URL loads (no flash), mark it as loading.
  return { data: res.data, error: res.url === url ? res.error : null, loading: !!url && res.url !== url };
}

export const fmtTs = (ts: number | string | null | undefined) =>
  ts == null
    ? "—"
    : new Date(ts).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" });

export function duration(from: string | null, to: string | null): string {
  if (!from) return "—";
  const ms = (to ? Date.parse(to) : Date.now()) - Date.parse(from);
  if (ms < 60_000) return `${Math.max(1, Math.round(ms / 1000))} s`;
  if (ms < 3_600_000) return `${Math.round(ms / 60_000)} min`;
  const h = Math.floor(ms / 3_600_000);
  return `${h} h ${Math.round((ms % 3_600_000) / 60_000)} min`;
}
