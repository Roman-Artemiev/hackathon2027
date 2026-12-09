"use client";

import { AlertTriangle, Box, GitCommitHorizontal, Server, Sparkles, Waves } from "lucide-react";
import { useState } from "react";
import { Chat } from "@/components/chat/chat";
import { useScenario } from "@/lib/store";
import { cn } from "@/lib/utils";
import { Panel } from "./panel";

const ALERTS = [
  { icon: AlertTriangle, tone: "red", title: "payments-api timeout", meta: "web-01 → db-7-01:5432 · 180", at: "03:00" },
  { icon: AlertTriangle, tone: "red", title: "checkout-web upstream down", meta: "web-02 · rack R2 · 140", at: "03:00" },
  { icon: Server, tone: "amber", title: "payments-db CPU 94%", meta: "db-7-01 · rack R7 · 150", at: "03:01" },
  { icon: Box, tone: "slate", title: "/var/log 97% full", meta: "srv-5-02 · rack R5 · 30", at: "03:02" },
  { icon: GitCommitHorizontal, tone: "grinch", title: "ACL change on SW-14", meta: "IP Fabric · j.novak · no ticket", at: "02:58" },
  { icon: Waves, tone: "slate", title: "VLAN 230 added on SW-03", meta: "IP Fabric · NET-882", at: "02:40" },
];

const TONE: Record<string, string> = {
  red: "border-alert/30 bg-alert/10 text-alert",
  amber: "border-orange-400/30 bg-orange-400/10 text-orange-400",
  slate: "border-white/10 bg-white/[0.04] text-sky-300",
  grinch: "border-grinch/40 bg-grinch/10 text-grinch",
};

export function Dock() {
  const [tab, setTab] = useState<"rudolph" | "alerts">("rudolph");
  const phase = useScenario((s) => s.phase);
  const model = useScenario((s) => (typeof s.server.health?.model === "string" ? s.server.health.model : "grok"));
  const open = phase === "calm" || phase === "rolledBack" ? 0 : 4;

  return (
    <Panel className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex items-center gap-1 border-b border-white/[0.07] px-2 py-2">
        <TabBtn active={tab === "rudolph"} onClick={() => setTab("rudolph")}>
          <Sparkles className="size-3.5 text-grinch" /> Rudolph
        </TabBtn>
        <TabBtn active={tab === "alerts"} onClick={() => setTab("alerts")}>
          Alerts
          {open > 0 && <span className="font-mono text-[10px] text-orange-400">{open} open</span>}
        </TabBtn>
        <span className="ml-auto pr-2 font-mono text-[10px] uppercase tracking-[0.14em] text-white/35">{model}</span>
      </div>
      {tab === "rudolph" ? (
        <Chat />
      ) : (
        <ul className="flex-1 overflow-y-auto">
          {ALERTS.map((a) => (
            <li key={a.title} className="flex items-center gap-3 border-b border-white/[0.05] px-4 py-2.5 transition hover:bg-white/[0.03]">
              <span className={cn("grid size-8 shrink-0 place-items-center rounded-md border", TONE[a.tone])}>
                <a.icon className="size-3.5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13.5px] text-white/90">{a.title}</div>
                <div className="truncate font-mono text-[10px] uppercase tracking-wider text-white/40">{a.meta}</div>
              </div>
              <span className="font-mono text-[10.5px] text-white/40">{a.at}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function TabBtn({ active, children, onClick }: { active: boolean; children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[13.5px] transition",
        active ? "bg-white/[0.08] text-white" : "text-white/50 hover:text-white/80",
      )}
    >
      {children}
    </button>
  );
}
