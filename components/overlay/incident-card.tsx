"use client";

import { useEffect, useRef, useState } from "react";
import { incidentLabel } from "@/lib/client/incident";
import { formatClock, formatMttr, useMttr } from "@/lib/client/use-mttr";
import { scenario } from "@/lib/scenario";
import { layoutFor } from "@/lib/site-layouts";
import { useScenario, type Phase } from "@/lib/store";
import { cn } from "@/lib/utils";
import { Sparkline } from "./alert-chart";

const COPY: Record<Phase, { title: string; body: string }> = {
  calm: { title: "Silent night", body: "3,881 devices across 356 sites. Nothing to see." },
  storm: { title: "Payments can't reach their database", body: "500 alerts in 4 minutes. web-01 and web-02 time out on db-7-01:5432." },
  found: { title: "The Grinch is SW-14", body: "02:58 · j.novak changed ACL line 40 to deny 5432, no ticket. Rollback is safe: path restored, 0 new violations." },
  rolledBack: { title: "Christmas saved", body: "SW-14 rolled back at 03:09. Summary posted to the Better Stack incident." },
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

const DOT: Record<Phase, string> = {
  calm: "bg-ok",
  storm: "bg-alert animate-pulse",
  found: "bg-grinch",
  rolledBack: "bg-ok",
};

/**
 * Top of the side panel: one slim status strip so the chat gets the height.
 * Hover (or focus) shows the full incident card floating over the chat.
 */
export function IncidentSummary() {
  const { phase, alertCount, grinch, grinchRack, site, rollback, startDemo } = useScenario();
  const inc = useScenario((s) => s.server.incident);
  const pending = useScenario((s) => s.server.pending);
  const alerts = useCountUp(alertCount);
  const mttr = useMttr();
  const [open, setOpen] = useState(false);

  if (site !== "prague-1") {
    const l = layoutFor(site);
    return (
      <div className="flex items-center gap-3 px-4 py-3">
        <span className="size-2 shrink-0 rounded-full bg-ok" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13.5px] font-medium">All quiet in {l.title}</div>
          <div className="truncate text-[11.5px] text-white/40">{l.stats.join(" · ")}</div>
        </div>
        <span className="text-[12px] tabular-nums text-ok">0 alerts</span>
      </div>
    );
  }

  const c = { ...COPY[phase] };
  const g = inc?.state.grinch;
  // Server facts over the scripted copy where we have them.
  if (phase === "storm") c.body = `${alertCount} alerts in 4 minutes. web-01 and web-02 time out on db-7-01:5432.`;
  if (phase === "found" && g) c.title = `The Grinch is ${g.hostname}`;
  if (phase === "rolledBack" && g) {
    const at = inc?.state.rolledBackAt ? new Date(inc.state.rolledBackAt).toISOString().slice(11, 16) : null;
    c.body = `${g.hostname} rolled back${at ? ` at ${at} UTC` : ""} (${inc?.state.rolledBackChange ?? g.changeId}). ${inc?.state.note?.ok ? "Summary written to the Better Stack incident." : "Better Stack note not written."}`;
  }
  const rack = grinchRack ?? g?.rack ?? "R7";
  const incId = inc ? incidentLabel(inc.state.betterstack.incidentId) : scenario.incident.id;
  const mttrText = mttr === null || phase === "calm" ? "—" : phase === "rolledBack" ? formatMttr(mttr) : formatClock(mttr);
  const action =
    phase === "found" ? (
      <button onClick={() => void rollback()} disabled={pending !== null} className="shrink-0 disabled:opacity-50 rounded-lg bg-primary px-2.5 py-1 text-[12px] font-medium text-primary-foreground transition hover:bg-primary/90">
        Roll back
      </button>
    ) : phase === "calm" ? (
      <button onClick={startDemo} className="shrink-0 rounded-lg bg-white/[0.07] px-2.5 py-1 text-[12px] font-medium text-white/80 transition hover:bg-white/[0.12]">
        Demo
      </button>
    ) : null;

  return (
    <div data-demo="incident" className="relative" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <div className="flex items-center gap-3 px-4 py-3" tabIndex={0} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}>
        <span className={cn("size-2 shrink-0 rounded-full", DOT[phase])} />
        <div className="min-w-0 flex-1">
          <div className={cn("truncate text-[13.5px] font-medium", phase === "found" && "text-grinch", phase === "rolledBack" && "text-ok")}>{c.title}</div>
          <div className="flex items-center gap-2 text-[11.5px] text-white/40">
            <span className={cn("tabular-nums", alerts > 0 ? "text-orange-400" : "text-ok")}>{alerts} alerts</span>
            <span>·</span>
            <span className={grinch ? "text-grinch" : ""}>{grinch ?? (phase === "rolledBack" ? "fixed" : "cause unknown")}</span>
            <span>·</span>
            <span>{incId}</span>
          </div>
        </div>
        {action}
      </div>

      {open && (
        <div className="absolute inset-x-2 top-full z-30 mt-1 rounded-2xl border border-white/10 bg-[#141416]/98 p-4 shadow-[0_20px_50px_-10px_rgba(0,0,0,0.85)] backdrop-blur-xl">
          <div className="flex items-center justify-between text-[11.5px] text-white/40">
            <span>{incId} · Prague-1 · Rack {rack}</span>
            {inc?.state.betterstack.url ? (
              <a href={inc.state.betterstack.url} target="_blank" rel="noreferrer" className="pointer-events-auto underline-offset-2 hover:text-white/80 hover:underline">
                Open in Better Stack
              </a>
            ) : (
              <span>Better Stack</span>
            )}
          </div>
          <p className="mt-1.5 text-[13px] leading-relaxed text-white/65">{c.body}</p>
          <div className="mt-3 flex items-end gap-6">
            <Stat label="Alerts" value={String(alerts)} tone={alerts > 0 ? "text-orange-400" : "text-ok"} />
            <Stat label="Cause" value={grinch ?? (phase === "rolledBack" ? "Fixed" : "—")} tone={grinch ? "text-grinch" : phase === "rolledBack" ? "text-ok" : "text-white/40"} />
            <Stat label="MTTR" value={mttrText} tone={phase === "rolledBack" ? "text-ok" : phase === "calm" ? "text-white/40" : "text-white"} />
          </div>
          <div className="mt-3">
            <Sparkline />
          </div>
          <NextStep />
        </div>
      )}
    </div>
  );
}

