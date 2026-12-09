"use client";

import { Pause, Play } from "@/components/icons";
import { useEffect, useState } from "react";
import { formatMttr, useMttr } from "@/lib/client/use-mttr";
import { layoutFor } from "@/lib/site-layouts";
import { STEPS, stepIndex, useScenario, type Floor } from "@/lib/store";
import { cn } from "@/lib/utils";
import { Panel, StatusPill } from "./panel";

const AUTOPLAY_MS = 6000;

/** Site title (top-left) + one floating control bar (bottom-centre): steps and floors. */
export function Hud() {
  const { phase, advanceTo, resetDemo, site, floor, setFloor, alertCount, grinch } = useScenario();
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

  const incident = site === "prague-1";
  const pill =
    !incident || phase === "calm" ? (
      <StatusPill tone="ok">All systems normal</StatusPill>
    ) : phase === "rolledBack" ? (
      <StatusPill tone="ok">Resolved · MTTR {mttr !== null ? formatMttr(mttr) : "—"}</StatusPill>
    ) : phase === "found" ? (
      <StatusPill tone="grinch">Root cause: {grinch ?? "found"}</StatusPill>
    ) : (
      <StatusPill tone="alert">{alertCount} alerts · payments down</StatusPill>
    );

  const floors: { f: Floor; label: string; title: string }[] =
    layout.floors.length > 1 ? [{ f: "all", label: "All", title: "Both floors" }, ...layout.floors.map((t, i) => ({ f: i as Floor, label: `F${i + 1}`, title: t }))] : [];

  return (
    <>
      <div className="pointer-events-none absolute left-6 top-5">
        <h1 className="text-[28px] font-semibold leading-none tracking-[-0.02em] text-white drop-shadow-[0_2px_16px_rgba(0,0,0,0.9)]">{layout.title}</h1>
        <div className="mt-3">{pill}</div>
      </div>

      <div className="absolute bottom-5 left-[calc((100%-372px)/2)] -translate-x-1/2">
        <Panel className="flex items-center gap-1 rounded-full p-1.5">
          <button
            onClick={() => setPlaying((p) => !p)}
            className="grid size-9 place-items-center rounded-full bg-primary text-primary-foreground transition hover:bg-primary/85"
            aria-label={playing ? "Pause" : "Play"}
          >
            {playing ? <Pause className="size-3.5 fill-current" /> : <Play className="ml-0.5 size-3.5 fill-current" />}
          </button>
          <div className="flex items-center pl-1">
            {STEPS.map((s, i) => (
              <div key={s.key} className="flex items-center">
                {i > 0 && <span className={cn("h-px w-4", i <= idx ? "bg-white/50" : "bg-white/12")} />}
                <button
                  onClick={() => void advanceTo(s.phase)}
                  disabled={pending !== null}
                  className={cn(
                    "flex h-9 items-center gap-2 rounded-full px-3 text-[13px] font-medium transition",
                    i === idx ? "bg-white/[0.1] text-white" : i < idx ? "text-white/70 hover:text-white" : "text-white/40 hover:text-white/75",
                  )}
                >
                  <span
                    className={cn(
                      "grid size-[18px] place-items-center rounded-full text-[10px]",
                      i === idx ? "bg-white text-black" : i < idx ? "bg-ok/20 text-ok" : "bg-white/[0.07] text-white/50",
                    )}
                  >
                    {s.key}
                  </span>
                  {s.label}
                </button>
              </div>
            ))}
          </div>
          {floors.length > 0 && (
            <>
              <span className="mx-1.5 h-5 w-px bg-white/10" />
              <div className="flex items-center rounded-full bg-white/[0.04] p-0.5">
                {floors.map((o) => (
                  <button
                    key={o.label}
                    title={o.title}
                    onClick={() => setFloor(o.f)}
                    className={cn("h-8 rounded-full px-3 text-[12.5px] font-medium transition", floor === o.f ? "bg-white/[0.12] text-white" : "text-white/45 hover:text-white/80")}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </>
          )}
        </Panel>
      </div>
    </>
  );
}
