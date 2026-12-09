"use client";

import { LayoutGrid, Loader2, RotateCcw, Terminal } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { SNAPSHOTS } from "@/lib/ipf/snapshots";
import { scenario } from "@/lib/scenario";
import { SITES } from "@/lib/site-layouts";
import { INCIDENT_SNAPSHOT, useScenario } from "@/lib/store";
import { incidentLabel } from "@/lib/client/incident";
import { cn } from "@/lib/utils";
import { SourceBadges } from "./sources";

function useIncidentClock(active: boolean) {
  const [now, setNow] = useState<string | null>(null);
  useEffect(() => {
    const t0 = Date.now();
    const base = Date.parse(scenario.incident.startedAt) + 72_000;
    const tick = () => setNow(new Date(base + (Date.now() - t0)).toISOString().slice(11, 19));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

export function Topbar() {
  const { phase, grinch, rollback, site, view, snapshot, setView } = useScenario();
  const pending = useScenario((s) => s.server.pending);
  const incidentId = useScenario((s) => s.server.incident?.state.betterstack.incidentId);
  const clock = useIncidentClock(true);
  const snap = SNAPSHOTS.find((s) => s.num === snapshot)!;
  const live = snapshot === INCIDENT_SNAPSHOT;
  const incident = phase !== "calm";
  const siteName = SITES.find((s) => s.id === site)?.name ?? "";

  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-white/[0.06] bg-[#08090e]/80 px-5 backdrop-blur">
      <LayoutGrid className="size-3.5 text-white/35" />
      <nav className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em]">
        <span className="text-white/45">{siteName}</span>
        <span className="text-white/20">/</span>
        {view !== "overview" ? (
          <span className="text-white/75">{view}</span>
        ) : incident && site === "prague-1" ? (
          <span className={cn(phase === "rolledBack" ? "text-ok" : "text-orange-400")}>
            Incident · {incidentId ? incidentLabel(incidentId) : scenario.incident.id}
            {phase === "rolledBack" && " · resolved"}
          </span>
        ) : (
          <span className="text-white/75">Overview</span>
        )}
      </nav>

      <div className="ml-auto">
        <SourceBadges />
      </div>

      <Link
        href="/backend"
        className="flex items-center gap-1.5 rounded-md px-2 py-1 font-mono text-[11px] uppercase tracking-[0.12em] text-white/40 transition hover:bg-white/[0.05] hover:text-white/80"
      >
        <Terminal className="size-3.5" />
        Test backend
      </Link>

      <button
        onClick={() => setView("snapshots")}
        className="flex items-center gap-2 rounded-md px-2 py-1 font-mono text-[11px] uppercase tracking-[0.12em] text-white/50 transition hover:bg-white/[0.05] hover:text-white/80"
      >
        <span className={cn("size-1.5 rounded-full", incident && phase !== "rolledBack" ? "bg-orange-400 shadow-[0_0_6px_#fb923c]" : "bg-ok")} />
        Snapshot #{snap.num} · {live ? `${clock ?? "--:--:--"} UTC` : new Date(snap.tsStart).toISOString().slice(5, 16).replace("T", " ")}
      </button>

      <button
        disabled={phase !== "found" || pending !== null}
        onClick={() => void rollback()}
        className="flex h-9 items-center gap-2 rounded-lg bg-white px-3.5 text-[13.5px] font-medium text-[#08090e] transition hover:bg-white/90 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-white/35"
      >
        {pending === "rollback" ? <Loader2 className="size-4 animate-spin" /> : <RotateCcw className="size-4" />}
        {grinch ? `Roll back ${grinch}` : "Roll back"}
      </button>
    </header>
  );
}
