"use client";

import { useEffect, useRef, useState } from "react";
import type { Move, Run } from "./run";

/* The deck and the presenter window talk over one BroadcastChannel (same browser, same origin).
   The deck owns the pitch: it says where it is and what the clock reads every time that changes.
   The presenter window only asks: it sends moves, the deck makes them and says where it is now,
   so both windows always show the same place, whichever one was pressed. */

const CHANNEL = "rudolph-deck";

/* The presenter view's own address. */
export const PRESENTER_PATH = "/presentation/presenter";

type Message =
  | { kind: "run"; run: Run }
  /* The presenter window, opening or coming back to the front: "where are you?" */
  | { kind: "hello" }
  | { kind: "move"; move: Move }
  /* The deck is closing: the presenter window waits for the next one. */
  | { kind: "bye" };

const open = () => (typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(CHANNEL));

/* The deck's side: says where it is on every change and to every hello, and makes the moves it
   is sent. */
export function useDeckChannel(run: Run, onMove: (move: Move) => void) {
  const channel = useRef<BroadcastChannel | null>(null);
  const latest = useRef(run);
  const handler = useRef(onMove);

  useEffect(() => {
    handler.current = onMove;
  }, [onMove]);

  useEffect(() => {
    const ch = open();
    channel.current = ch;
    if (!ch) return;
    ch.onmessage = (e: MessageEvent<Message>) => {
      if (e.data.kind === "hello") ch.postMessage({ kind: "run", run: latest.current } satisfies Message);
      else if (e.data.kind === "move") handler.current(e.data.move);
    };
    const bye = () => ch.postMessage({ kind: "bye" } satisfies Message);
    window.addEventListener("pagehide", bye);
    return () => {
      window.removeEventListener("pagehide", bye);
      bye();
      ch.close();
      channel.current = null;
    };
  }, []);

  useEffect(() => {
    latest.current = run;
    channel.current?.postMessage({ kind: "run", run } satisfies Message);
  }, [run]);
}

/* The presenter window's side: the deck's latest place (null until a deck answers), and a way to
   send it moves. */
export function usePresenterChannel() {
  const [run, setRun] = useState<Run | null>(null);
  const channel = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    const ch = open();
    channel.current = ch;
    if (!ch) return;
    const hello = () => ch.postMessage({ kind: "hello" } satisfies Message);
    ch.onmessage = (e: MessageEvent<Message>) => {
      if (e.data.kind === "run") setRun(e.data.run);
      else if (e.data.kind === "bye") {
        /* That deck closed; another one may still be open and will answer. */
        setRun(null);
        hello();
      }
    };
    hello();
    /* Ask again on coming back to the front, in case a deck opened while it was away. */
    window.addEventListener("focus", hello);
    return () => {
      window.removeEventListener("focus", hello);
      ch.close();
      channel.current = null;
    };
  }, []);

  const send = (move: Move) => channel.current?.postMessage({ kind: "move", move } satisfies Message);
  return { run, send };
}
