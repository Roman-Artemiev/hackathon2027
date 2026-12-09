"use client";

import { Pause, Play } from "lucide-react";
import { useEffect, useState } from "react";
import { formatMttr, useMttr } from "@/lib/client/use-mttr";
import { layoutFor } from "@/lib/site-layouts";
import { STEPS, stepIndex, useScenario } from "@/lib/store";
import { cn } from "@/lib/utils";
import { FloorSwitch } from "./floor-switch";
import { Panel } from "./panel";

const AUTOPLAY_MS = 6000;

/**
 * Title + 3 step tabs. Space plays, 1/2/3 jump, H hunts, R rolls back, Esc resets.
 * Every step goes through the server (/api/incident/*); the phase shown is the server's.
 */
export function Hud() {
  const { phase, advanceTo, resetDemo, site, alertCount } = useScenario();
  const pending = useScenario((s) => s.server.pending);
  const mttr = useMttr();
  const [playing, setPlaying] = useState(false);
  const idx = stepIndex(phase);
  const layout = layoutFor(site);

  useEffect(() => {
    if (!playing) return;
    const id = setTimeout(
      () => {
        if (idx >= STEPS.length - 1) setPlaying(false);
        else void advanceTo(STEPS[idx + 1].phase).then((ok) => ok || setPlaying(false));
      },
      idx < 0 ? 300 : AUTOPLAY_MS,
    );
    return () => clearTimeout(id);
  }, [playing, idx, advanceTo]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input,textarea")) return;
      const k = e.key.toLowerCase();
      if (k === " ") {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (k === "h") void advanceTo("found");
      else if (k === "r") void advanceTo("rolledBack");
      else if (k === "escape") {
        setPlaying(false);
        void resetDemo();
      } else {
        const s = STEPS.find((x) => x.key === k);
        if (s) void advanceTo(s.phase);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [advanceTo, resetDemo]);

  const stats: [string, string][] =
    site !== "prague-1"
      ? layout.stats.map((s) => [s, ""])
      : phase === "calm"
        ? [
            ["10 racks", ""],
            ["48 devices", "text-sky-300"],
            ["all green", "text-ok"],
          ]
        : phase === "rolledBack"
          ? [
              [`${alertCount} alerts`, "text-ok"],
              [`MTTR ${mttr !== null ? formatMttr(mttr) : "—"}`, "text-ok"],
              ["resolved", "text-grinch"],
            ]
          : [
              [`${alertCount} alerts`, "text-alert"],
              ["payments down", "text-orange-400"],
            ];

  return (
    <div className="pointer-events-none absolute left-5 top-5 space-y-3">
      <div>
        <h1 className="text-[30px] font-normal leading-none tracking-tight text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.8)]">
          {layout.title}
        </h1>
        <div className="mt-2 flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.14em] text-white/55">
          {stats.map(([t, c], i) => (
            <span key={t} className="flex items-center gap-2">
              {i > 0 && <span className="text-white/25">•</span>}
              <span className={c}>{t}</span>
            </span>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-3">
        <Panel className="flex items-center gap-1 p-1">
          <button
            onClick={() => setPlaying((p) => !p)}
            className="grid size-8 place-items-center rounded-lg text-white/70 transition hover:bg-white/[0.06] hover:text-white"
            aria-label={playing ? "Pause" : "Play"}
          >
            {playing ? (
              <Pause className="size-3.5 fill-current" />
            ) : (
              <Play className="size-3.5 fill-current" />
            )}
          </button>
          {STEPS.map((s, i) => (
            <button
              key={s.key}
              onClick={() => void advanceTo(s.phase)}
              disabled={pending !== null}
              className={cn(
                "relative flex h-9 w-[112px] items-center gap-2 rounded-lg px-2.5 text-[13.5px] transition disabled:cursor-wait",
                i === idx
                  ? "bg-white/[0.08] text-white"
                  : "text-white/50 hover:bg-white/[0.04] hover:text-white/80",
              )}
            >
              <span
                className={cn(
                  "grid size-[18px] place-items-center rounded border font-mono text-[10px]",
                  i === idx
                    ? "border-white bg-white text-black"
                    : i < idx
                      ? "border-ok/50 text-ok"
                      : "border-white/20 text-white/45",
                )}
              >
                {s.key}
              </span>
              {s.label}
              <span className="absolute inset-x-2.5 bottom-0.5 h-[2px] overflow-hidden rounded bg-white/[0.06]">
                <span
                  key={`${playing}-${idx}`}
                  className={cn(
                    "block h-full rounded bg-white",
                    i < idx && "w-full bg-white/40",
                    i > idx && "w-0",
                    i === idx &&
                      (playing ? "animate-[grow_6s_linear_forwards]" : "w-1/3"),
                  )}
                />
              </span>
            </button>
          ))}
        </Panel>
        <FloorSwitch />
      </div>
    </div>
  );
}
