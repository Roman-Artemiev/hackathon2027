"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef } from "react";

/* The live part of the pitch: the real app ("/") full-window inside the deck.

   One iframe of the app, owned by the shell, not by a slide: it mounts a couple of slides before
   the first live one, so the 3D scene is warm when the cut comes, and stays mounted after, so the
   app keeps its state going back and forth. Off a live slide it stays laid out at the window's
   size (the 3D canvas keeps its real size) but is invisible and takes no clicks. */

/* The keys the app hands back to the deck: a clicker's page keys always, the arrows unless the
   app is typing in a field or used them itself. Space, Escape and letters stay with the app
   (Escape skips its demo). */
const NEXT = new Set(["PageDown", "ArrowRight"]);
const PREV = new Set(["PageUp", "ArrowLeft"]);

export function LiveApp({ shown, onStep }: { shown: boolean; onStep: (dir: "next" | "prev") => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const step = useRef(onStep);
  const visible = useRef(shown);
  useEffect(() => {
    step.current = onStep;
    visible.current = shown;
  }, [onStep, shown]);

  /* Off a live slide the hidden app must never hold the keyboard: its keys start real things (R is
     the rollback, which opens a real storm first; Space and 1/2/3 drive its steps), and it grabs
     focus on its own when it loads (the chat box). So: the iframe is inert while hidden, and if
     focus slips in anyway the deck takes it straight back. */
  useEffect(() => {
    if (shown) return;
    const reclaim = () =>
      window.setTimeout(() => {
        if (document.activeElement !== frame.current) return;
        frame.current?.blur();
        window.focus();
      }, 0);
    reclaim();
    window.addEventListener("blur", reclaim);
    const poll = window.setInterval(reclaim, 500);
    return () => {
      window.removeEventListener("blur", reclaim);
      window.clearInterval(poll);
    };
  }, [shown]);

  /* Same origin, so the deck can listen inside the app. Each load is a new window to listen to. */
  const onLoad = () => {
    const win = frame.current?.contentWindow;
    if (!win) return;
    const dirOf = (e: KeyboardEvent) => (e.metaKey || e.ctrlKey || e.altKey ? null : NEXT.has(e.key) ? "next" : PREV.has(e.key) ? "prev" : null);
    /* Hidden: no key reaches the app at all. A window capture listener runs before any of the app's
       own handlers; the page and arrow keys still move the deck. */
    win.addEventListener(
      "keydown",
      (e) => {
        if (visible.current) return;
        e.stopImmediatePropagation();
        e.preventDefault();
        const dir = dirOf(e);
        if (dir) step.current(dir);
      },
      { capture: true },
    );
    /* Shown: the app keeps its keys, and hands the deck its page keys, and the arrows unless someone
       is typing in a field (a field with text in it) or the app used them itself. */
    win.addEventListener("keydown", (e) => {
      const dir = dirOf(e);
      if (!dir) return;
      if (e.key.startsWith("Arrow")) {
        // The app's own element: duck-typed, it has its own HTMLElement.
        const t = e.target as HTMLElement | null;
        const field = typeof t?.closest === "function" ? t.closest("input, textarea, select, [contenteditable='true']") : null;
        // Only a field with text in it is being typed in. The guided demo leaves its chat box focused
        // and empty, and the arrows must still move the deck from there (slide 8 to 9 got stuck).
        const typing = !!field && ("value" in field ? String((field as HTMLInputElement).value) : (field.textContent ?? "")).length > 0;
        if (e.defaultPrevented || typing) return;
      }
      e.preventDefault();
      step.current(dir);
    });
  };

  return (
    <iframe
      ref={frame}
      src="/"
      data-live-app
      title="Rudolph, the app"
      onLoad={onLoad}
      aria-hidden={!shown}
      inert={!shown}
      tabIndex={shown ? 0 : -1}
      className="fixed inset-0 z-[1] size-full border-0 bg-[#0a0a0b]"
      style={{ visibility: shown ? "visible" : "hidden", pointerEvents: shown ? "auto" : "none" }}
    />
  );
}

/* Always on a live slide, small, bottom left: a way back to the deck if the keys ever stick in
   the app. */
export function LivePill({ index, total, onPrev, onNext, onExit }: { index: number; total: number; onPrev: () => void; onNext: () => void; onExit: () => void }) {
  const control = "grid size-8 place-items-center rounded-full text-white/60 outline-none transition-colors hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-white/50";
  return (
    <nav
      aria-label="Deck"
      className="fixed bottom-4 left-4 z-30 flex h-10 animate-[deck-fade_300ms_ease-out_both] items-center gap-0.5 rounded-full border border-white/10 bg-[#0a0a0b]/85 px-1 text-[13px] text-white/60 opacity-70 shadow-[0_12px_30px_-12px_rgb(0_0_0/0.8)] backdrop-blur-md transition-opacity hover:opacity-100 focus-within:opacity-100"
    >
      <button type="button" aria-label="Previous slide" onClick={onPrev} className={control}>
        <ChevronLeft size={16} strokeWidth={1.75} />
      </button>
      <span className="min-w-12 text-center tabular-nums">
        <span className="text-white">{index + 1}</span> / {total}
      </span>
      <button type="button" aria-label="Next slide" onClick={onNext} className={control}>
        <ChevronRight size={16} strokeWidth={1.75} />
      </button>
      <span aria-hidden className="mx-1 h-4 w-px bg-white/15" />
      <button type="button" onClick={onExit} className="flex h-8 items-center gap-2 rounded-full px-3 outline-none transition-colors hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-white/50">
        <span aria-hidden className="size-1.5 rounded-full bg-[#f2555a]" />
        Exit live
      </button>
    </nav>
  );
}
