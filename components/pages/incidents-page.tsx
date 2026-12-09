"use client";

import { Map } from "@/components/icons";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { StatusPill } from "@/components/overlay/panel";
import { Card, PageBody, StatCard } from "@/components/shell/app-shell";
import { incidentLabel } from "@/lib/client/incident";
import { formatMttr, useMttr } from "@/lib/client/use-mttr";
import { useScenario, type Phase } from "@/lib/store";
import { cn } from "@/lib/utils";
import { SourceBadge, Skeleton } from "./source-badge";
import { duration, fmtTs, useApi } from "./use-api";

type BsIncident = { id: string; name: string | null; status: string | null; started_at: string | null; resolved_at: string | null; url: string | null; source: string };
type Resp = { scenario: { id: string; name: string; started_at: string; site: string }; incidents: BsIncident[]; source: string };
type Tone = "alert" | "warn" | "ok" | "grinch" | "muted";

const toneOf = (status: string | null): Tone => (status === "Resolved" ? "ok" : status === "Acknowledged" ? "warn" : status ? "alert" : "muted");

const TIMELINE = [
  { t: "02:58", text: "j.novak changes ACL PROD-IN line 40 on SW-14 (rack R7). No ticket.", tone: "bg-grinch", phase: "storm" },
  { t: "03:00", text: "payments-api can't reach db-7-01:5432. First alerts in Better Stack.", tone: "bg-alert", phase: "storm" },
  { t: "03:04", text: "500 alerts across 4 services.", tone: "bg-alert", phase: "storm" },
  { t: "03:05", text: "Rudolph correlates alerts with the IP Fabric snapshot diff: SW-14 is the root cause.", tone: "bg-grinch", phase: "found" },
  { t: "03:06", text: "Path lookup with the change reverted: web-01 → db-7-01 restored, 0 new violations.", tone: "bg-sky-400", phase: "found" },
  { t: "03:09", text: "SW-14 rolled back. Alerts drop to 0. Summary posted to Better Stack.", tone: "bg-ok", phase: "rolledBack" },
];
const ORDER: Phase[] = ["calm", "storm", "found", "rolledBack"];
const SCENARIO_STATUS: Record<Phase, [string, Tone]> = { calm: ["Not started", "muted"], storm: ["Investigating", "alert"], found: ["Root cause found", "grinch"], rolledBack: ["Resolved", "ok"] };

