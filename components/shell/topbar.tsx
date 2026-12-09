"use client";

import { LayoutGrid, RotateCcw, Share2 } from "lucide-react";
import { useEffect, useState } from "react";
import { scenario } from "@/lib/scenario";
import { useScenario } from "@/lib/store";
import { cn } from "@/lib/utils";

function useIncidentClock() {
  const [now, setNow] = useState<string | null>(null);
  useEffect(() => {
    const t0 = Date.now();
    const base = Date.parse(scenario.incident.startedAt) + 72_000;
    const tick = () => setNow(new Date(base + (Date.now() - t0)).toISOString().slice(11, 19));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

export function Topbar() {
  const phase = useScenario((s) => s.phase);
  const grinch = useScenario((s) => s.grinch);
  const goTo = useScenario((s) => s.goTo);
  const clock = useIncidentClock();
  const incident = phase !== "calm";
  const canRollback = phase === "found" || phase === "verified";

  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-white/[0.06] bg-[#08090e]/80 px-5 backdrop-blur">
      <LayoutGrid className="size-3.5 text-white/35" />
      <nav className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em]">
        <span className="text-white/45">Prague-1</span>
        <span className="text-white/20">/</span>
        {incident ? (
          <span className={cn(phase === "rolledBack" ? "text-ok" : "text-orange-400")}>
            Incident · {scenario.incident.id} {phase === "rolledBack" && "· resolved"}
          </span>
        ) : (
          <span className="text-white/70">Overview</span>
        )}
      </nav>

      <div className="ml-auto flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.12em] text-white/45">
        <span className={cn("size-1.5 rounded-full", incident && phase !== "rolledBack" ? "bg-orange-400 shadow-[0_0_6px_#fb923c]" : "bg-ok")} />
        Snapshot #{scenario.snapshots.after.id} · {clock ?? "--:--:--"} UTC
      </div>

      <button className="ml-3 flex h-9 items-center gap-2 rounded-lg px-3 text-[13.5px] text-white/80 transition hover:bg-white/[0.06]">
        <Share2 className="size-4" />
        Share
      </button>
      <button
        disabled={!canRollback}
        onClick={() => goTo("rolledBack")}
        className="flex h-9 items-center gap-2 rounded-lg bg-white px-3.5 text-[13.5px] font-medium text-[#08090e] shadow-[0_0_0_1px_rgba(255,255,255,0.1)] transition hover:bg-white/90 disabled:cursor-not-allowed disabled:bg-white/15 disabled:text-white/40"
      >
        <RotateCcw className="size-4" />
        {grinch ? `Roll back ${grinch}` : "Roll back"}
      </button>
    </header>
  );
}
