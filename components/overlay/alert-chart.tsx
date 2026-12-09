"use client";

import { useMemo } from "react";
import { generateAlertStorm } from "@/lib/alerts";
import { scenario } from "@/lib/scenario";
import { STEPS, stepIndex, useScenario } from "@/lib/store";
import { cn } from "@/lib/utils";
import { useCountUp } from "./incident-card";
import { Eyebrow, Panel } from "./panel";

const BINS = 24; // 30 s bins: 02:56 → 03:08

function useSeries() {
  return useMemo(() => {
    const t0 = Date.parse(scenario.incident.startedAt) - 4 * 60_000;
    const bins = Array(BINS).fill(0) as number[];
    for (const a of generateAlertStorm(scenario)) {
      const b = Math.floor((Date.parse(a.at) - t0) / 30_000);
      if (b >= 0 && b < BINS) bins[b]++;
    }
    return bins;
  }, []);
}

export function AlertChart() {
  const phase = useScenario((s) => s.phase);
  const raw = useSeries();
  const idx = stepIndex(phase);
  const series = phase === "calm" ? raw.map(() => 0) : phase === "rolledBack" ? raw.map((v, i) => (i < 18 ? v : 0)) : raw;
  const live = phase === "calm" || phase === "rolledBack" ? 0 : Math.max(...raw.slice(-4));
  const shown = useCountUp(live, 800);

  const W = 470;
  const H = 120;
  const max = Math.max(...raw) * 1.15;
  const pts = series.map((v, i) => [(i / (BINS - 1)) * W, H - (v / max) * H] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area = `${line} L${W},${H} L0,${H} Z`;
  const changeX = (4 / (BINS - 1)) * W - 8; // 02:58
  const stroke = phase === "rolledBack" ? "#2bd98a" : "#ff8a3d";

  return (
    <Panel className="absolute bottom-6 left-6 w-[520px] p-4">
      <div className="flex items-start justify-between">
        <Eyebrow>
          Alerts / 30s · Better Stack · <span className="text-white/70">live</span>
        </Eyebrow>
        <div className={cn("text-[26px] leading-none tabular-nums", live ? "text-orange-400" : "text-ok")}>
          {shown}
          <span className="ml-1 font-mono text-[10px] text-white/40">/30s</span>
        </div>
      </div>
      <svg viewBox={`0 0 ${W} ${H + 4}`} className="mt-3 h-[124px] w-full overflow-visible">
        <defs>
          <linearGradient id="ac-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={stroke} stopOpacity="0.35" />
            <stop offset="1" stopColor={stroke} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3].map((i) => (
          <rect
            key={i}
            x={(i * W) / 4}
            y={0}
            width={W / 4}
            height={H}
            className={cn("transition-colors", i === idx ? "fill-white/[0.05]" : "fill-transparent")}
            stroke="rgba(255,255,255,0.06)"
          />
        ))}
        <line x1={0} x2={W} y1={H * 0.55} y2={H * 0.55} stroke="rgba(255,255,255,0.25)" strokeDasharray="3 4" />
        <line x1={changeX} x2={changeX} y1={0} y2={H} stroke="#a3e635" strokeOpacity={phase === "calm" ? 0 : 0.8} strokeDasharray="2 3" />
        {phase !== "calm" && (
          <text x={changeX + 4} y={10} className="fill-grinch font-mono text-[9px]">
            02:58 SW-14 change
          </text>
        )}
        <path d={area} fill="url(#ac-fill)" className="transition-all duration-700" />
        <path d={line} fill="none" stroke={stroke} strokeWidth={1.8} className="transition-all duration-700" />
        {phase !== "calm" && <circle cx={pts.at(-1)![0]} cy={pts.at(-1)![1]} r={3.5} fill={stroke} />}
      </svg>
      <div className="mt-2 grid grid-cols-4 font-mono text-[10px] uppercase tracking-[0.14em]">
        {STEPS.map((s, i) => (
          <span key={s.key} className={cn("text-center", i === idx ? "text-white" : "text-white/35")}>
            {s.key} · {s.label}
          </span>
        ))}
      </div>
    </Panel>
  );
}
