"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { toast } from "sonner";
import { Phone, PhoneCall } from "@/components/icons";
import { useScenario } from "@/lib/store";
import { cn } from "@/lib/utils";

type State = "idle" | "dialing" | "live" | "done";

/** Rudolph phones the on-call engineer with a spoken summary of the incident (ElevenLabs voice via Telnyx). */
export function CallButton() {
  const phase = useScenario((s) => s.phase);
  const [state, setState] = useState<State>("idle");
  const [secs, setSecs] = useState(0);
  const poll = useRef<number | null>(null);
  const callId = useRef<string | null>(null);

  useEffect(() => () => void (poll.current && clearInterval(poll.current)), []);
  // Pre-build the voice + upload for the current phase, so a click only has to dial.
  const warm = (p: string) => void fetch(`/api/call?warm=1&phase=${p}`).catch(() => {});
  useEffect(() => warm(phase), [phase]);

  /** `as` picks the script; the deck asks for "found" so the call always matches the pitch's story. */
  const call = async (as: string = phase) => {
    if (state === "dialing" || state === "live") return;
    setState("dialing");
    setSecs(0);
    try {
      const r = await fetch("/api/call", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ phase: as }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`);
      if (j.paused) {
        toast.info("Calls are paused", { description: j.script ? `Rudolph would say: “${j.script}”` : "Phone calls are turned off for now." });
        setState("idle");
        return;
      }
      toast.success(`Rudolph is calling ${j.to}`, { description: "Pick up for a short incident summary." });
      callId.current = j.callId;
      setState("live");
      const t0 = Date.now();
      let misses = 0;
      poll.current = window.setInterval(async () => {
        setSecs(Math.round((Date.now() - t0) / 1000));
        const s = await fetch(`/api/call?id=${encodeURIComponent(j.callId)}`)
          .then((x) => x.json())
          .catch(() => null);
        if (!s || s.error) misses++;
        if ((s && s.alive === false) || misses > 2 || Date.now() - t0 > 75_000) {
          clearInterval(poll.current!);
          poll.current = null;
          callId.current = null;
          setState("done");
          setTimeout(() => setState("idle"), 4000);
        }
      }, 2000);
    } catch (e) {
      toast.error("Call failed", { description: e instanceof Error ? e.message : String(e) });
      setState("idle");
    }
  };

  /** Hang up now (the presentation deck's Back during the live call). */
  const hangup = async () => {
    const id = callId.current;
    if (poll.current) clearInterval(poll.current);
    poll.current = null;
    callId.current = null;
    if (id) await fetch(`/api/call?id=${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => {});
    setState("idle");
  };

  // The presentation deck drives the live part from the presenter's clicker: Next places the call,
  // Back hangs up (components/presentation/remote.ts). Same-origin window events, nothing else.
  const remoteCall = useEffectEvent((as?: string) => void call(as));
  const remoteHangup = useEffectEvent(() => void hangup());
  useEffect(() => {
    const onCall = (e: Event) => remoteCall((e as CustomEvent<{ phase?: string }>).detail?.phase);
    const onHangup = () => remoteHangup();
    window.addEventListener("rudolph:call", onCall);
    window.addEventListener("rudolph:hangup", onHangup);
    const w = window as Window & { __rudolphRemote?: Record<string, boolean> };
    w.__rudolphRemote = { ...w.__rudolphRemote, call: true };
    return () => {
      window.removeEventListener("rudolph:call", onCall);
      window.removeEventListener("rudolph:hangup", onHangup);
      if (w.__rudolphRemote) w.__rudolphRemote.call = false;
    };
  }, []);

  const Icon = state === "idle" ? Phone : PhoneCall;
  return (
    <button
      onClick={() => void call()}
      onPointerEnter={() => warm(phase)}
      disabled={state === "dialing" || state === "live"}
      title="Rudolph calls the on-call engineer with the incident summary"
      className={cn(
        "flex h-9 items-center gap-2 rounded-lg border px-3 text-[13.5px] font-medium transition",
        state === "live"
          ? "border-alert/40 bg-alert/10 text-alert"
          : state === "done"
            ? "border-ok/30 bg-ok/10 text-ok"
            : "border-white/10 text-white/85 hover:bg-white/[0.06] disabled:opacity-60",
      )}
    >
      <Icon className={cn("size-4", state === "idle" ? "text-primary" : state !== "done" && "animate-pulse")} />
      {state === "idle" ? "Call on-call" : state === "dialing" ? "Dialing…" : state === "live" ? `On call · ${secs}s` : "Call ended"}
    </button>
  );
}
