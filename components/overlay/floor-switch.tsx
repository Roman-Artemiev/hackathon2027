"use client";

import { Layers } from "lucide-react";
import { layoutFor } from "@/lib/site-layouts";
import { useScenario, type Floor } from "@/lib/store";
import { cn } from "@/lib/utils";
import { Panel } from "./panel";

/** All / F1 / F2 switch for two-floor sites. */
export function FloorSwitch() {
  const { site, floor, setFloor } = useScenario();
  const layout = layoutFor(site);
  if (layout.floors.length < 2) return null;
  const opts: { f: Floor; label: string; title: string }[] = [
    { f: "all", label: "All", title: "Both floors" },
    ...layout.floors.map((name, i) => ({ f: i as Floor, label: `F${i + 1}`, title: name })),
  ];
  return (
    <Panel className="flex items-center gap-1 p-1">
      <Layers className="mx-1.5 size-3.5 text-white/40" />
      {opts.map((o) => (
        <button
          key={o.label}
          title={o.title}
          onClick={() => setFloor(o.f)}
          className={cn(
            "h-7 rounded-md px-2.5 text-[12.5px] transition",
            floor === o.f ? "bg-white text-black" : "text-white/55 hover:bg-white/[0.06] hover:text-white",
          )}
        >
          {o.label}
          {o.f !== "all" && <span className={cn("ml-1.5 text-[11px]", floor === o.f ? "text-black/55" : "text-white/35")}>{o.title}</span>}
        </button>
      ))}
    </Panel>
  );
}
