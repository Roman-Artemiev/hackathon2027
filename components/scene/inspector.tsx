"use client";

import { Cable, Pin, X } from "lucide-react";
import { useMemo } from "react";
import { rackInspect, useInspect, type Tone } from "@/lib/inspect";
import { layoutFor } from "@/lib/site-layouts";
import { useScenario } from "@/lib/store";
import { cn } from "@/lib/utils";

const PILL: Record<Tone, string> = {
  ok: "bg-ok/15 text-ok border-ok/30",
  alert: "bg-alert/15 text-alert border-alert/30",
  warn: "bg-orange-400/15 text-orange-300 border-orange-400/30",
  grinch: "bg-grinch/15 text-grinch border-grinch/40",
};
const DOT: Record<Tone, string> = { ok: "bg-ok/70", alert: "bg-alert shadow-[0_0_6px_#ff3b5c]", warn: "bg-orange-400", grinch: "bg-grinch shadow-[0_0_6px_#a3e635]" };

/** Which item rows to show: all when pinned, otherwise 8 around the active one. */
function visibleRows(n: number, pinned: boolean, active?: number) {
  const size = pinned ? n : Math.min(8, n);
  const start = active === undefined || pinned ? 0 : Math.max(0, Math.min(n - size, active - 3));
  return Array.from({ length: size }, (_, k) => start + k);
}

/** One fixed panel (bottom-left of the map) for whatever is hovered, or the pinned rack. */
export function Inspector() {
  const hover = useInspect((s) => s.hover);
  const mapPinned = useInspect((s) => s.pinned);
  const setPinned = useInspect((s) => s.setPinned);
  const { site, selectedRack, phase, grinch, selectRack } = useScenario();
  const pinned = useMemo(() => {
    if (!selectedRack) return null;
    const layout = layoutFor(site);
    const cab = layout.cabs.find((c) => c.id === selectedRack);
    return cab ? rackInspect(layout, cab, phase, grinch) : null;
  }, [site, selectedRack, phase, grinch]);

  const info = hover ?? mapPinned ?? pinned;
  if (!info) return null;
  const isPinned = !hover && !!(mapPinned ?? pinned);

  return (
    <div className="pointer-events-auto absolute bottom-24 left-5 z-30 flex max-h-[calc(100%-200px)] w-[320px] flex-col overflow-hidden rounded-xl border border-white/10 bg-[#0b0d14]/92 shadow-2xl shadow-black/60 backdrop-blur-xl">
      <div className="border-b border-white/[0.07] p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1 truncate font-mono text-[9.5px] uppercase tracking-[0.14em] text-white/40">{info.eyebrow}</div>
          {isPinned ? (
            <button
              onClick={() => {
                selectRack(null);
                setPinned(null);
              }} className="-m-1 rounded p-1 text-white/40 transition hover:bg-white/[0.06] hover:text-white" aria-label="Close">
              <X className="size-3.5" />
            </button>
          ) : (
            <span className="flex shrink-0 items-center gap-1 whitespace-nowrap font-mono text-[9px] uppercase tracking-wider text-white/30">
              <Pin className="size-3" /> Click to pin
            </span>
          )}
        </div>
        <div className="mt-1 flex items-center justify-between gap-2">
          <div className="truncate text-[16px] font-medium text-white">{info.title}</div>
          <span className={cn("shrink-0 rounded border px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-wider", PILL[info.status.tone])}>{info.status.label}</span>
        </div>
        <dl className="mt-2.5 grid grid-cols-[72px_1fr] gap-x-2 gap-y-1 text-[12px]">
          {info.rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-white/40">{k}</dt>
              <dd className="truncate font-mono text-[11.5px] text-white/85">{v}</dd>
            </div>
          ))}
        </dl>
        {info.note && <p className="mt-2.5 rounded-md border border-grinch/25 bg-grinch/[0.07] px-2 py-1.5 font-mono text-[10.5px] leading-snug text-grinch/90">{info.note}</p>}
      </div>

      <div className="min-h-0 overflow-y-auto">
        {info.items && info.items.length > 0 && (
          <section className="px-3.5 py-2.5">
            <div className="mb-1.5 font-mono text-[9.5px] uppercase tracking-[0.14em] text-white/35">
              {info.itemsLabel ?? "Items"} · {info.items.length}
            </div>
            <ul className="space-y-0.5">
              {visibleRows(info.items.length, isPinned, info.activeItem).map((i) => {
                const it = info.items![i];
                const on = i === info.activeItem;
                return (
                <li
                  key={`${it.title}-${i}`}
                  className={cn("flex items-center gap-2 rounded-md px-1.5 py-1", on ? "bg-white/[0.12] ring-1 ring-white/25" : it.tone !== "ok" && "bg-white/[0.03]")}
                >
                  <span className={cn("size-1.5 shrink-0 rounded-full", DOT[it.tone])} />
                  <span className={cn("truncate font-mono text-[11.5px]", it.tone === "grinch" ? "text-grinch" : it.tone === "alert" ? "text-[#ff8fa3]" : "text-white/80")}>{it.title}</span>
                  <span className="ml-auto max-w-[55%] shrink-0 truncate text-right font-mono text-[10px] text-white/35">{it.sub}</span>
                </li>
                );
              })}
              {!isPinned && info.items.length > 8 && <li className="px-1.5 pt-1 font-mono text-[10px] text-white/30">{info.items.length} total · click to pin the rack</li>}
            </ul>
          </section>
        )}
        {info.cables && info.cables.length > 0 && (
          <section className="border-t border-white/[0.07] px-3.5 py-2.5">
            <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.14em] text-white/35">
              <Cable className="size-3" /> Cables · IP Fabric · {info.cables.length}
            </div>
            <ul className="space-y-0.5">
              {info.cables.slice(0, isPinned ? 40 : 6).map((c, i) => (
                <li key={i} className={cn("grid grid-cols-[1fr_12px_1fr] items-center gap-1 font-mono text-[10.5px]", c.tone === "grinch" ? "text-grinch" : "text-white/60")}>
                  <span className="truncate">{c.from}</span>
                  <span className="text-white/25">→</span>
                  <span className="truncate">{c.to}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
