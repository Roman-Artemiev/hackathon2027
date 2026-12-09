"use client";

import { useEffect, useRef, useState } from "react";
import { scenario } from "@/lib/scenario";
import { layoutFor } from "@/lib/site-layouts";
import { STEPS, stepIndex, useScenario, type Phase } from "@/lib/store";
import { cn } from "@/lib/utils";
import { Eyebrow, Panel } from "./panel";

const COPY: Record<Phase, { title: string; body: string }> = {
  calm: {
    title: "Silent night",
    body: "Christmas Eve. 3,881 devices across 356 sites, every rack light glowing gold.",
  },
  storm: {
    title: "Payments can't reach their database",
    body: "500 alerts in 4 minutes. Timeouts from web-01 and web-02 to db-7-01:5432.",
  },
  found: {
    title: "Found the Grinch: SW-14",
    body: "02:58, j.novak flipped ACL line 40 to deny 5432. No ticket. Path check: rollback restores web-01 → db-7-01 with 0 new violations.",
  },
  rolledBack: {
    title: "Christmas saved",
    body: "SW-14 rolled back at 03:09. Alerts 500 → 0. Summary written to the Better Stack incident.",
  },
};

export function useCountUp(target: number, ms = 1200) {
  const [v, setV] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / ms);
      const val = Math.round(a + (target - a) * (1 - Math.pow(1 - k, 3)));
      setV(val);
      from.current = val;
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

export function IncidentCard() {
  const { phase, alertCount, grinch, site } = useScenario();
  const alerts = useCountUp(alertCount);
  const idx = stepIndex(phase);
  const step = idx >= 0 ? STEPS[idx] : null;

  if (site !== "prague-1") {
    const l = layoutFor(site);
    return (
      <Panel className="shrink-0 p-4">
        <Eyebrow>Site · {l.floors.length > 1 ? `${l.floors.length} floors` : "map"}</Eyebrow>
        <h2 className="mt-2 text-[19px] font-medium leading-tight">All quiet in {l.title}</h2>
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-white/55">{l.stats.join(" · ")}. No alerts, no changes in the incident window.</p>
        <div className="mt-3 grid grid-cols-3 border-t border-white/[0.07] pt-3">
          <Stat label="Units" value={String(l.cabs.length)} tone="text-white" />
          <Stat label="Alerts" value="0" tone="text-ok" />
          <Stat label="Status" value="OK" tone="text-ok" />
        </div>
      </Panel>
    );
  }

  const c = COPY[phase];
  return (
    <Panel className="shrink-0 p-4">
      <div className="flex items-center justify-between">
        <Eyebrow>
          Prague-1 <span className="text-white/25">›</span> <span className="text-white/80">F1 · Rack R7</span>
        </Eyebrow>
        <span className="font-mono text-[10.5px] text-white/40">{scenario.incident.id}</span>
      </div>
      {step && (
        <div className="mt-2.5 flex items-center gap-2">
          <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-black">Step {step.key}</span>
          <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-white/50">{step.label}</span>
        </div>
      )}
      <h2 className={cn("mt-2 text-[19px] font-medium leading-tight", phase === "found" && "text-grinch", phase === "rolledBack" && "text-ok")}>{c.title}</h2>
      <p className="mt-1.5 text-[12.5px] leading-relaxed text-white/55">{c.body}</p>
      <div className="mt-3 grid grid-cols-3 border-t border-white/[0.07] pt-3">
        <Stat label="Alerts" value={String(alerts)} tone={alerts > 0 ? "text-orange-400" : "text-ok"} />
        <Stat label="Cause" value={grinch ?? (phase === "rolledBack" ? "fixed" : "—")} tone={grinch ? "text-grinch" : phase === "rolledBack" ? "text-ok" : "text-white/50"} />
        <Stat label="MTTR" value={phase === "rolledBack" ? "11m" : phase === "calm" ? "—" : "04:12"} tone={phase === "rolledBack" ? "text-ok" : "text-alert"} />
      </div>
    </Panel>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div className="border-l border-white/[0.07] pl-3 first:border-l-0 first:pl-0">
      <Eyebrow className="text-[9.5px]">{label}</Eyebrow>
      <div className={cn("mt-1 text-[20px] font-normal tabular-nums leading-none", tone)}>{value}</div>
    </div>
  );
}
