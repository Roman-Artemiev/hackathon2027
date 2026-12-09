"use client";

import {
  Activity,
  ArrowUpRight,
  Building2,
  ChevronDown,
  ChevronsUpDown,
  GitCompareArrows,
  LayoutGrid,
  LifeBuoy,
  Network,
  PanelLeft,
  Search,
  Settings,
  Snowflake,
  Siren,
} from "lucide-react";
import { useState } from "react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";
import { useScenario } from "@/lib/store";

const NAV = [
  { icon: LayoutGrid, label: "Overview", active: true },
  { icon: Siren, label: "Incidents", badge: "INC-1207" },
  { icon: GitCompareArrows, label: "Changes", count: 3 },
  { icon: Network, label: "Topology" },
  { icon: Activity, label: "Snapshots" },
];

export function Sidebar() {
  const phase = useScenario((s) => s.phase);
  const hot = phase !== "calm" && phase !== "rolledBack";
  const [open, setOpen] = useState(true);

  const sites = [
    { name: "Prague-1", meta: hot ? "500" : "OK", hot },
    { name: "Prague-2", meta: "OK" },
    { name: "HQ Praha 5", meta: "OK" },
    { name: "Stores", meta: "347" },
    { name: "Logistics", meta: "6" },
  ];

  return (
    <aside className="flex h-full w-[248px] shrink-0 flex-col border-r border-white/[0.06] bg-[#08090e]">
      {/* brand */}
      <div className="flex h-14 items-center gap-2.5 px-4">
        <div className="relative grid size-7 place-items-center rounded-md bg-white text-[#08090e]">
          <span className="font-mono text-[13px] font-bold">R</span>
          <span className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-alert shadow-[0_0_8px_#ff3b5c]" />
        </div>
        <span className="font-mono text-[14px] font-semibold tracking-tight">Rudolph</span>
        <button className="ml-auto rounded-md p-1 text-white/40 transition hover:bg-white/5 hover:text-white/80" aria-label="Collapse sidebar">
          <PanelLeft className="size-4" />
        </button>
      </div>

      {/* search */}
      <div className="px-3">
        <button className="flex h-9 w-full items-center gap-2 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 text-[13px] text-white/45 transition hover:border-white/15 hover:text-white/70">
          <Search className="size-3.5" />
          Search…
          <KbdGroup className="ml-auto">
            <Kbd>⌘</Kbd>
            <Kbd>K</Kbd>
          </KbdGroup>
        </button>
      </div>

      {/* site switcher */}
      <button className="mx-3 mt-3 flex items-center gap-2.5 rounded-lg px-1.5 py-2 text-left transition hover:bg-white/[0.04]">
        <div className="grid size-8 place-items-center rounded-md border border-white/10 bg-white/[0.04] font-mono text-[11px] text-white/70">P1</div>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-medium leading-tight">PRG-1</div>
          <div className="truncate font-mono text-[10px] uppercase tracking-wider text-white/40">AlbaMart CZ · DC</div>
        </div>
        <ChevronsUpDown className="size-3.5 text-white/35" />
      </button>

      <div className="mx-3 my-3 h-px bg-white/[0.06]" />

      {/* nav */}
      <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-3 text-[13.5px]">
        {NAV.slice(0, 1).map((n) => (
          <NavItem key={n.label} {...n} />
        ))}

        <Collapsible open={open} onOpenChange={setOpen}>
          <CollapsibleTrigger className="flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-white/60 transition hover:bg-white/[0.04] hover:text-white">
            <Building2 className="size-4" />
            Sites
            <ChevronDown className={cn("ml-auto size-3.5 transition", !open && "-rotate-90")} />
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="relative ml-[18px] border-l border-dashed border-white/10 py-1 pl-3">
              {sites.map((s) => (
                <button
                  key={s.name}
                  className={cn(
                    "flex h-8 w-full items-center gap-2 rounded-md px-2 text-[13px] transition hover:bg-white/[0.04]",
                    s.name === "Prague-1" ? "bg-white/[0.06] text-white" : "text-white/60",
                  )}
                >
                  <span className={cn("size-1.5 rounded-full", s.hot ? "bg-orange-400 shadow-[0_0_6px_#fb923c]" : "bg-sky-400/80")} />
                  {s.name}
                  <span className={cn("ml-auto font-mono text-[10.5px]", s.hot ? "text-orange-400" : "text-white/35")}>{s.meta}</span>
                </button>
              ))}
            </div>
          </CollapsibleContent>
        </Collapsible>

        {NAV.slice(1).map((n) => (
          <NavItem key={n.label} {...n} hot={n.label === "Incidents" && hot} />
        ))}
      </nav>

      {/* christmas freeze card */}
      <div className="mx-3 mb-3 overflow-hidden rounded-xl border border-white/[0.07] bg-gradient-to-br from-[#14231b] via-[#0e1410] to-[#1f0f13] p-3">
        <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-emerald-300/80">
          <Snowflake className="size-3" />
          Christmas freeze
        </div>
        <p className="mt-1.5 text-[12px] leading-snug text-white/65">Change window closed 20–27 Dec. Any change tonight is a suspect.</p>
      </div>

      <div className="border-t border-white/[0.06] px-3 py-2 text-[13.5px]">
        <NavItem icon={Settings} label="Settings" />
        <NavItem icon={LifeBuoy} label="Support" trailing={<ArrowUpRight className="ml-auto size-3.5 text-white/35" />} />
      </div>

      <div className="flex items-center gap-2.5 border-t border-white/[0.06] px-4 py-3">
        <Avatar className="size-8">
          <AvatarFallback className="bg-white/10 text-[11px]">YT</AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <div className="text-[13px] font-medium leading-tight">Yurii T.</div>
          <div className="font-mono text-[10px] uppercase tracking-wider text-white/40">On-call · night shift</div>
        </div>
      </div>
    </aside>
  );
}

function NavItem({
  icon: Icon,
  label,
  active,
  badge,
  count,
  hot,
  trailing,
}: {
  icon: typeof LayoutGrid;
  label: string;
  active?: boolean;
  badge?: string;
  count?: number;
  hot?: boolean;
  trailing?: React.ReactNode;
}) {
  return (
    <button
      className={cn(
        "relative flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 transition",
        active ? "bg-white/[0.07] text-white" : "text-white/60 hover:bg-white/[0.04] hover:text-white",
      )}
    >
      {active && <span className="absolute -left-3 h-5 w-[3px] rounded-r bg-primary" />}
      <Icon className="size-4" />
      {label}
      {badge && hot && <span className="ml-auto rounded border border-alert/30 bg-alert/10 px-1.5 font-mono text-[10px] text-alert">{badge}</span>}
      {count !== undefined && <span className="ml-auto font-mono text-[10.5px] text-white/35">{count}</span>}
      {trailing}
    </button>
  );
}
