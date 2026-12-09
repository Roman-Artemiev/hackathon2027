"use client";

import { useHover } from "@/lib/store";
import { cn } from "@/lib/utils";

const TONE = {
  ok: "bg-ok/15 text-ok border-ok/30",
  alert: "bg-alert/15 text-alert border-alert/30",
  warn: "bg-orange-400/15 text-orange-300 border-orange-400/30",
  grinch: "bg-grinch/15 text-grinch border-grinch/40",
};

/** Follows the pointer over a rack unit in the 3D scene. */
export function HoverCard() {
  const { info, x, y } = useHover();
  if (!info) return null;
  const left = Math.min(x + 18, window.innerWidth - 300);
  const top = Math.min(y + 14, window.innerHeight - 230);
  return (
    <div
      className="pointer-events-none fixed z-50 w-[280px] rounded-xl border border-white/10 bg-[#0b0d14]/95 p-3 shadow-2xl shadow-black/60 backdrop-blur-xl"
      style={{ left, top }}
    >
      <div className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-white/40">{info.eyebrow}</div>
      <div className="mt-1 flex items-center justify-between gap-2">
        <div className="truncate text-[15px] font-medium text-white">{info.title}</div>
        <span className={cn("shrink-0 rounded border px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-wider", TONE[info.status.tone])}>
          {info.status.label}
        </span>
      </div>
      <dl className="mt-2.5 grid grid-cols-[72px_1fr] gap-x-2 gap-y-1 border-t border-white/[0.07] pt-2.5 text-[12px]">
        {info.rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-white/40">{k}</dt>
            <dd className="truncate font-mono text-[11.5px] text-white/85">{v}</dd>
          </div>
        ))}
      </dl>
      {info.note && <p className="mt-2 rounded-md border border-grinch/25 bg-grinch/[0.07] px-2 py-1.5 font-mono text-[10.5px] leading-snug text-grinch/90">{info.note}</p>}
    </div>
  );
}
