"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { Phone as PhoneIcon } from "@/components/icons";
import { BrandMark } from "@/components/logos/brand";
import { cn } from "@/lib/utils";

/* The call slide's two pieces: a plain phone, drawn in code (no brand's call screen), and the
   live captions beside it.

   What Rudolph says is lib/call.ts callScript("found") for INC-1207, word for word: "Rudolph here.
   Payments are down in Prague 1. Likely an A C L change on switch S W 14." The voice gets "A C L"
   and "S W 14" spelled out; the captions print them the way they are written. */
export const SAID: { text: string; grinch?: string }[] = [
  { text: "Rudolph here." },
  { text: "Payments are down in Prague 1." },
  { text: "Likely an ACL change on switch SW-14.", grinch: "SW-14." },
];

/* The real message runs about six seconds; the slide's call ends on the same count. */
const CALL_SECONDS = 6;

/* Deterministic 0..1 noise, so the waveform draws the same every time (no Math.random). */
const noise = (i: number, k = 0) => {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

export const PHONE_CSS = `
@keyframes closing-ring { from { transform: scale(1); opacity: .55 } to { transform: scale(1.75); opacity: 0 } }
@keyframes closing-wave { 0%, 100% { transform: scaleY(var(--lo)) } 50% { transform: scaleY(1) } }
@keyframes closing-word { from { opacity: 0; transform: translateY(10px); filter: blur(6px) } to { opacity: 1; transform: none; filter: none } }
@keyframes closing-nudge { 0%, 70%, 100% { transform: rotate(0) } 76% { transform: rotate(-14deg) } 82% { transform: rotate(12deg) } 88% { transform: rotate(-8deg) } 94% { transform: rotate(5deg) } }
@keyframes closing-swap { from { opacity: 0; transform: scale(.96) } to { opacity: 1; transform: none } }
`;

/* Seconds since the call was answered, stopping at the end of the message. */
function useCallClock(live: boolean) {
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    if (!live) return;
    const t0 = performance.now();
    const id = window.setInterval(() => {
      const s = Math.min(CALL_SECONDS, Math.floor((performance.now() - t0) / 1000));
      setSecs(s);
      if (s >= CALL_SECONDS) window.clearInterval(id);
    }, 250);
    return () => {
      window.clearInterval(id);
      setSecs(0);
    };
  }, [live]);
  return { secs, ended: live && secs >= CALL_SECONDS };
}

const clock = (s: number) => `0:${String(s).padStart(2, "0")}`;

/* The voice, as bars: taller in the middle, each one breathing at its own pace. When the message
   ends the whole row settles to a quiet line. */
function Waveform({ ended }: { ended: boolean }) {
  const bars = Array.from({ length: 27 }, (_, i) => {
    const centre = 1 - Math.abs(i - 13) / 15;
    return {
      h: Math.round(22 + 74 * centre * (0.45 + 0.55 * noise(i, 1))),
      lo: (0.18 + 0.3 * noise(i, 2)).toFixed(2),
      ms: Math.round(520 + 520 * noise(i, 3)),
      at: -Math.round(1000 * noise(i, 4)),
    };
  });
  return (
    <div
      aria-hidden
      className="flex h-[100px] items-center gap-[5px] transition-[transform,opacity] duration-700 ease-out"
      style={{ transform: ended ? "scaleY(0.1)" : "none", opacity: ended ? 0.35 : 1 }}
    >
      {bars.map((b, i) => (
        <span
          key={i}
          className="w-[6px] rounded-full bg-ok"
          style={{ height: b.h, animation: `closing-wave ${b.ms}ms ease-in-out ${b.at}ms infinite`, "--lo": b.lo } as CSSProperties}
        />
      ))}
    </div>
  );
}

/* A round call button. `hang` turns the handset down. */
function Key({ tone, hang, label, className }: { tone: "ok" | "alert"; hang?: boolean; label?: string; className?: string }) {
  return (
    <span className="flex flex-col items-center gap-3">
      <span
        className={cn(
          "grid size-[92px] place-items-center rounded-full text-white",
          tone === "ok" ? "bg-ok shadow-[0_14px_40px_-10px_rgba(62,207,126,0.7)]" : "bg-alert shadow-[0_14px_40px_-12px_rgba(242,85,90,0.6)]",
          className,
        )}
      >
        <PhoneIcon size={40} style={{ transform: hang ? "rotate(135deg)" : undefined }} />
      </span>
      {label && <span className="text-[18px] text-white/50">{label}</span>}
    </span>
  );
}

