"use client";

import { useEffect, useState } from "react";
import { useScenario } from "@/lib/store";
import { cn } from "@/lib/utils";
import { CAMERA_MS, camera } from "./demo-camera";

// Guided demo. The map and the chat tell the story; a small step label (bottom-left) tells the room
// where we are, and a soft highlight walks through Rudolph's answer so the presenter can talk over it.
// 1) a rack goes down, 2) the cursor asks "What's going on here?", 3) the real chat answers,
// 4) What happened → Where to go → Root cause (Grinch on the map) → Fix, 5) cursor clicks Roll back.
// Every step goes through the server incident; the chat runs in replay mode and the demo waits for it.
// The camera (demo-camera.tsx) glides and zooms to each beat so the room can read it and see where.

const PROMPT = "What's going on here?";
const EST_MS = 38_000; // progress line only

type Rect = { x: number; y: number; w: number; h: number };
type Cursor = { x: number; y: number; on: boolean };
type Step = { n: number; label: string; tone: "alert" | "primary" | "grinch" | "ok" };

function find(target: string): Element | null {
  if (target === "input") return document.querySelector('[data-demo="chat"] textarea, [data-demo="chat"] input');
  return document.querySelector(`[data-demo="${target}"]`);
}

function rectOf(target: string, pad = 6): Rect | null {
  const el = find(target);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return r.width || r.height ? { x: r.left - pad, y: r.top - pad, w: r.width + pad * 2, h: r.height + pad * 2 } : null;
}

