"use client";

import { useState } from "react";
import { Chat } from "@/components/chat/chat";
import { useChatInbox } from "@/components/chat/inbox";
import { ModelBadge } from "@/components/chat/model-badge";
import { useScenario } from "@/lib/store";
import { cn } from "@/lib/utils";
import { IncidentSummary } from "./incident-card";
import { Panel } from "./panel";

const ALERTS = [
  { tone: "bg-alert", title: "payments-api timeout", meta: "web-01 → db-7-01:5432", count: 180, at: "03:00" },
  { tone: "bg-alert", title: "checkout-web upstream down", meta: "web-02 · rack R2", count: 140, at: "03:00" },
  { tone: "bg-orange-400", title: "payments-db CPU 94%", meta: "db-7-01 · rack R7", count: 150, at: "03:01" },
  { tone: "bg-white/30", title: "/var/log 97% full", meta: "srv-5-02 · rack R5", count: 30, at: "03:02" },
];

/** The one right-hand panel: incident summary on top, Rudolph chat (or alerts) below. */
export function SidePanel() {
  const [tab, setTab] = useState<"rudolph" | "alerts">("rudolph");
  // A question from ⌘K needs the chat mounted to be answered.
  const asked = useChatInbox((s) => s.pending);
  if (asked && tab !== "rudolph") setTab("rudolph");
  const phase = useScenario((s) => s.phase);
  const open = phase === "storm" || phase === "found";

  return (
    <Panel className="flex h-full flex-col overflow-hidden">
      <IncidentSummary />
      <div className="flex items-center gap-5 border-t border-white/[0.06] px-5 pt-3 text-[13px] font-medium">
        <TabBtn active={tab === "rudolph"} onClick={() => setTab("rudolph")}>
          Rudolph
        </TabBtn>
        <TabBtn active={tab === "alerts"} onClick={() => setTab("alerts")}>
          Alerts {open && <span className="ml-1 rounded-full bg-alert/15 px-1.5 text-[11px] text-alert">4</span>}
        </TabBtn>
        <ModelBadge className="ml-auto mb-2" />
      </div>
      {tab === "rudolph" ? (
        <div data-demo="chat" className="flex min-h-0 flex-1 flex-col">
          <Chat />
        </div>
      ) : (
        <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-2">
          {(open ? ALERTS : []).map((a) => (
            <li key={a.title} className="flex items-center gap-3 rounded-xl px-3 py-2.5 transition hover:bg-white/[0.03]">
              <span className={cn("size-2 shrink-0 rounded-full", a.tone)} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] text-white/90">{a.title}</div>
                <div className="truncate text-[12px] text-white/40">{a.meta}</div>
              </div>
              <div className="text-right">
                <div className="text-[13px] tabular-nums text-white/80">{a.count}</div>
                <div className="text-[11px] text-white/35">{a.at}</div>
              </div>
            </li>
          ))}
          {!open && <li className="px-3 py-6 text-center text-[13px] text-white/40">No open alerts</li>}
        </ul>
      )}
    </Panel>
  );
}

function TabBtn({ active, children, onClick }: { active: boolean; children: React.ReactNode; onClick: () => void }) {
  return (
    <button onClick={onClick} className={cn("relative pb-2.5 transition", active ? "text-white" : "text-white/40 hover:text-white/70")}>
      {children}
      {active && <span className="absolute inset-x-0 -bottom-px h-[2px] rounded-full bg-white" />}
    </button>
  );
}