/** One clear line: what to do right now. */
function NextStep() {
  const { phase, rollback, startDemo } = useScenario();
  const box = "mt-3 flex items-center gap-3 rounded-xl px-3 py-2.5 text-[12.5px]";
  if (phase === "calm")
    return (
      <div className={cn(box, "bg-white/[0.04] text-white/60")}>
        <span className="flex-1">Nothing to fix. Watch the 30 s demo to see an outage.</span>
        <button onClick={startDemo} className="rounded-lg bg-primary px-2.5 py-1 font-medium text-primary-foreground transition hover:bg-primary/90">
          Demo
        </button>
      </div>
    );
  if (phase === "storm")
    return (
      <div className={cn(box, "bg-alert/10 text-alert")}>
        <span className="flex-1">What&apos;s wrong: payments down. Next: ask Rudolph below to find the cause.</span>
      </div>
    );
  if (phase === "found")
    return (
      <div className={cn(box, "bg-grinch/10 text-grinch")}>
        <span className="flex-1">Fix: roll back chg-001 on SW-14. Path check passed.</span>
        <button onClick={() => void rollback()} className="rounded-lg bg-primary px-2.5 py-1 font-medium text-primary-foreground transition hover:bg-primary/90">
          Roll back
        </button>
      </div>
    );
  return (
    <div className={cn(box, "bg-ok/10 text-ok")}>
      <span className="flex-1">Fixed. Summary posted to the Better Stack incident.</span>
    </div>
  );
}

function Stat({ label, value, tone = "text-white" }: { label: string; value: string; tone?: string }) {
  return (
    <div>
      <div className="text-[11px] text-white/40">{label}</div>
      <div className={cn("mt-0.5 text-[22px] font-medium tabular-nums leading-none tracking-[-0.02em]", tone)}>{value}</div>
    </div>
  );
}