function setNativeValue(el: HTMLTextAreaElement | HTMLInputElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

export function DemoPlayer() {
  const running = useScenario((s) => s.demo.running);
  const stopDemo = useScenario((s) => s.stopDemo);
  const [cursor, setCursor] = useState<Cursor>({ x: 0, y: 0, on: false });
  const [click, setClick] = useState(0);
  const [glow, setGlow] = useState<{ target: string; rect: Rect } | null>(null);
  const [step, setStep] = useState<Step | null>(null);
  const [t0, setT0] = useState(0);
  const [now, setNow] = useState(0);

  useEffect(() => {
    if (!running) return;
    let dead = false;
    const S = () => useScenario.getState();
    const wait = (ms: number) => new Promise<void>((res, rej) => setTimeout(() => (dead ? rej(new Error("stop")) : res()), ms));
    const until = async (ok: () => boolean, max: number) => {
      const start = performance.now();
      while (!ok() && performance.now() - start < max) await wait(150);
    };
    const idle = () => until(() => !S().server.pending, 6000);
    const say = (n: number, label: string, tone: Step["tone"]) => !dead && setStep({ n, label, tone });
    const tap = () => !dead && setClick((c) => c + 1);
    const moveTo = (target: string) => {
      const r = rectOf(target, 0);
      if (r && !dead) setCursor({ x: r.x + Math.min(r.w / 2, 140), y: r.y + r.h / 2, on: true });
    };
    /** Scroll a chat block into view, zoom the camera onto it, then hold a soft highlight on it. */
    const show = async (target: string, ms: number) => {
      find(target)?.scrollIntoView({ block: "center", behavior: "smooth" });
      await wait(450);
      if (!dead) camera.focus(target, 1.55);
      await wait(250);
      const r = rectOf(target);
      setGlow(r ? { target, rect: r } : null);
      await wait(ms);
    };

    (async () => {
      setT0(performance.now());
      camera.reset();
      setCursor({ x: window.innerWidth * 0.45, y: window.innerHeight * 0.55, on: false });
      await wait(1200);
      await idle();

      // 1) Something breaks.
      say(1, "Payments go down", "alert");
      camera.focus("map", 1.15);
      await S().storm();
      await wait(3000);

      // 2) Ask Rudolph.
      say(2, "Ask Rudolph", "primary");
      camera.focus("input", 1.5);
      await wait(CAMERA_MS);
      moveTo("input");
      await wait(900);
      tap();
      const input = find("input") as HTMLTextAreaElement | null;
      if (input) {
        input.focus();
        for (let k = 1; k <= PROMPT.length; k++) {
          setNativeValue(input, PROMPT.slice(0, k));
          await wait(45);
        }
        await wait(300);
        setNativeValue(input, "");
        input.blur(); // let go of the keyboard: the presenter's keys belong to the deck again
      }
      S().demoAsk(PROMPT);
      setCursor((c) => ({ ...c, on: false }));
      camera.focus("chat", 1.3);
      say(2, "Rudolph checks Better Stack + IP Fabric", "primary");
      await until(() => S().demo.answered, 12_000);
      // The answer types itself out; start the walkthrough once the chat stops growing.
      let lastH = -1;
      let stableSince = performance.now();
      await until(() => {
        const h = (find("chat") as HTMLElement | null)?.querySelector(".overflow-y-auto")?.scrollHeight ?? 0;
        if (h !== lastH) {
          lastH = h;
          stableSince = performance.now();
        }
        return performance.now() - stableSince > 700;
      }, 8000);

      // 3) Walk through the answer, one part at a time.
      say(3, "What happened", "alert");
      await show("ans-what", 4200);
      say(4, "Where to go", "primary");
      await show("ans-where", 4500);
      say(5, "Root cause: SW-14", "grinch");
      await idle();
      void S().advanceTo("found"); // the Grinch appears on the map while the card is highlighted
      await show("ans-root", 2100);
      // Then fly to the Grinch on the map: where it is.
      if (find("grinch")) {
        setGlow(null);
        camera.focus("grinch", 1.5);
        await wait(2400);
      } else await wait(2400);
      say(6, "The fix", "ok");
      await show("ans-fix", 3500);
      setGlow(null);

      // 4) Fix it.
      camera.focus("rollback", 1.6);
      await wait(CAMERA_MS);
      moveTo("rollback");
      await wait(850);
      tap();
      await idle();
      await S().rollback();
      camera.reset(); // pull back out: the whole hall turns green
      say(7, "Fixed · payments back", "ok");
      await wait(2200);
      stopDemo();
    })().catch(() => {});

    const tick = window.setInterval(() => setNow(performance.now()), 200);
    // Keep the highlight glued to its block while the chat reflows.
    // Fast enough to ride along with the camera while it moves.
    const follow = window.setInterval(() => setGlow((g) => (g ? { ...g, rect: rectOf(g.target) ?? g.rect } : g)), 40);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && stopDemo();
    window.addEventListener("keydown", onKey);
    return () => {
      dead = true;
      clearInterval(tick);
      clearInterval(follow);
      window.removeEventListener("keydown", onKey);
      setCursor((c) => ({ ...c, on: false }));
      setGlow(null);
      setStep(null);
      camera.reset();
    };
  }, [running, stopDemo]);

  if (!running) return null;
  const progress = t0 ? Math.min(1, (now - t0) / EST_MS) : 0;
  const tone = { alert: "bg-alert text-white", primary: "bg-primary text-primary-foreground", grinch: "bg-grinch text-black", ok: "bg-ok text-black" };

  return (
    <div className="pointer-events-none fixed inset-0 z-[60]">
      <div className="absolute inset-x-0 top-0 h-[2px] bg-white/5">
        <div className="h-full bg-primary transition-[width] duration-200 ease-linear" style={{ width: `${progress * 100}%` }} />
      </div>

      {/* soft highlight on the part of the answer we are talking about */}
      {glow && (
        <div
          className="absolute rounded-2xl ring-2 ring-primary transition-all duration-100 ease-out"
          style={{ left: glow.rect.x, top: glow.rect.y, width: glow.rect.w, height: glow.rect.h, boxShadow: "0 0 0 4px rgba(62,207,126,0.15), 0 0 40px 4px rgba(62,207,126,0.35)" }}
        />
      )}

      {/* step label: where we are in the story */}
      {step && (
        <div className="absolute bottom-24 left-[256px]">
          <div key={`${step.n}-${step.label}`} className="flex animate-[demo-rise_400ms_ease-out_both] items-center gap-3 rounded-full border border-white/10 bg-[#0e0e10]/95 py-1.5 pl-1.5 pr-4 shadow-[0_12px_30px_-10px_rgba(0,0,0,0.8)]">
            <span className={cn("grid size-7 place-items-center rounded-full text-[13px] font-semibold", tone[step.tone])}>{step.n}</span>
            <span className="text-[15px] font-medium text-white">{step.label}</span>
          </div>
        </div>
      )}

      <div className={cn("absolute transition-all duration-[850ms] ease-[cubic-bezier(.65,0,.35,1)]", cursor.on ? "opacity-100" : "opacity-0")} style={{ left: cursor.x, top: cursor.y }}>
        <span key={click} className={cn("absolute -left-6 -top-6 size-12 rounded-full bg-primary/35", click ? "animate-[demo-ping_650ms_ease-out_forwards]" : "opacity-0")} />
        <svg width="28" height="28" viewBox="0 0 24 24" className="drop-shadow-[0_4px_10px_rgba(0,0,0,0.6)]">
          <path d="M4 2.5 20 11l-7 1.8L9.6 20z" fill="white" stroke="#0a0a0b" strokeWidth="1.3" strokeLinejoin="round" />
        </svg>
      </div>

      <button onClick={stopDemo} className="pointer-events-auto absolute bottom-5 right-5 rounded-full border border-white/10 bg-black/70 px-3 py-1.5 text-[12px] text-white/60 transition hover:text-white">
        Skip · Esc
      </button>
    </div>
  );
}
