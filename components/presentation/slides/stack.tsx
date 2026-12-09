"use client";

import Image from "next/image";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { C, Glass, In, Led, Slide, Stamp, Tag, Title } from "../parts";
import type { SlideDef } from "../types";

/* Under the hood, after the live demo, as one strip: the sources on the left, the brain in the
   middle, what comes out on the right. The integrations the app can run live or mocked show the
   state the app reports (/api/health, read once on arrival): a green LED live, a gold one mocked.

   Logos: the sponsors' own artwork (public/sponsors) and Simple Icons (CC0, public/stack) drawn
   white. Telnyx is not in Simple Icons, so it is set as a plain wordmark. */

type Mode = "live" | "mock";
type Health = { betterstack: Mode; ipf: Mode; xai: Mode };

/* How the pitch runs when /api/health cannot be read: Better Stack and xAI live, IP Fabric mocked. */
const FALLBACK: Health = { betterstack: "live", ipf: "mock", xai: "live" };

/* The integrations' state, read from the app once on arrival. Null until it answers. */
function useHealth() {
  const [health, setHealth] = useState<Health | null>(null);
  useEffect(() => {
    let off = false;
    const mode = (v: unknown): Mode => (v === "live" ? "live" : "mock");
    fetch("/api/health", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((j: Record<string, unknown>) => {
        if (!off) setHealth({ betterstack: mode(j.betterstack), ipf: mode(j.ipf), xai: mode(j.xai) });
      })
      .catch(() => {
        if (!off) setHealth(FALLBACK);
      });
    return () => {
      off = true;
    };
  }, []);
  return health;
}

const KEYFRAMES = `@keyframes stack-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }`;
const draw = (delay: number): CSSProperties => ({ animation: `stack-draw 600ms cubic-bezier(.2,.8,.2,1) ${delay}ms both` });

const TOOLS = ["bstack_incident", "ipf_compare", "ipf_path", "score_changes"];

/* The strip's geometry (stage pixels): three columns and the wires between them. */
const COL = { side: 440, brain: 560, wire: 128 };
const TILE = { h: 212, gap: 24 };
const H = 2 * TILE.h + TILE.gap;

function State({ mode, mock = "mock" }: { mode: Mode | null; mock?: string }) {
  return (
    <span className="flex items-center gap-3 font-mono text-[18px] leading-6 whitespace-nowrap text-white/65">
      {mode ? <Led state={mode === "live" ? "fixed" : "calm"} size={9} /> : <span className="size-[9px] rounded-full bg-white/15" />}
      {mode === "live" ? "live" : mode === "mock" ? mock : "checking"}
    </span>
  );
}

/* A logo from public/: its height sets its optical size. */
function Logo({ src, label, h }: { src: string; label: string; h: number }) {
  return <Image src={src} alt={label} width={Math.round(h * 7)} height={h} className="w-auto self-start opacity-90" style={{ height: h }} />;
}

/* An icon and its name, for the output tiles. */
function Named({ icon, name }: { icon?: ReactNode; name: string }) {
  return (
    <span className="flex items-center gap-2.5 text-[22px] font-medium tracking-[-0.02em] whitespace-nowrap text-white/80">
      {icon}
      {name}
    </span>
  );
}

const icon = (file: string, name: string) => <Image src={`/stack/${file}.svg`} alt="" aria-label={name} width={26} height={26} className="size-[26px] opacity-90" />;

/* Wires from the two side tiles to the middle of the brain (or back out). */
function Wires({ out = false, delay }: { out?: boolean; delay: number }) {
  const w = COL.wire;
  const ys = [TILE.h / 2, H - TILE.h / 2];
  const mid = H / 2;
  return (
    <svg aria-hidden className="shrink-0 overflow-visible" width={w} height={H}>
      {ys.map((y) => {
        const [y1, y2] = out ? [mid, y] : [y, mid];
        return (
          <g key={y}>
            <path
              d={`M8,${y1} C${w / 2},${y1} ${w / 2},${y2} ${w - 8},${y2}`}
              fill="none"
              stroke="rgba(255,255,255,0.28)"
              strokeWidth={2}
              pathLength={1}
              strokeDasharray={1}
              style={draw(delay)}
            />
            <circle cx={w - 8} cy={y2} r={4} fill={C.ink} fillOpacity={0.6} />
          </g>
        );
      })}
    </svg>
  );
}

function Stack() {
  const health = useHealth();
  return (
    <Slide>
      <style>{KEYFRAMES}</style>
      <In>
        <Stamp state="fixed">/api/health · live now</Stamp>
        <Title className="mt-6">Under the hood.</Title>
      </In>

      <div className="flex flex-1 items-center justify-center">
        <div className="flex items-center">
          {/* Sources */}
          <In delay={120} className="grid" style={{ width: COL.side, gap: TILE.gap }}>
            <Glass className="flex flex-col px-9 pt-9 pb-8" style={{ height: TILE.h }}>
              <Logo src="/sponsors/betterstack.svg" label="Better Stack" h={32} />
              <div className="mt-auto flex items-center justify-between">
                <Tag>incidents · alerts</Tag>
                <State mode={health?.betterstack ?? null} />
              </div>
            </Glass>
            <Glass className="flex flex-col px-9 pt-9 pb-8" style={{ height: TILE.h }}>
              <Logo src="/sponsors/ipfabric.svg" label="IP Fabric" h={36} />
              <div className="mt-auto flex items-center justify-between">
                <Tag>3,881 devices</Tag>
                <State mode={health?.ipf ?? null} mock="mock · real API" />
              </div>
            </Glass>
          </In>

          <Wires delay={420} />

          {/* The brain */}
          <In delay={220} style={{ width: COL.brain }}>
            <Glass className="flex flex-col bg-white/[0.05] px-11 pt-11 pb-10" style={{ height: H }}>
              <div className="flex items-center gap-5">
                <Image src="/sponsors/xai.svg" alt="xAI" width={48} height={52} className="h-[52px] w-auto opacity-95" />
                <p className="text-[52px] leading-none font-semibold tracking-[-0.045em] text-white">Grok 4.20</p>
              </div>
              <p className="mt-7 text-[28px] leading-tight font-medium tracking-[-0.02em] text-white/55">Code picks. Grok explains.</p>
              <div className="mt-7 flex flex-wrap gap-2">
                {TOOLS.map((t) => (
                  <Tag key={t}>{t}</Tag>
                ))}
              </div>
              <div className="mt-auto flex items-center justify-between">
                <State mode={health?.xai ?? null} />
                <span className="flex items-center gap-2.5 font-mono text-[18px] text-white/45">
                  <Image src="/stack/vercel.svg" alt="" width={16} height={16} className="size-[15px] opacity-70" />
                  AI SDK
                </span>
              </div>
            </Glass>
          </In>

          <Wires out delay={700} />

          {/* What comes out */}
          <In delay={320} className="grid" style={{ width: COL.side, gap: TILE.gap }}>
            <Glass className="flex flex-col px-9 pt-9 pb-8" style={{ height: TILE.h }}>
              <p className="text-[34px] leading-none font-semibold tracking-[-0.04em] text-white">3D map</p>
              <div className="mt-auto flex items-center gap-7">
                <Named icon={icon("nextdotjs", "Next.js")} name="Next.js" />
                <Named icon={icon("threedotjs", "three.js")} name="three.js" />
              </div>
            </Glass>
            <Glass className="flex flex-col px-9 pt-9 pb-8" style={{ height: TILE.h }}>
              <p className="text-[34px] leading-none font-semibold tracking-[-0.04em] text-white">Phone call</p>
              <div className="mt-auto flex items-center gap-7">
                <Named name="Telnyx" />
                <Named icon={icon("elevenlabs", "ElevenLabs")} name="ElevenLabs" />
              </div>
            </Glass>
          </In>
        </div>
      </div>
    </Slide>
  );
}

export const stackSlides: SlideDef[] = [
  {
    id: "stack",
    chapter: "impact",
    title: "Under the hood",
    tone: "dark",
    state: "fixed",
    seconds: 6,
    notes: "Under the hood: Better Stack and Grok are live, IP Fabric runs in its real API shape.",
    render: () => <Stack />,
  },
];