export function IncidentsPage() {
  const { phase, storm } = useScenario();
  const bs = useScenario((s) => s.server.incident?.state.betterstack);
  const mttr = useMttr();
  const scenarioLabel = bs && phase !== "calm" ? incidentLabel(bs.incidentId) : "INC-1207";
  const router = useRouter();
  const { data, loading, error } = useApi<Resp>("/api/ui/incidents");
  const live = data?.incidents ?? [];
  const [sel, setSel] = useState<string>("scenario");

  const open = live.filter((i) => i.status && i.status !== "Resolved");
  const resolved = live.filter((i) => i.status === "Resolved" && i.started_at && i.resolved_at);
  const mttrs = resolved.map((i) => Date.parse(i.resolved_at!) - Date.parse(i.started_at!)).sort((a, b) => a - b);
  const median = mttrs.length ? mttrs[Math.floor(mttrs.length / 2)] : null;
  const picked = live.find((i) => i.id === sel);

  return (
    <PageBody title="Incidents" description="Straight from your Better Stack account. The demo incident INC-1207 is pinned on top." actions={<SourceBadge name="Better Stack" source={data?.source} />}>
      <div className="grid grid-cols-4 gap-3">
        <StatCard label="Open now" value={data ? String(open.length) : "—"} hint="Better Stack" tone={open.length ? "text-alert" : "text-ok"} />
        <StatCard label="Resolved" value={data ? String(resolved.length) : "—"} hint={`of last ${live.length}`} tone="text-ok" />
        <StatCard label="Median time to resolve" value={median != null ? duration(new Date(0).toISOString(), new Date(median).toISOString()) : "—"} hint="Better Stack" />
        <StatCard label="INC-1207 with Rudolph" value={phase === "rolledBack" && mttr !== null ? formatMttr(mttr) : "—"} hint="was ~47 min" tone="text-primary" trend={{ dir: "down", text: "77%", good: true }} />
      </div>

      <div className="mt-6 grid grid-cols-[1fr_420px] gap-4">
        <Card className="overflow-hidden">
          <button
            onClick={() => setSel("scenario")}
            className={cn("flex w-full items-center gap-4 border-b border-white/[0.06] px-5 py-4 text-left transition", sel === "scenario" ? "bg-white/[0.05]" : "hover:bg-white/[0.025]")}
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-[12px] text-white/40">
                <span className="rounded-full bg-gold/15 px-2 py-0.5 text-[11px] font-medium text-gold">Demo scenario</span>
                <span>{scenarioLabel}</span>·<span>Prague-1</span>·<span>Dec 24 · 03:00</span>
              </div>
              <div className="mt-1 truncate text-[14px] font-medium text-white/90">Payments API not responding</div>
              <div className="mt-0.5 truncate text-[12.5px] text-white/45">{phase === "found" || phase === "rolledBack" ? "Root cause: SW-14 ACL line 40 changed at 02:58" : "500 alerts, cause unknown"}</div>
            </div>
            <StatusPill tone={SCENARIO_STATUS[phase][1]}>{SCENARIO_STATUS[phase][0]}</StatusPill>
          </button>

          <div className="flex items-center justify-between px-5 pb-1 pt-4 text-[12px] text-white/40">
            <span>Better Stack · recent incidents</span>
            {data && <span>{live.length} loaded</span>}
          </div>
          {loading ? (
            <Skeleton rows={5} />
          ) : error ? (
            <p className="p-5 text-[13px] text-alert">Could not load Better Stack: {error}</p>
          ) : (
            live.map((x) => (
              <button
                key={x.id}
                onClick={() => setSel(x.id)}
                className={cn("flex w-full items-center gap-4 border-b border-white/[0.04] px-5 py-3.5 text-left transition", sel === x.id ? "bg-white/[0.05]" : "hover:bg-white/[0.025]")}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-[12px] text-white/40">
                    <span className="tabular-nums">#{x.id}</span>·<span>{fmtTs(x.started_at)} UTC</span>
                  </div>
                  <div className="mt-0.5 truncate text-[14px] text-white/85">{x.name ?? "Untitled incident"}</div>
                  <div className="mt-0.5 text-[12px] text-white/40">{x.resolved_at ? `resolved in ${duration(x.started_at, x.resolved_at)}` : `open for ${duration(x.started_at, null)}`}</div>
                </div>
                <StatusPill tone={toneOf(x.status)}>{x.status ?? "unknown"}</StatusPill>
              </button>
            ))
          )}
        </Card>

        {sel === "scenario" || !picked ? (
          <Card className="h-fit p-5">
            <div className="flex items-center justify-between">
              <span className="text-[12px] text-white/40">{scenarioLabel} · Prague-1 · demo scenario</span>
              <StatusPill tone={SCENARIO_STATUS[phase][1]}>{SCENARIO_STATUS[phase][0]}</StatusPill>
            </div>
            <h2 className="mt-2 text-[20px] font-semibold leading-snug tracking-[-0.01em]">Payments API not responding</h2>
            <p className="mt-1 text-[13.5px] text-white/55">Christmas Eve. 500 alerts in 4 minutes. Rudolph ties them to one network change.</p>
            <div className="mt-5 text-[12px] text-white/40">Timeline (UTC)</div>
            <ol className="mt-3 space-y-3">
              {TIMELINE.map((e) => {
                const reached = ORDER.indexOf(phase) >= ORDER.indexOf(e.phase as Phase);
                return (
                  <li key={e.t} className={cn("flex gap-3 text-[13px] transition", !reached && "opacity-30")}>
                    <span className="w-11 shrink-0 tabular-nums text-white/45">{e.t}</span>
                    <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", e.tone)} />
                    <span className="leading-relaxed text-white/75">{e.text}</span>
                  </li>
                );
              })}
            </ol>
            <button
              onClick={() => {
                if (phase === "calm") void storm();
                router.push("/");
              }}
              className="mt-6 flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-primary text-[13.5px] font-medium text-primary-foreground transition hover:bg-primary/90"
            >
              <Map className="size-4" /> {phase === "calm" ? "Start it on the map" : "Open on the map"}
            </button>
          </Card>
        ) : (
          <Card className="h-fit p-5">
            <div className="flex items-center justify-between">
              <span className="text-[12px] tabular-nums text-white/40">Better Stack #{picked.id}</span>
              <StatusPill tone={toneOf(picked.status)}>{picked.status ?? "unknown"}</StatusPill>
            </div>
            <h2 className="mt-2 text-[20px] font-semibold leading-snug tracking-[-0.01em]">{picked.name ?? "Untitled incident"}</h2>
            <dl className="mt-5 grid grid-cols-[100px_1fr] gap-y-2 text-[13px]">
              <dt className="text-white/40">Started</dt>
              <dd className="tabular-nums">{fmtTs(picked.started_at)} UTC</dd>
              <dt className="text-white/40">Resolved</dt>
              <dd className="tabular-nums">{picked.resolved_at ? `${fmtTs(picked.resolved_at)} UTC` : "still open"}</dd>
              <dt className="text-white/40">Duration</dt>
              <dd>{duration(picked.started_at, picked.resolved_at)}</dd>
              <dt className="text-white/40">Source</dt>
              <dd>{picked.source === "live" ? "Better Stack API (live)" : picked.source}</dd>
            </dl>
            {picked.url && (
              <a href={picked.url} target="_blank" rel="noreferrer" className="mt-6 flex h-9 w-full items-center justify-center rounded-lg bg-white/[0.07] text-[13.5px] font-medium text-white/85 transition hover:bg-white/[0.12]">
                Open in Better Stack
              </a>
            )}
          </Card>
        )}
      </div>
    </PageBody>
  );
}
