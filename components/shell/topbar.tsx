"use client";

import { ChevronRight, Loader2, Play, RotateCcw } from "@/components/icons";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { SNAPSHOTS } from "@/lib/ipf/snapshots";
import { scenario } from "@/lib/scenario";
import { SITES } from "@/lib/site-layouts";
import { incidentLabel } from "@/lib/client/incident";
import { INCIDENT_SNAPSHOT, useScenario } from "@/lib/store";
import { cn } from "@/lib/utils";
import { CallButton } from "./call-button";
import { SourceBadges } from "./sources";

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

const PAGES: Record<string, string> = { "/incidents": "Incidents", "/changes": "Changes", "/snapshots": "Snapshots", "/backend": "Backend console" };

export function Topbar() {
  const { phase, grinch, rollback, site, snapshot, startDemo, demo } = useScenario();
  const pending = useScenario((s) => s.server.pending);
  const incidentId = useScenario((s) => s.server.incident?.state.betterstack.incidentId);
  const pathname = usePathname();
  const router = useRouter();
  const clock = useIncidentClock();
  const snap = SNAPSHOTS.find((s) => s.num === snapshot)!;
  const live = snapshot === INCIDENT_SNAPSHOT;
  const incident = phase !== "calm";
  const siteName = SITES.find((s) => s.id === site)?.name ?? "";
  const page = PAGES[pathname];

  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-white/[0.06] bg-background/80 px-5 backdrop-blur">
      <nav className="flex items-center gap-1.5 text-[13px]">
        <span className="text-white/40">AlbaMart CZ</span>
        <ChevronRight className="size-3.5 text-white/20" />
        {page ? (
          <span className="text-white/85">{page}</span>
        ) : (
          <>
            <span className="text-white/60">{siteName}</span>
            {incident && site === "prague-1" && (
              <>
                <ChevronRight className="size-3.5 text-white/20" />
                <span className={cn(phase === "rolledBack" ? "text-ok" : "text-orange-400")}>
                  {incidentId ? incidentLabel(incidentId) : scenario.incident.id}
                  {phase === "rolledBack" && " · resolved"}
                </span>
              </>
            )}
          </>
        )}
      </nav>

      <div className="ml-auto">
        <SourceBadges />
      </div>

      <Link href="/snapshots" className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[12.5px] tabular-nums text-white/50 transition hover:bg-white/[0.05] hover:text-white/80">
        <span className={cn("size-1.5 rounded-full", incident && phase !== "rolledBack" ? "bg-alert shadow-[0_0_6px_var(--alert)]" : "bg-ok")} />
        Snapshot #{snap.num} · {live ? `${clock ?? "--:--:--"} UTC` : new Date(snap.tsStart).toISOString().slice(5, 16).replace("T", " ")}
      </Link>

      <button
        onClick={() => {
          if (pathname !== "/") router.push("/");
          startDemo();
        }}
        disabled={demo.running}
        className="flex h-9 items-center gap-2 rounded-lg border border-white/10 px-3 text-[13.5px] font-medium text-white/85 transition hover:bg-white/[0.06] disabled:opacity-50"
      >
        <Play className="size-4 text-primary" />
        {demo.running ? "Demo running…" : "Demo · 30s"}
      </button>

      <CallButton />

      <button
        data-demo="rollback"
        disabled={phase !== "found" || pending !== null}
        onClick={() => {
          void rollback();
          if (pathname !== "/") router.push("/");
        }}
        className="flex h-9 items-center gap-2 rounded-lg bg-primary px-3.5 text-[13.5px] font-medium text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-white/35"
      >
        {pending === "rollback" ? <Loader2 className="size-4 animate-spin" /> : <RotateCcw className="size-4" />}
        {grinch ? `Roll back ${grinch}` : "Roll back"}
      </button>
    </header>
  );
}
