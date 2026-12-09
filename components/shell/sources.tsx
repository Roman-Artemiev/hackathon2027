"use client";

import { ExternalLink } from "lucide-react";
import { healthError, incidentLabel, modeOf } from "@/lib/client/incident";
import { useScenario } from "@/lib/store";
import { cn } from "@/lib/utils";

const TONE: Record<string, string> = {
  live: "text-ok",
  mock: "text-white/45",
  replay: "text-orange-300",
  error: "text-alert",
};

function Dot({ mode }: { mode: string }) {
  return <span className={cn("size-1.5 rounded-full", mode === "live" ? "bg-ok" : mode === "error" ? "bg-alert" : mode === "replay" ? "bg-orange-300" : "bg-white/30")} />;
}

/** Compact data-source badges: Better Stack (with the run's incident link), IP Fabric, Grok. */
export function SourceBadges() {
  const health = useScenario((s) => s.server.health);
  const bs = useScenario((s) => s.server.incident?.state.betterstack);
  const phase = useScenario((s) => s.server.incident?.state.phase);
  const apiError = useScenario((s) => s.server.error);

  // Better Stack: the run's actual source wins over the configured mode.
  const bsMode = bs && phase !== "calm" ? bs.source : (modeOf(health?.betterstack) ?? bs?.source ?? "?");
  const bsErrors = bs?.errors ?? [];
  const bsTitle = [
    bs ? `Incident ${bs.incidentId} · ${bs.status}${bs.commented ? " · causes commented" : ""}${bs.logsShipped ? ` · ${bs.logsShipped} logs shipped` : ""}` : "",
    healthError(health?.betterstack),
    ...bsErrors.map((e) => `error: ${e}`),
  ]
    .filter(Boolean)
    .join("\n");

  const ipf = modeOf(health?.ipf) ?? "?";
  const grok = modeOf(health?.xai) ?? "?";
  const model = typeof health?.model === "string" ? health.model : null;

  const badge = "flex items-center gap-1.5 rounded-md border border-white/[0.07] px-2 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-white/50";
  const bsInner = (
    <>
      <Dot mode={bsErrors.length ? "error" : bsMode} />
      Better Stack
      <span className={TONE[bsMode] ?? "text-white/60"}>{bsMode}</span>
      {bs && phase !== "calm" && <span className="text-white/70">{incidentLabel(bs.incidentId)}</span>}
      {bsErrors.length > 0 && <span className="text-alert">{bsErrors.length} err</span>}
      {bs?.url && <ExternalLink className="size-3" />}
    </>
  );

  return (
    <div className="flex items-center gap-1.5">
      {bs?.url ? (
        <a href={bs.url} target="_blank" rel="noreferrer" title={bsTitle} className={cn(badge, "transition hover:bg-white/[0.05] hover:text-white/80")}>
          {bsInner}
        </a>
      ) : (
        <span title={bsTitle} className={badge}>
          {bsInner}
        </span>
      )}
      <span title={healthError(health?.ipf) ?? "IP Fabric: changes, snapshots, path check"} className={badge}>
        <Dot mode={healthError(health?.ipf) ? "error" : ipf} />
        IP Fabric <span className={TONE[ipf] ?? "text-white/60"}>{ipf}</span>
      </span>
      <span title={healthError(health?.xai) ?? (model ? `Model ${model}` : "Grok agent")} className={badge}>
        <Dot mode={healthError(health?.xai) ? "error" : grok} />
        Grok <span className={TONE[grok] ?? "text-white/60"}>{grok}</span>
      </span>
      {apiError && (
        <span title={apiError} className={cn(badge, "max-w-[180px] border-alert/30 text-alert")}>
          <Dot mode="error" />
          <span className="truncate normal-case tracking-normal">{apiError}</span>
        </span>
      )}
    </div>
  );
}