/* The phone: ringing (live false), or on the call with the voice and a running clock. */
export function Phone({ live }: { live: boolean }) {
  const { secs, ended } = useCallClock(live);
  return (
    <div className="relative">
      {/* The room light the screen throws: white while it rings, evergreen once it talks. */}
      <div
        aria-hidden
        className="pointer-events-none absolute -inset-[140px] transition-opacity duration-700"
        style={{ background: "radial-gradient(closest-side, rgba(62,207,126,0.16), transparent)", opacity: live ? 1 : 0 }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -inset-[140px] transition-opacity duration-700"
        style={{ background: "radial-gradient(closest-side, rgba(255,255,255,0.07), transparent)", opacity: live ? 0 : 1 }}
      />

      {/* The body: one rounded slab, a hairline edge, a single camera dot. */}
      <div className="relative h-[820px] w-[420px] rounded-[68px] border border-white/15 bg-[linear-gradient(160deg,#1f1f23,#0c0c0e_60%)] p-[12px] shadow-[0_60px_120px_-40px_rgba(0,0,0,0.95),inset_0_1px_0_rgba(255,255,255,0.08)]">
        <div className="relative flex size-full flex-col items-center overflow-hidden rounded-[57px] bg-[#09090b]">
          <div
            aria-hidden
            className="absolute inset-0 transition-opacity duration-700"
            style={{ background: "radial-gradient(420px 360px at 50% 26%, rgba(62,207,126,0.16), transparent 70%)", opacity: live ? 1 : 0 }}
          />
          <div
            aria-hidden
            className="absolute inset-0 transition-opacity duration-700"
            style={{ background: "radial-gradient(420px 360px at 50% 26%, rgba(242,193,78,0.10), transparent 70%)", opacity: live ? 0 : 1 }}
          />
          <span aria-hidden className="absolute top-[22px] size-[14px] rounded-full bg-black ring-1 ring-white/10" />

          {/* Who and what. */}
          <p className="relative mt-[78px] flex h-[24px] items-center gap-2.5 font-mono text-[18px] tracking-[0.14em] uppercase">
            {!live ? (
              <span className="text-white/55">Incoming call</span>
            ) : ended ? (
              <span className="text-white/45">Call ended · {clock(secs)}</span>
            ) : (
              <>
                <span aria-hidden className="size-2.5 animate-pulse rounded-full bg-ok" />
                <span className="text-ok tabular-nums">{clock(secs)}</span>
              </>
            )}
          </p>

          <div className="relative mt-[44px]">
            {!live &&
              [0, 1].map((r) => (
                <span
                  key={r}
                  aria-hidden
                  className="absolute inset-0 rounded-full border-2 border-white/25"
                  style={{ animation: `closing-ring 2000ms cubic-bezier(.2,.7,.3,1) ${r * 1000}ms infinite` }}
                />
              ))}
            <span className={cn("relative block rounded-full transition-shadow duration-700", live && "shadow-[0_0_0_4px_#09090b,0_0_0_6px_rgba(62,207,126,0.55)]")}>
              <BrandMark size={176} priority />
            </span>
          </div>

          <p className="relative mt-[34px] text-[46px] leading-none font-semibold tracking-[-0.03em] text-white">Rudolph</p>
          <p className="relative mt-3.5 text-[22px] text-white/50">Grinch Hunter</p>
          <p className="relative mt-2 font-mono text-[18px] text-white/35">INC-1207 · Prague-1</p>

          {/* The voice, once answered. */}
          <div className="relative mt-[46px] flex h-[100px] items-center">
            {live && (
              <div className="animate-[closing-swap_500ms_ease-out_both]">
                <Waveform ended={ended} />
              </div>
            )}
          </div>

          <div className="relative mt-auto mb-[64px] flex w-full justify-center">
            {!live ? (
              <div className="flex w-full justify-between px-[62px]">
                <Key tone="alert" hang label="Decline" />
                <Key tone="ok" label="Accept" className="animate-[closing-nudge_2000ms_ease-in-out_600ms_infinite]" />
              </div>
            ) : (
              <div className="animate-[closing-swap_500ms_ease-out_both]">
                <Key tone="alert" hang label={ended ? "Ended" : "End"} className={cn("transition-opacity duration-500", ended && "opacity-40")} />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* The captions: Rudolph's words arriving one at a time, as they are spoken. Settles in ~2.2s. */
const LINE_STARTS = [250, 700, 1350];

export function Captions() {
  return (
    <div className="space-y-1.5 text-[52px] leading-[1.18] font-medium tracking-[-0.025em] text-white">
      {SAID.map((line, li) => {
        const words = line.text.split(" ");
        return (
          <p key={li}>
            {words.map((w, wi) => (
              <span key={wi}>
                <span
                  className={cn("inline-block", w === line.grinch && "text-grinch")}
                  style={{ animation: `closing-word 420ms cubic-bezier(.2,.8,.2,1) ${LINE_STARTS[li] + wi * 70}ms both` }}
                >
                  {w}
                </span>
                {wi < words.length - 1 && " "}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}
