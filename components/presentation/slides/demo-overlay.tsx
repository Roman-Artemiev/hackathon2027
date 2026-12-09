"use client";

import { useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";
import { In, Led } from "../parts";
import type { LedState } from "../types";

/* The live part's overlays. On a live slide the shell shows the real app ("/") full-window, at
   the window's own pixels, and draws the slide over it. The presenters press the app's own
   buttons, so all that is drawn here is one tiny pill that takes no clicks: "Live · Press Call".

   Where: in the map's top-left HUD stack, under the site name and its status pill, which end at
   143px (components/overlay/hud.tsx: 232px sidebar, then left-6 top-5 under the 56px top bar). That
   spot is open 3D scene at every window size, clear of the top bar, the Call and Demo buttons,
   the chat and the step player.

   The app is same-origin, so the pill reads it (never presses it): the call pill says what the
   app's Call button says; the demo pill steps aside for good once the tour runs. */

/* The app's frame (the shell marks it with data-live-app). */
function appDoc(): Document | null {
  const frame = document.querySelector<HTMLIFrameElement>("iframe[data-live-app]");
  try {
    return frame?.contentDocument ?? null;
  } catch {
    return null;
  }
}

/* Reads the app four times a second, as one string, so nothing renders unless it changed. */
const poll = (cb: () => void) => {
  const id = window.setInterval(cb, 250);
  return () => window.clearInterval(id);
};
function useApp(read: (d: Document) => string) {
  return useSyncExternalStore(
    poll,
    () => {
      const d = appDoc();
      return d ? read(d) : "";
    },
    () => "",
  );
}

/* components/shell/call-button.tsx: "Call on-call", "Dialing…", "On call · 6s", "Call ended". */
const readCall = (d: Document) => d.querySelector('button[title^="Rudolph calls"]')?.textContent?.trim() ?? "";
/* components/shell/topbar.tsx: the Demo button is disabled while the tour runs. */
const readDemo = (d: Document) => {
  const b = [...d.querySelectorAll<HTMLButtonElement>("header button")].find((x) => /Demo/.test(x.textContent ?? ""));
  return b ? (b.disabled ? "running" : "ready") : "";
};

export function CallOverlay() {
  const text = useApp(readCall);
  const [hint, tone] = /Dialing|On call|ended/.test(text) ? [text, /On call/.test(text) ? "text-ok" : "text-white/60"] : ["Press Call", "text-white/60"];
  return <Pill state="storm" hint={hint} hintTone={tone} />;
}

export function DemoOverlay() {
  const running = useApp(readDemo) === "running";
  const [gone, setGone] = useState(false);
  if (running && !gone) setGone(true);
  return <Pill state="hunt" hint="Press Demo" away={gone} />;
}

/* The pill, in the app's own HUD style (components/overlay/panel.tsx). */
function Pill({ state, hint, hintTone = "text-white/60", away = false }: { state: LedState; hint: string; hintTone?: string; away?: boolean }) {
  return (
    <div aria-hidden={away} className="pointer-events-none absolute top-[156px] left-[256px]">
      <In delay={300}>
        <div
          className={cn(
            "inline-flex h-9 items-center gap-2.5 rounded-full border border-white/[0.08] bg-[#111113]/85 pr-4 pl-3.5 text-[14px] font-medium whitespace-nowrap shadow-[0_12px_40px_-12px_rgba(0,0,0,0.7)] backdrop-blur-2xl transition-[opacity,transform] duration-500",
            away && "-translate-y-1 opacity-0",
          )}
        >
          <Led state={state} size={8} pulse />
          <span className="text-white/90">Live</span>
          <span className="text-white/25">·</span>
          <span className={cn("tabular-nums", hintTone)}>{hint}</span>
        </div>
      </In>
    </div>
  );
}
