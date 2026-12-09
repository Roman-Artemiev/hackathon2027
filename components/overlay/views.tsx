"use client";

import { Check, ChevronRight, Lock, X } from "lucide-react";
import { useMemo, useState } from "react";
import { allChanges } from "@/lib/changes";
import { SNAPSHOTS } from "@/lib/ipf/snapshots";
import { incidentLabel } from "@/lib/client/incident";
import { formatMttr, useMttr } from "@/lib/client/use-mttr";
import { scenario } from "@/lib/scenario";
import { INCIDENT_SNAPSHOT, useScenario } from "@/lib/store";
import { cn } from "@/lib/utils";
import { Eyebrow, Panel } from "./panel";

const fmt = (ts: number) => new Date(ts).toISOString().slice(5, 16).replace("T", " ");

/** Incidents / Changes / Snapshots panel (left column). */
export function Views() {
  const view = useScenario((s) => s.view);
  const setView = useScenario((s) => s.setView);
  if (view === "overview") return null;
  const title = { incidents: "Incidents", changes: "Changes", snapshots: "Snapshots" }[view];
  return (
    <Panel className="absolute bottom-5 left-5 top-[156px] flex w-[480px] flex-col overflow-hidden">
      <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3">
        <div>
          <Eyebrow>{view === "changes" ? "IP Fabric · config changes, last 7 days" : view === "snapshots" ? "IP Fabric · network snapshots" : "Better Stack · incidents"}</Eyebrow>
          <div className="mt-0.5 text-[16px] font-medium">{title}</div>
        </div>
        <button onClick={() => setView("overview")} className="rounded-md p-1.5 text-white/45 transition hover:bg-white/[0.06] hover:text-white" aria-label="Close">
          <X className="size-4" />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {view === "incidents" && <Incidents />}
        {view === "changes" && <Changes />}
        {view === "snapshots" && <Snapshots />}
      </div>
    </Panel>
  );
}

