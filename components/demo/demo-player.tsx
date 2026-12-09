"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { useScenario } from "@/lib/store";
import { cn } from "@/lib/utils";

// Guided demo (~30 s). One small caption in one place, a light spotlight, a cursor that clicks.
// It is a script of awaited steps, not fixed timers: the Investigate step waits for the real chat
// (tool calls + answer, reported by the chat into the store), so caption and chat always agree.

type Caption = { step: number; title: string; body: string };
type Rect = { x: number; y: number; w: number; h: number };
type View = {
  scene: "intro" | "run" | "finale";
  caption: Caption | null;
  spot: Rect | null;
  cursor: { x: number; y: number; on: boolean };
  click: number;
  counter: boolean;
  diff: boolean;
};

const STEPS = 5;
const PROMPT = "Find the Grinch in INC-1207";
const MID = "calc(232px + (100vw - 232px - 352px) / 2)";
const INITIAL: View = { scene: "intro", caption: null, spot: null, cursor: { x: 0, y: 0, on: false }, click: 0, counter: false, diff: false };

function find(target: string): Element | null {
  if (target === "input") return document.querySelector('[data-demo="chat"] textarea, [data-demo="chat"] input');
  if (target.startsWith("text:")) {
    const needle = target.slice(5);
    return [...document.querySelectorAll("div,span")].find((n) => n.childElementCount === 0 && n.textContent?.includes(needle)) ?? null;
  }
  return document.querySelector(`[data-demo="${target}"]`);
}

