import type { Scenario } from "./scenario";

export type Alert = {
  id: string;
  at: string; // ISO UTC
  device: string;
  target: string | null;
  service: string;
  kind: string;
  severity: string;
  message: string;
};

// mulberry32: tiny seeded PRNG so the storm is identical on every run.
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateAlertStorm(s: Scenario): Alert[] {
  const rand = rng(s.seed);
  const t0 = Date.parse(s.incident.startedAt);
  const alerts: Alert[] = [];
  let n = 0;
  for (const g of s.alertGroups) {
    for (let i = 0; i < g.count; i++) {
      const offset = g.startOffsetSec + (i === 0 ? 0 : rand() * g.spreadSec);
      alerts.push({
        id: `al-${String(++n).padStart(4, "0")}`,
        at: new Date(t0 + offset * 1000).toISOString(),
        device: g.device,
        target: g.target,
        service: g.service,
        kind: g.kind,
        severity: g.severity,
        message: g.message,
      });
    }
  }
  return alerts.sort((a, b) => a.at.localeCompare(b.at));
}
