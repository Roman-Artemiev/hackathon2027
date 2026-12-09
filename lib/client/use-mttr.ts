"use client";

import { useEffect, useState } from "react";
import { useScenario } from "@/lib/store";

/**
 * Live MTTR from the server: seconds since state.startedAt, ticking on the client, frozen at
 * rolledBackAt. Anchored on the server's mttrSeconds, so client clock skew does not matter.
 * null while there is no incident.
 */
export function useMttr(): number | null {
  const m = useScenario((s) => s.server.mttr);
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (!m || m.frozen) return;
    const tick = () => setNow(Date.now());
    const t = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(t);
      clearInterval(id);
    };
  }, [m]);
  if (!m) return null;
  if (m.frozen || now === null) return m.seconds;
  return m.seconds + Math.max(0, Math.floor((now - m.at) / 1000));
}

/** 252 → "04:12", 3725 → "1:02:05". */
export function formatClock(sec: number): string {
  const h = Math.floor(sec / 3600);
  const mm = String(Math.floor((sec % 3600) / 60)).padStart(2, "0");
  const ss = String(sec % 60).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** 660 → "11m", 75 → "1m 15s", 42 → "42s". */
export function formatMttr(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (!m) return `${s}s`;
  return s ? `${m}m ${s}s` : `${m}m`;
}
