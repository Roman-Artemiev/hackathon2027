"use client";

import { Search } from "@/components/icons";
import { useMemo, useState } from "react";
import { Card, PageBody, StatCard } from "@/components/shell/app-shell";
import { cn } from "@/lib/utils";
import { SourceBadge, Skeleton } from "./source-badge";
import { fmtTs, useApi } from "./use-api";

type Change = {
  id: string;
  hostname: string;
  ts: string;
  at: number;
  author: string;
  ticket: string | null;
  section: string;
  summary: string;
  diff: { line: number; op: " " | "+" | "-"; text: string }[];
  snapshot: string;
  site: string;
  place: string;
  model: string | null;
  mgmtIp: string | null;
  inWindow: boolean;
  grinch: boolean;
  score: number | null;
};
type Resp = { source: string; snapshots: string[]; incident: { id: string; firstAlert: string; windowMin: number }; changes: Change[] };
type Filter = "all" | "window" | "noticket" | "dc";

const known = (c: Change) => c.author && c.author !== "unknown";
/** IP Fabric's own summary for routine changes is generic; show the first changed line instead. */
const what = (c: Change) => (/^\d+ line\(s\)/.test(c.summary) ? (c.diff.find((l) => l.op === "+") ?? c.diff.find((l) => l.op === "-"))?.text.trim() ?? c.summary : c.summary);

export function ChangesPage() {
  const { data, loading, error } = useApi<Resp>("/api/ui/changes");
  const rows = useMemo(() => data?.changes ?? [], [data]);
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string | null>(null);

  const shown = rows.filter(
    (r) =>
      (filter === "all" || (filter === "window" ? r.inWindow : filter === "noticket" ? known(r) && !r.ticket : r.site.startsWith("Prague"))) &&
      (!q || `${r.hostname} ${r.site} ${r.summary} ${r.author} ${what(r)}`.toLowerCase().includes(q.toLowerCase())),
  );
  const selected = rows.find((r) => r.id === sel) ?? rows.find((r) => r.grinch) ?? shown[0];
  const range = data ? `#${data.snapshots[0]} → #${data.snapshots.at(-1)}` : "";

  return (
    <PageBody
      title="Changes"
      description={`Every configuration change IP Fabric found between snapshots ${range}, with the real line diff.`}
      actions={<SourceBadge name="IP Fabric" source={data?.source} />}
    >
      <div className="grid grid-cols-4 gap-3">
        <StatCard label="Changes" value={data ? String(rows.length) : "—"} hint={data ? `${data.snapshots.length - 1} snapshot diffs` : ""} />
        <StatCard label="In incident window" value={data ? String(rows.filter((r) => r.inWindow).length) : "—"} hint={data ? `${data.incident.windowMin} min before ${data.incident.firstAlert.slice(11, 16)}` : ""} tone="text-orange-300" />
        <StatCard label="No ticket" value={data ? String(rows.filter((r) => known(r) && !r.ticket).length) : "—"} hint="known author, no ticket" tone="text-alert" />
        <StatCard label="Devices touched" value={data ? String(new Set(rows.map((r) => r.hostname)).size) : "—"} hint={data ? `${new Set(rows.map((r) => r.site)).size} sites` : ""} />
      </div>

      <div className="mt-6 grid grid-cols-[1fr_400px] gap-4">
        <Card className="overflow-hidden">
          <div className="flex items-center gap-2 border-b border-white/[0.06] p-3">
            {(
              [
                ["all", "All"],
                ["window", "Incident window"],
                ["noticket", "No ticket"],
                ["dc", "Data centers"],
              ] as [Filter, string][]
            ).map(([f, label]) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={cn("h-8 rounded-full px-3 text-[13px] transition", filter === f ? "bg-white text-black" : "text-white/55 hover:bg-white/[0.06] hover:text-white")}
              >
                {label}
              </button>
            ))}
            <div className="ml-auto flex h-8 w-56 items-center gap-2 rounded-full bg-white/[0.04] px-3">
              <Search className="size-3.5 text-white/35" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search device, site, line" className="w-full bg-transparent text-[13px] outline-none placeholder:text-white/30" />
            </div>
          </div>
          {loading ? (
            <Skeleton />
          ) : error ? (
            <p className="p-6 text-[13px] text-alert">Could not load changes: {error}</p>
          ) : (
            <table className="w-full text-left text-[13px]">
              <thead className="text-[12px] text-white/40">
                <tr className="border-b border-white/[0.06]">
                  <th className="px-4 py-2.5 font-normal">When (UTC)</th>
                  <th className="py-2.5 font-normal">Device</th>
                  <th className="py-2.5 pr-4 font-normal">What changed</th>
                  <th className="py-2.5 pr-4 font-normal">Who</th>
                  <th className="py-2.5 pr-4 font-normal">Snapshot</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => setSel(r.id)}
                    className={cn("cursor-pointer border-b border-white/[0.04] transition", selected?.id === r.id ? "bg-white/[0.05]" : "hover:bg-white/[0.025]")}
                  >
                    <td className="whitespace-nowrap px-4 py-3 tabular-nums text-white/50">{fmtTs(r.ts)}</td>
                    <td className="py-3 pr-3">
                      <div className="flex items-center gap-2">
                        <span className={cn("font-medium", r.grinch ? "text-grinch" : "text-white/90")}>{r.hostname}</span>
                        {r.grinch && <span className="rounded-full bg-grinch/15 px-2 py-0.5 text-[11px] text-grinch">Grinch</span>}
                        {r.inWindow && !r.grinch && <span className="rounded-full bg-orange-400/15 px-2 py-0.5 text-[11px] text-orange-300">In window</span>}
                      </div>
                      <div className="text-[12px] text-white/35">{r.site}</div>
                    </td>
                    <td className="max-w-[260px] truncate py-3 pr-4 font-mono text-[12px] text-white/65">{what(r)}</td>
                    <td className="py-3 pr-4">
                      <div className="text-white/70">{known(r) ? r.author : "—"}</div>
                      <div className={cn("text-[12px]", known(r) && !r.ticket ? "text-alert" : "text-white/35")}>{known(r) ? (r.ticket ?? "no ticket") : "not recorded"}</div>
                    </td>
                    <td className="py-3 pr-4 tabular-nums text-white/45">#{r.snapshot}</td>
                  </tr>
                ))}
                {shown.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-white/40">
                      No changes match.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </Card>

        {selected && <ChangeDetail r={selected} />}
      </div>
    </PageBody>
  );
}

