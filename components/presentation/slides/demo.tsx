"use client";

import type { SlideDef } from "../types";
import { CallOverlay, DemoOverlay } from "./demo-overlay";

/* The live part, in the real app: the presenters press Call (a real phone call), then
   Demo · 30s (the app's guided tour). Both slides are `live`: the shell shows the app full-window
   and draws these small overlays on top of it (demo-overlay.tsx). Nothing here presses anything
   by itself. */
export const demoSlides: SlideDef[] = [
  {
    id: "live-call",
    chapter: "live",
    title: "Live: the call",
    tone: "dark",
    live: true,
    state: "storm",
    cue: "Press Call in the app",
    seconds: 10,
    notes: "Press Call. At 3 a.m. nobody reads a dashboard, so Rudolph phones the on-call engineer. Listen.",
    render: () => <CallOverlay />,
  },
  {
    id: "live-demo",
    chapter: "live",
    title: "Live: 30-second demo",
    tone: "dark",
    live: true,
    state: "hunt",
    cue: "Press Demo · 30s in the app",
    seconds: 30,
    notes:
      "Press Demo. Prague-1, Christmas Eve. 500 alerts in four minutes. Rudolph pulls the incident from Better Stack, diffs the IP Fabric snapshots, checks the path and scores every change. Code picks the cause, Grok explains it. SW-14: one ACL line, no ticket. The rollback is checked first. One click, and 500 alerts go to zero.",
    render: () => <DemoOverlay />,
  },
];
