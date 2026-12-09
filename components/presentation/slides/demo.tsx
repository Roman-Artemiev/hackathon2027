"use client";

import { sendToApp } from "../remote";
import type { SlideDef } from "../types";
import { CallOverlay, DemoOverlay } from "./demo-overlay";

/* The live part, in the real app, run from the presenter's clicker: Next onto live-call places the
   call (a real phone call, always the "found" script: payments down, likely the ACL change on
   SW-14); Next again starts the 30-second demo; Next again moves on. Back during the demo stops it
   and puts the incident back to calm; Back during the call hangs up. Only Next and Back do this
   (remote.ts, SlideDef.onForward/onBack); jumping to these slides runs nothing. The app's own
   buttons still work too. Both slides are `live`: the shell shows the app full-window and draws
   these small overlays on top of it (demo-overlay.tsx). */
export const demoSlides: SlideDef[] = [
  {
    id: "live-call",
    chapter: "live",
    title: "Live: the call",
    tone: "dark",
    live: true,
    state: "storm",
    cue: "Next placed the call · Back hangs up",
    onForward: () => sendToApp({ name: "call", phase: "found" }),
    onBack: () => sendToApp({ name: "hangup" }),
    seconds: 10,
    notes: "At 3 a.m. nobody reads a dashboard, so Rudolph phones the on-call engineer. Listen.",
    render: () => <CallOverlay />,
  },
  {
    id: "live-demo",
    chapter: "live",
    title: "Live: 30-second demo",
    tone: "dark",
    live: true,
    state: "hunt",
    cue: "Next started the demo · Back stops it",
    onForward: () => sendToApp({ name: "demo-start" }),
    onBack: () => sendToApp({ name: "demo-stop" }),
    seconds: 30,
    notes:
      "Prague-1, Christmas Eve. 500 alerts in four minutes. Rudolph pulls the incident from Better Stack, diffs the IP Fabric snapshots, checks the path and scores every change. Code picks the cause, Grok explains it. SW-14: one ACL line, no ticket. The rollback is checked first. One click, and 500 alerts go to zero.",
    render: () => <DemoOverlay />,
  },
];
