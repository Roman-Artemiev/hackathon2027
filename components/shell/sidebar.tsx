"use client";

import { Camera, GitCompareArrows, LayoutGrid, Siren } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { SITES } from "@/lib/site-layouts";
import { useScenario, type View } from "@/lib/store";
import { cn } from "@/lib/utils";

const NAV: { view: View; icon: typeof LayoutGrid; label: string }[] = [
  { view: "overview", icon: LayoutGrid, label: "Overview" },
  { view: "incidents", icon: Siren, label: "Incidents" },
  { view: "changes", icon: GitCompareArrows, label: "Changes" },
  { view: "snapshots", icon: Camera, label: "Snapshots" },
];

export function Sidebar() {
  const { phase, view, site, setView, setSite, alertCount } = useScenario();
  const hot = phase === "storm" || phase === "found";

  return (
    <aside className="flex h-full w-[224px] shrink-0 flex-col border-r border-white/[0.06] bg-[#08090e]">
      <div className="flex h-14 items-center gap-2.5 px-5">
        <div className="relative grid size-7 place-items-center rounded-md bg-white text-[#08090e]">
          <span className="font-mono text-[13px] font-bold">R</span>
          <span className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-alert shadow-[0_0_8px_#ff3b5c]" />
        </div>
        <span className="font-mono text-[14px] font-semibold tracking-tight">Rudolph</span>
      </div>

      <nav className="mt-2 flex flex-col gap-0.5 px-3 text-[13.5px]">
        {NAV.map((n) => (
          <button
            key={n.view}
            onClick={() => setView(n.view)}
            className={cn(
              "relative flex h-9 items-center gap-2.5 rounded-lg px-2.5 transition",
              view === n.view ? "bg-white/[0.07] text-white" : "text-white/55 hover:bg-white/[0.04] hover:text-white",
            )}
          >
            {view === n.view && <span className="absolute -left-3 h-5 w-[3px] rounded-r bg-primary" />}
            <n.icon className="size-4" />
            {n.label}
            {n.view === "incidents" && hot && <span className="ml-auto size-1.5 rounded-full bg-alert shadow-[0_0_6px_#ff3b5c]" />}
          </button>
        ))}
      </nav>

      <div className="mt-6 px-5 font-mono text-[10px] uppercase tracking-[0.16em] text-white/35">Sites</div>
      <div className="mt-2 flex flex-col gap-0.5 px-3">
        {SITES.map((s) => {
          const isHot = s.id === "prague-1" && hot;
          return (
            <button
              key={s.id}
              onClick={() => setSite(s.id)}
              className={cn(
                "flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13px] transition",
                site === s.id ? "bg-white/[0.07] text-white" : "text-white/55 hover:bg-white/[0.04] hover:text-white",
              )}
            >
              <span className={cn("size-1.5 rounded-full", isHot ? "bg-orange-400 shadow-[0_0_6px_#fb923c]" : "bg-ok/80")} />
              {s.name}
              <span className={cn("ml-auto font-mono text-[10.5px]", isHot ? "text-orange-400" : "text-white/30")}>{isHot ? alertCount : s.meta}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-auto flex items-center gap-2.5 border-t border-white/[0.06] px-4 py-3">
        <Avatar className="size-8">
          <AvatarFallback className="bg-white/10 text-[11px]">YT</AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <div className="text-[13px] font-medium leading-tight">Yurii T.</div>
          <div className="font-mono text-[10px] uppercase tracking-wider text-white/40">On call</div>
        </div>
      </div>
    </aside>
  );
}
