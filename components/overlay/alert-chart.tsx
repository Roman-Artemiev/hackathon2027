"use client";

import { useMemo } from "react";
import { generateAlertStorm } from "@/lib/alerts";
import { scenario } from "@/lib/scenario";
import { useScenario } from "@/lib/store";

const BINS = 24; // 30 s bins: 02:56 → 03:08

/** Tiny alerts/30s sparkline for the side panel. */
export function Sparkline() {
  const phase = useScenario((s) => s.phase);
  const raw = useMemo(() => {
    const t0 = Date.parse(scenario.incident.startedAt) - 4 * 60_000;
    const bins = Array(BINS).fill(0) as number[];
    for (const a of generateAlertStorm(scenario)) {
      const b = Math.floor((Date.parse(a.at) - t0) / 30_000);
      if (b >= 0 && b < BINS) bins[b]++;
    }
    return bins;
  }, []);
  const series = phase === "calm" ? raw.map(() => 0) : phase === "rolledBack" ? raw.map((v, i) => (i < 18 ? v : 0)) : raw;
  const W = 300;
  const H = 40;
  const max = Math.max(...raw) * 1.1;
  const pts = series.map((v, i) => [(i / (BINS - 1)) * W, H - (v / max) * H] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const color = phase === "rolledBack" || phase === "calm" ? "#2bd98a" : "#ff8a3d";
  const changeX = (4 / (BINS - 1)) * W;

  return (
    <svg viewBox={`0 0 ${W} ${H + 2}`} className="h-10 w-full overflow-visible" preserveAspectRatio="none">
      <defs>
        <linearGradient id="spark" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.28" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {phase !== "calm" && <line x1={changeX} x2={changeX} y1={0} y2={H} stroke="#a3e635" strokeOpacity={0.7} strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />}
      <path d={`${line} L${W},${H} L0,${H} Z`} fill="url(#spark)" className="transition-all duration-700" />
      <path d={line} fill="none" stroke={color} strokeWidth={1.5} vectorEffect="non-scaling-stroke" className="transition-all duration-700" />
    </svg>
  );
}
