"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { useScenario } from "@/lib/store";

const ACTIVE_MS = 2000; // storm / found: alerts and MTTR move
const IDLE_MS = 10_000; // calm / rolledBack: only to catch changes made elsewhere (console, other tab)

/**
 * Keeps the store in sync with the server incident: hydrate on load, poll GET /api/incident,
 * handle /?reset, and surface API + Better Stack errors as toasts. Renders nothing.
 */
export function ServerSync() {
  const phase = useScenario((s) => s.server.incident?.state.phase ?? "calm");
  const error = useScenario((s) => s.server.error);
  const errorSeq = useScenario((s) => s.server.errorSeq);
  const bsErrors = useScenario((s) => s.server.incident?.state.betterstack.errors);
  const seenBs = useRef(new Set<string>());

  // Load (or /?reset → POST /api/incident/reset, then drop the query).
  useEffect(() => {
    const s = useScenario.getState();
    const url = new URL(window.location.href);
    if (url.searchParams.has("reset")) {
      url.searchParams.delete("reset");
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
      void s.resetDemo().then((ok) => {
        if (ok) toast.success("Demo reset on the server");
        return s.hydrate();
      });
    } else void s.hydrate();
  }, []);

  useEffect(() => {
    const active = phase === "storm" || phase === "found";
    const id = setInterval(() => {
      if (document.visibilityState === "visible") void useScenario.getState().poll();
    }, active ? ACTIVE_MS : IDLE_MS);
    const onFocus = () => void useScenario.getState().poll();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", onFocus);
    };
  }, [phase]);

  useEffect(() => {
    if (error) toast.error(error, { id: "server-error" });
  }, [error, errorSeq]);

  // Better Stack integration errors of the current run (state.betterstack.errors), each shown once.
  useEffect(() => {
    for (const e of bsErrors ?? []) {
      if (seenBs.current.has(e)) continue;
      seenBs.current.add(e);
      toast.warning(`Better Stack: ${e}`);
    }
  }, [bsErrors]);

  return null;
}
