"use client";

import { ArrowRight, Lock, Map } from "@/components/icons";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Card, PageBody, StatCard } from "@/components/shell/app-shell";
import { INCIDENT_SNAPSHOT, useScenario } from "@/lib/store";
import { cn } from "@/lib/utils";
import { SourceBadge, Skeleton } from "./source-badge";
import { fmtTs, useApi } from "./use-api";

type Snap = {
  id: string;
  num: string;
  name: string;
  tsStart: number;
  locked: boolean;
  isLast: boolean;
  totalDevCount: number;
  deviceAddedCount: number;
  deviceRemovedCount: number;
  creator: string | null;
};
type Compare = {
  before: string;
  after: string;
  changes: { id: string; hostname: string; ts: string; author: string; ticket: string | null; summary: string }[];
  added: string[];
  removed: string[];
  addedCount: number;
  removedCount: number;
};
type Resp = { source: string; snapshots: Snap[]; compare: Compare | null };

export function SnapshotsPage() {
  const { snapshot, setSnapshot } = useScenario();
  const router = useRouter();
  const [pair, setPair] = useState<{ before: string; after: string }>({ before: String(INCIDENT_SNAPSHOT - 1), after: String(INCIDENT_SNAPSHOT) });
  const { data, loading, error } = useApi<Resp>(`/api/ui/snapshots?before=${pair.before}&after=${pair.after}`);
  const snaps = data?.snapshots ?? [];
  const cmp = data?.compare;

  const pick = (num: string) => {
    if (num === pair.after || num === pair.before) return;
    setPair((p) => (Number(num) > Number(p.after) ? { before: p.after, after: num } : { before: num, after: p.after }));
  };
  const after = snaps.find((s) => s.num === pair.after);
  const before = snaps.find((s) => s.num === pair.before);

  return (
    <PageBody
      title="Snapshots"
      description="IP Fabric discovers the whole network every night. Pick two snapshots to see exactly what changed."
      actions={
        <div className="flex items-center gap-3">
          <SourceBadge name="IP Fabric" source={data?.source} />
          <button
            onClick={() => {
              setSnapshot(Number(pair.after));
              router.push("/");
            }}
            className="flex h-9 items-center gap-2 rounded-lg bg-primary px-3.5 text-[13.5px] font-medium text-primary-foreground transition hover:bg-primary/90"
          >
            <Map className="size-4" /> Open #{pair.after} on the map
          </button>
        </div>
      }
    >
      <div className="grid grid-cols-[340px_1fr] gap-4">
        <Card className="h-fit p-2">
          <div className="px-3 pb-2 pt-2 text-[12px] text-white/40">Click a snapshot to compare it</div>
          {!snaps.length && loading ? (
            <Skeleton rows={5} />
          ) : (
            <ol className="relative">
              {snaps.map((s, i) => {
                const role = s.num === pair.after ? "after" : s.num === pair.before ? "before" : null;
                const incident = s.num === String(INCIDENT_SNAPSHOT);
                return (
                  <li key={s.id}>
                    <button onClick={() => pick(s.num)} className={cn("relative flex w-full items-start gap-3 rounded-xl px-3 py-3 text-left transition", role ? "bg-white/[0.06]" : "hover:bg-white/[0.03]")}>
                      {i < snaps.length - 1 && <span className="absolute left-[21px] top-8 h-[calc(100%-12px)] w-px bg-white/[0.08]" />}
                      <span className={cn("relative z-10 mt-1 size-3 shrink-0 rounded-full ring-4 ring-card", incident ? "bg-alert" : "bg-primary")} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="text-[14px] font-medium">#{s.num}</span>
                          {s.locked && <Lock className="size-3 text-white/40" />}
                          {snapshot === Number(s.num) && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-white/70">on map</span>}
                          {role && <span className="ml-auto rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-black">{role}</span>}
                        </span>
                        <span className="block text-[12.5px] text-white/55">
                          {s.name}
                          {s.creator ? ` · by ${s.creator}` : ""}
                        </span>
                        <span className="block text-[12px] tabular-nums text-white/35">
                          {fmtTs(s.tsStart)} UTC · {s.totalDevCount.toLocaleString()} devices
                          {s.deviceAddedCount ? ` · +${s.deviceAddedCount}` : ""}
                          {s.deviceRemovedCount ? ` −${s.deviceRemovedCount}` : ""}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
        </Card>

        <div className="space-y-4">
          <Card className="flex items-center gap-5 px-5 py-4">
            <div>
              <div className="text-[12px] text-white/40">Before</div>
              <div className="text-[16px] font-medium">#{pair.before}</div>
              <div className="text-[12px] text-white/35">{before ? fmtTs(before.tsStart) : ""}</div>
            </div>
            <ArrowRight className="size-4 text-white/30" />
            <div>
              <div className="text-[12px] text-white/40">After</div>
              <div className="text-[16px] font-medium">#{pair.after}</div>
              <div className="text-[12px] text-white/35">{after ? fmtTs(after.tsStart) : ""}</div>
            </div>
            <div className="ml-auto text-right text-[13px] text-white/45">
              {after && before ? `${before.totalDevCount.toLocaleString()} → ${after.totalDevCount.toLocaleString()} devices` : ""}
            </div>
          </Card>

          <div className="grid grid-cols-3 gap-3">
            <StatCard label="Config changes" value={cmp ? String(cmp.changes.length) : "—"} tone={cmp?.changes.some((c) => c.hostname === "SW-14") ? "text-orange-300" : "text-white"} />
            <StatCard label="Devices added" value={cmp ? String(cmp.addedCount) : "—"} tone="text-ok" />
            <StatCard label="Devices removed" value={cmp ? String(cmp.removedCount) : "—"} tone={cmp?.removedCount ? "text-alert" : "text-white"} />
          </div>

          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-3">
              <span className="text-[13px] font-medium">What changed</span>
              {loading && <span className="text-[12px] text-white/35">comparing…</span>}
            </div>
            {error ? (
              <p className="p-5 text-[13px] text-alert">Could not compare: {error}</p>
            ) : !cmp ? (
              <Skeleton rows={4} />
            ) : (
              <ul className={cn("transition-opacity", loading && "opacity-50")}>
                {cmp.changes.map((c) => (
                  <li key={c.id} className="flex items-center gap-3 border-b border-white/[0.04] px-5 py-3 text-[13px]">
                    <span className={cn("size-2 shrink-0 rounded-full", c.hostname === "SW-14" ? "bg-grinch" : "bg-white/25")} />
                    <span className={cn("w-32 shrink-0 truncate font-medium", c.hostname === "SW-14" ? "text-grinch" : "text-white/85")}>{c.hostname}</span>
                    <span className="flex-1 truncate text-white/55">{c.summary}</span>
                    <span className="shrink-0 text-[12px] text-white/40">{c.author !== "unknown" ? c.author : ""}</span>
                    <span className="w-24 shrink-0 text-right tabular-nums text-white/35">{fmtTs(c.ts)}</span>
                  </li>
                ))}
                {cmp.added.map((h) => (
                  <li key={h} className="flex items-center gap-3 border-b border-white/[0.04] px-5 py-3 text-[13px]">
                    <span className="size-2 shrink-0 rounded-full bg-ok" />
                    <span className="w-32 shrink-0 truncate font-medium text-white/85">{h}</span>
                    <span className="flex-1 text-ok/80">Device added</span>
                  </li>
                ))}
                {cmp.removed.map((h) => (
                  <li key={h} className="flex items-center gap-3 border-b border-white/[0.04] px-5 py-3 text-[13px]">
                    <span className="size-2 shrink-0 rounded-full bg-alert" />
                    <span className="w-32 shrink-0 truncate font-medium text-white/85">{h}</span>
                    <span className="flex-1 text-alert/80">Device removed</span>
                  </li>
                ))}
                {cmp.addedCount + cmp.removedCount > cmp.added.length + cmp.removed.length && (
                  <li className="px-5 py-3 text-[12.5px] text-white/40">
                    {cmp.addedCount} added and {cmp.removedCount} removed in total. IP Fabric lists device names only for neighbouring snapshots.
                  </li>
                )}
                {cmp.changes.length + cmp.addedCount + cmp.removedCount === 0 && <li className="px-5 py-8 text-center text-[13px] text-white/40">Nothing changed between these snapshots.</li>}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </PageBody>
  );
}