function Incidents() {
  const { phase, storm, setView } = useScenario();
  const bs = useScenario((s) => s.server.incident?.state.betterstack);
  const mttr = useMttr();
  const status = phase === "rolledBack" ? "Resolved" : phase === "calm" ? "—" : phase === "found" ? "Root cause found" : "Investigating";
  const rows = [
    { id: scenario.incident.id, label: bs && phase !== "calm" ? incidentLabel(bs.incidentId) : scenario.incident.id, name: scenario.incident.name, site: "Prague-1", at: "Dec 24 03:00", status, live: phase !== "calm" && phase !== "rolledBack", mttr: phase === "rolledBack" && mttr !== null ? formatMttr(mttr) : "—" },
    { id: "INC-1199", name: "ST0077 running on one WAN link", site: "ST0077", at: "Dec 22 14:12", status: "Monitoring", live: false, mttr: "—" },
    { id: "INC-1184", name: "/var/log full on srv-5-02", site: "Prague-1", at: "Dec 19 09:40", status: "Resolved", live: false, mttr: "26 min" },
    { id: "INC-1171", name: "Guest Wi-Fi DHCP exhausted", site: "HM0012", at: "Dec 15 18:05", status: "Resolved", live: false, mttr: "48 min" },
    { id: "INC-1160", name: "BGP flap to O2 on EDGE-RTR-2", site: "Prague-1", at: "Dec 11 06:31", status: "Resolved", live: false, mttr: "1 h 52 min" },
  ];
  return (
    <ul>
      {rows.map((r) => (
        <li key={r.id}>
          <button
            onClick={() => {
              if (r.id === scenario.incident.id) {
                if (phase === "calm") void storm();
                setView("overview");
              }
            }}
            className="flex w-full items-center gap-3 border-b border-white/[0.05] px-4 py-3 text-left transition hover:bg-white/[0.03]"
          >
            <span className={cn("size-2 shrink-0 rounded-full", r.live ? "bg-alert shadow-[0_0_8px_#ff3b5c]" : r.status === "Monitoring" ? "bg-orange-400" : "bg-ok/70")} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] text-white/45">{r.label ?? r.id}</span>
                <span className="truncate text-[13.5px] text-white/90">{r.name}</span>
              </div>
              <div className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-white/35">
                {r.site} · {r.at} · MTTR {r.mttr}
              </div>
            </div>
            <span className={cn("shrink-0 font-mono text-[10.5px]", r.live ? "text-alert" : "text-white/45")}>{r.status}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function Changes() {
  const rows = useMemo(() => allChanges(), []);
  const [open, setOpen] = useState<string | null>("chg-001");
  return (
    <ul>
      <li className="flex items-center justify-between border-b border-white/[0.05] bg-white/[0.02] px-4 py-2 font-mono text-[10px] uppercase tracking-wider text-white/40">
        <span>{rows.length} changes</span>
        <span>{rows.filter((r) => r.inWindow).length} in the 30 min before the first alert</span>
      </li>
      {rows.map((r) => (
        <li key={r.id} className={cn("border-b border-white/[0.05]", r.grinch && "bg-grinch/[0.05]")}>
          <button onClick={() => setOpen(open === r.id ? null : r.id)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-white/[0.03]">
            <span className="w-[86px] shrink-0 font-mono text-[10.5px] text-white/45">{fmt(r.at)}</span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className={cn("font-mono text-[12px]", r.grinch ? "text-grinch" : "text-white/90")}>{r.hostname}</span>
                {r.grinch && <span className="rounded border border-grinch/40 px-1 font-mono text-[9px] uppercase text-grinch">Grinch</span>}
                {r.inWindow && !r.grinch && <span className="rounded border border-orange-400/40 px-1 font-mono text-[9px] uppercase text-orange-300">In window</span>}
              </div>
              <div className="truncate text-[12px] text-white/55">{r.summary}</div>
            </div>
            <div className="shrink-0 text-right font-mono text-[10px] text-white/40">
              <div>{r.author}</div>
              <div className={r.ticket ? "" : "text-alert"}>{r.ticket ?? "no ticket"}</div>
            </div>
            {r.diff && <ChevronRight className={cn("size-3.5 shrink-0 text-white/35 transition", open === r.id && "rotate-90")} />}
          </button>
          {open === r.id && r.diff && (
            <pre className="mx-4 mb-3 overflow-x-auto rounded-md border border-white/[0.07] bg-black/40 p-2 font-mono text-[11px] leading-relaxed">
              {r.diff.map((l, i) => (
                <div key={i} className={l.op === "+" ? "text-ok" : l.op === "-" ? "text-alert" : "text-white/45"}>
                  {l.op === " " ? " " : l.op} {String(l.line).padStart(3)} {l.text}
                </div>
              ))}
            </pre>
          )}
        </li>
      ))}
    </ul>
  );
}

function Snapshots() {
  const { snapshot, setSnapshot } = useScenario();
  return (
    <ul>
      {SNAPSHOTS.map((s, i) => {
        const active = s.num === snapshot;
        const prev = SNAPSHOTS[i + 1];
        const diff = s.num === INCIDENT_SNAPSHOT ? "3 config changes · 4 devices added · 1 removed" : prev ? `${2 + ((s.num * 7) % 9)} config changes` : "baseline";
        return (
          <li key={s.id}>
            <button
              onClick={() => setSnapshot(s.num)}
              className={cn("flex w-full items-center gap-3 border-b border-white/[0.05] px-4 py-3 text-left transition", active ? "bg-white/[0.06]" : "hover:bg-white/[0.03]")}
            >
              <span className={cn("grid size-5 shrink-0 place-items-center rounded-full border", active ? "border-white bg-white text-black" : "border-white/20 text-transparent")}>
                <Check className="size-3" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[12.5px] text-white/90">#{s.num}</span>
                  <span className="truncate text-[13px] text-white/70">{s.name.replace(/^#\d+ /, "")}</span>
                  {s.locked && <Lock className="size-3 text-white/40" />}
                  {s.isLast && <span className="rounded border border-white/15 px-1 font-mono text-[9px] uppercase text-white/55">$last</span>}
                </div>
                <div className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-white/35">
                  {fmt(s.tsStart)} UTC · 3,881 devices · {diff}
                </div>
              </div>
              <span className={cn("shrink-0 font-mono text-[10.5px]", s.num === INCIDENT_SNAPSHOT ? "text-orange-400" : "text-ok/80")}>
                {s.num === INCIDENT_SNAPSHOT ? "incident" : "clean"}
              </span>
            </button>
          </li>
        );
      })}
      <li className="px-4 py-3 text-[12px] leading-relaxed text-white/45">Pick an older snapshot to see the network before the change. #{INCIDENT_SNAPSHOT} is the one taken during the incident.</li>
    </ul>
  );
}