function rectOf(target: string, pad: number): Rect | null {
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
  const startDemo = useScenario((s) => s.startDemo);
  const [v, setV] = useState<View>(INITIAL);

  useEffect(() => {
    if (!running) return;
    let dead = false;
    const S = () => useScenario.getState();
    const wait = (ms: number) => new Promise<void>((res, rej) => setTimeout(() => (dead ? rej(new Error("stop")) : res()), ms));
    const until = async (ok: () => boolean, max: number) => {
      const t0 = performance.now();
      while (!ok() && performance.now() - t0 < max) await wait(150);
    };
    const set = (p: Partial<View>) => !dead && setV((x) => ({ ...x, ...p }));
    const say = (step: number, title: string, body: string) => set({ caption: { step, title, body } });
    const aim = (target: string | null, pad = 8, cursor = true) => {
      const r = target ? rectOf(target, pad) : null;
      setV((x) => ({ ...x, spot: r, cursor: r && cursor ? { x: r.x + r.w / 2, y: r.y + Math.min(r.h / 2, 48), on: true } : { ...x.cursor, on: false } }));
    };
    const tap = () => setV((x) => ({ ...x, click: x.click + 1 }));

    (async () => {
      setV({ ...INITIAL, cursor: { x: window.innerWidth / 2, y: window.innerHeight * 0.7, on: false } });
      await wait(2400);

      set({ scene: "run" });
      say(1, "Christmas Eve, 02:58", "Prague-1 is calm. An engineer is editing a switch.");
      await wait(3200);

      say(2, "500 alerts in 4 minutes", "Better Stack fires. Payments can't reach their database.");
      await S().storm(); // server: opens the (Better Stack) incident
      set({ counter: true });
      await wait(3600);
      set({ counter: false });
      aim("incident", 4);
      await wait(1600);

      say(3, "Ask Rudolph", "Watch the chat: it pulls Better Stack, diffs IP Fabric snapshots, checks the path, scores the suspects.");
      aim("input", 6);
      await wait(900);
      tap();
      const input = find("input") as HTMLTextAreaElement | null;
      if (input) {
        input.focus();
        for (let k = 1; k <= PROMPT.length; k++) {
          setNativeValue(input, PROMPT.slice(0, k));
          await wait(32);
        }
        await wait(250);
        setNativeValue(input, "");
      }
      S().demoAsk(PROMPT);
      aim("chat", 4, false);
      // Wait for the real run: all tools back and the answer written (max 10 s, then move on anyway).
      await until(() => S().demo.answered, 10_000);
      await wait(700);

      say(4, "Found the Grinch: SW-14", "Floor 1 · Row B · Rack R7. Changed at 02:58 by j.novak, no ticket.");
      await S().advanceTo("found"); // server: scores changes, marks the Grinch
      set({ diff: true });
      await wait(700);
      aim("text:ACL line 40 · 02:58", 70, true);
      await wait(1200);
      aim("text:ACL line 40 · 02:58", 70, true); // the 3D label settles after the camera move
      await wait(3000);

      say(5, "One click to fix", "Rollback is checked first: the payments path comes back, 0 new violations.");
      set({ diff: false });
      aim("rollback", 6);
      await wait(1500);
      tap();
      await S().rollback(); // server: path check, then roll back
      await wait(500);
      aim(null);
      await wait(2200);

      set({ scene: "finale", caption: null });
    })().catch(() => {});

    const onKey = (e: KeyboardEvent) => e.key === "Escape" && stopDemo();
    window.addEventListener("keydown", onKey);
    return () => {
      dead = true;
      window.removeEventListener("keydown", onKey);
      setV(INITIAL);
    };
  }, [running, stopDemo]);

  if (!running) return null;
  const c = v.caption;

  return (
    <div className="pointer-events-none fixed inset-0 z-[60]">
      {/* light dim with a soft spotlight; no blur */}
      {v.scene === "intro" ? (
        <div className="absolute inset-0 bg-[#050608]/80" />
      ) : v.spot ? (
        <div
          className="absolute rounded-2xl ring-2 ring-primary/70 transition-all duration-700 ease-[cubic-bezier(.65,0,.35,1)]"
          style={{ left: v.spot.x, top: v.spot.y, width: v.spot.w, height: v.spot.h, boxShadow: "0 0 0 9999px rgba(5,6,8,0.38)" }}
        />
      ) : v.scene === "finale" ? (
        <div className="absolute inset-0 bg-[#050608]/55" />
      ) : null}

      {v.scene === "intro" && (
        <div className="absolute inset-0 grid place-items-center">
          <div className="flex animate-[demo-rise_600ms_ease-out_both] flex-col items-center text-center">
            <Image src="/rudolph.png" alt="" width={76} height={76} className="rounded-3xl ring-1 ring-white/15" />
            <div className="mt-5 text-[12px] font-semibold uppercase tracking-[0.3em] text-primary">Grinch Hunter</div>
            <div className="mt-2 text-[40px] font-semibold tracking-[-0.03em] text-white">500 alerts → 1 Grinch → 1 click</div>
            <div className="mt-1 text-[16px] text-white/55">A 30-second tour</div>
          </div>
        </div>
      )}

      {v.counter && (
        <div className="absolute -translate-x-1/2 -translate-y-1/2 animate-[demo-rise_400ms_ease-out_both] text-center" style={{ left: MID, top: "45%" }}>
          <Counter />
          <div className="mt-1 text-[13px] font-semibold uppercase tracking-[0.25em] text-white/70">alerts · 4 minutes</div>
        </div>
      )}

      {c && v.scene === "run" && (
        <div className="absolute bottom-[92px] -translate-x-1/2" style={{ left: MID }}>
          <div key={c.step} className="w-[min(520px,calc(100vw-640px))] animate-[demo-rise_450ms_ease-out_both] rounded-2xl border border-white/10 bg-[#0e0e10] px-5 py-4 shadow-[0_20px_50px_-12px_rgba(0,0,0,0.8)]">
            <div className="flex items-center gap-3">
              <span className="text-[12px] font-medium text-primary">
                Step {c.step} of {STEPS}
              </span>
              <div className="flex flex-1 gap-1">
                {Array.from({ length: STEPS }, (_, i) => (
                  <span key={i} className={cn("h-1 flex-1 rounded-full transition-colors duration-500", i < c.step ? "bg-primary" : "bg-white/10")} />
                ))}
              </div>
            </div>
            <div className="mt-2.5 text-[19px] font-semibold tracking-[-0.02em] text-white">{c.title}</div>
            <p className="mt-0.5 text-[13.5px] leading-relaxed text-white/60">{c.body}</p>
            {v.diff && (
              <div className="mt-3 animate-[demo-rise_400ms_ease-out_both] overflow-hidden rounded-xl bg-black/50 font-mono text-[12px] leading-relaxed">
                <div className="bg-alert/10 px-3 py-0.5 text-alert">- 40 permit tcp any 10.7.0.0/24 eq 5432</div>
                <div className="bg-ok/10 px-3 py-0.5 text-grinch">+ 40 deny&nbsp;&nbsp; tcp any 10.7.0.0/24 eq 5432</div>
              </div>
            )}
          </div>
        </div>
      )}

      {v.scene === "finale" && (
        <div className="absolute inset-0 grid place-items-center">
          <div className="pointer-events-auto w-[min(500px,calc(100vw-48px))] animate-[demo-rise_500ms_ease-out_both] rounded-3xl border border-white/10 bg-[#0e0e10] p-8 text-center shadow-[0_30px_80px_-20px_rgba(62,207,126,0.35)]">
            <Image src="/rudolph.png" alt="" width={56} height={56} className="mx-auto rounded-2xl ring-1 ring-white/15" />
            <div className="mt-4 text-[34px] font-semibold tracking-[-0.03em] text-primary">Christmas saved</div>
            <div className="mt-1 text-[15px] text-white/55">Root cause in 90 s instead of 47 min</div>
            <div className="mt-6 grid grid-cols-3 gap-2.5 text-left">
              {[
                ["Alerts", "500 → 0", "text-primary"],
                ["Root cause", "SW-14", "text-grinch"],
                ["Fix", "1 click", "text-gold"],
              ].map(([k, val, tone]) => (
                <div key={k} className="rounded-2xl bg-white/[0.04] px-4 py-3">
                  <div className="text-[12px] text-white/45">{k}</div>
                  <div className={cn("mt-1 text-[19px] font-semibold tracking-[-0.02em]", tone)}>{val}</div>
                </div>
              ))}
            </div>
            <div className="mt-6 flex justify-center gap-2">
              <button
                onClick={() => {
                  stopDemo();
                  window.setTimeout(startDemo, 60);
                }}
                className="rounded-lg bg-primary px-4 py-2 text-[13.5px] font-medium text-primary-foreground transition hover:bg-primary/90"
              >
                Replay
              </button>
              <button onClick={stopDemo} className="rounded-lg bg-white/[0.07] px-4 py-2 text-[13.5px] font-medium text-white/80 transition hover:bg-white/[0.12]">
                Explore yourself
              </button>
            </div>
          </div>
        </div>
      )}

      {/* cursor */}
      <div className={cn("absolute transition-all duration-[850ms] ease-[cubic-bezier(.65,0,.35,1)]", v.cursor.on ? "opacity-100" : "opacity-0")} style={{ left: v.cursor.x, top: v.cursor.y }}>
        <span key={v.click} className={cn("absolute -left-6 -top-6 size-12 rounded-full bg-primary/35", v.click ? "animate-[demo-ping_650ms_ease-out_forwards]" : "opacity-0")} />
        <svg width="28" height="28" viewBox="0 0 24 24" className="drop-shadow-[0_4px_10px_rgba(0,0,0,0.6)]">
          <path d="M4 2.5 20 11l-7 1.8L9.6 20z" fill="white" stroke="#0a0a0b" strokeWidth="1.3" strokeLinejoin="round" />
        </svg>
      </div>

      {v.scene !== "finale" && (
        <button onClick={stopDemo} className="pointer-events-auto absolute bottom-5 right-5 rounded-full border border-white/10 bg-black/70 px-3 py-1.5 text-[12px] text-white/60 transition hover:text-white">
          Skip · Esc
        </button>
      )}
    </div>
  );
}

function Counter() {
  const [n, setN] = useState(0);
  useEffect(() => {
    const t0 = performance.now();
    let raf = 0;
    const f = (t: number) => {
      const k = Math.min(1, (t - t0) / 1800);
      setN(Math.round(500 * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(f);
    };
    raf = requestAnimationFrame(f);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <div className="text-[104px] font-bold leading-none tracking-[-0.05em] text-alert tabular-nums">{n}</div>;
}