function ChangeDetail({ r }: { r: Change }) {
  return (
    <Card className="sticky top-0 h-fit p-5">
      <div className="text-[12px] text-white/40">
        {fmtTs(r.ts)} UTC · caught in snapshot #{r.snapshot}
      </div>
      <h2 className={cn("mt-1 text-[20px] font-semibold tracking-[-0.01em]", r.grinch && "text-grinch")}>{r.hostname}</h2>
      <p className="mt-1 text-[13.5px] leading-relaxed text-white/60">{r.summary}</p>
      <dl className="mt-4 grid grid-cols-[84px_1fr] gap-y-2 text-[13px]">
        <dt className="text-white/40">Where</dt>
        <dd className="text-white/80">{r.place.split(" · ").slice(0, -1).join(" · ") || r.site}</dd>
        <dt className="text-white/40">Model</dt>
        <dd>{r.model ?? "—"}</dd>
        <dt className="text-white/40">Mgmt IP</dt>
        <dd className="tabular-nums">{r.mgmtIp ?? "—"}</dd>
        <dt className="text-white/40">Section</dt>
        <dd className="font-mono text-[12px]">{r.section}</dd>
        <dt className="text-white/40">Who</dt>
        <dd>{known(r) ? r.author : "not recorded by IP Fabric"}</dd>
        <dt className="text-white/40">Ticket</dt>
        <dd className={known(r) && !r.ticket ? "text-alert" : ""}>{known(r) ? (r.ticket ?? "No ticket") : "—"}</dd>
        {r.score !== null && (
          <>
            <dt className="text-white/40">Suspicion</dt>
            <dd className={r.grinch ? "text-grinch" : ""}>
              {r.score.toFixed(2)} {r.grinch ? "· root cause" : ""}
            </dd>
          </>
        )}
      </dl>
      <div className="mt-5 text-[12px] text-white/40">Config diff from IP Fabric</div>
      <pre className="mt-2 max-h-72 overflow-auto rounded-xl bg-black/40 p-3 font-mono text-[12px] leading-relaxed">
        {r.diff.map((l, i) => (
          <div key={i} className={l.op === "+" ? "text-ok" : l.op === "-" ? "text-alert" : "text-white/40"}>
            {l.op === " " ? " " : l.op} {String(l.line).padStart(3)} {l.text}
          </div>
        ))}
      </pre>
      {r.grinch && (
        <p className="mt-3 rounded-xl bg-grinch/10 p-3 text-[12.5px] leading-relaxed text-grinch">
          Two minutes before the first alert, no ticket, and 64% of the alert storm sits behind this switch. Rudolph&apos;s top suspect.
        </p>
      )}
    </Card>
  );
}
