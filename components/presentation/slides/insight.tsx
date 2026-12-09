"use client";

import Image from "next/image";
import type { CSSProperties } from "react";
import { META } from "@/components/chat/tool-trace";
import { Check } from "@/components/icons";
import { BrandMark } from "@/components/logos/brand";
import { generateAlertStorm } from "@/lib/alerts";
import { scenario } from "@/lib/scenario";
import { cn } from "@/lib/utils";
import { Card, Eyebrow, In, Slide, Title } from "../parts";
import type { SlideDef } from "../types";

/* The insight and how it works, straight after the storm.

   1. insight: the answer already exists, split across two tools. Better Stack knows when it
      broke (the alert wall at 03:00, INC-1207); IP Fabric knows what changed (the diff between
      snapshots 4821 and 4822). Next key: Rudolph sits between them, joins them, and the change
      lands on the alert timeline.
   2. how: one question to Grok, four tools lighting up in the order the agent calls them, one
      verdict. Next key: the point of the design, large: code picks the Grinch, Grok explains it.

   Every figure comes from data/scenario.json and the seeded storm in lib/alerts.ts, the same data
   the app runs on, so nothing on these slides can drift from the demo. */

/* Keyframes local to these slides (named insight-*). */
const KEYFRAMES = `
@keyframes insight-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes insight-grow { from { transform: scaleY(0); } to { transform: scaleY(1); } }
@keyframes insight-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes insight-pop { from { opacity: 0; transform: scale(.6); } to { opacity: 1; transform: scale(1); } }
@keyframes insight-lit { from { opacity: .22; } to { opacity: 1; } }
@keyframes insight-halo { 0%, 100% { opacity: .55; transform: scale(1); } 50% { opacity: .9; transform: scale(1.06); } }
`;

const anim = (name: string, ms: number, delay: number, ease = "cubic-bezier(.2,.8,.2,1)"): CSSProperties => ({
  animation: `${name} ${ms}ms ${ease} ${delay}ms both`,
});

const hhmm = (iso: string) => iso.slice(11, 16);

/* ---- Facts, from the scenario ---- */

const { incident, snapshots } = scenario;
const storm = generateAlertStorm(scenario);
const grinch = scenario.changes.find((c) => c.blocks) ?? scenario.changes[0];
const grinchRack = scenario.devices.find((d) => d.hostname === grinch.hostname)?.rack ?? "?";
/* Alerts whose cause is the Grinch's hop: the payments path (web → db timeouts). Same buckets as
   rankCauses in lib/score.ts, whose test pins this share at 0.64. */
const pathAlerts = storm.filter((a) => a.target).length;
const share = Math.round((pathAlerts / storm.length) * 100);

/* The alert wall: alerts per 30 s, from 10 minutes before the incident to the end of the storm. */
const BIN_MS = 30_000;
const t0 = Date.parse(incident.startedAt);
const FROM = t0 - 10 * 60_000;
const BINS = 38;
const bins = (() => {
  const out = Array<number>(BINS).fill(0);
  for (const a of storm) {
    const b = Math.floor((Date.parse(a.at) - FROM) / BIN_MS);
    if (b >= 0 && b < BINS) out[b]++;
  }
  return out;
})();
const binOf = (iso: string) => (Date.parse(iso) - FROM) / BIN_MS;

/* What changed between the snapshots, oldest first, in a few words each (scenario summaries). */
const SHORT: Record<string, string> = {
  "chg-001": "ACL 40: permit → deny",
  "chg-002": "VLAN 230 added",
  "chg-003": "CDN object group refresh",
};
const changes = [...scenario.changes].sort((a, b) => a.at.localeCompare(b.at));

/* ---- Slide 1: the insight ---- */

function Logo({ src, label, h }: { src: string; label: string; h: number }) {
  return <Image src={src} alt={label} width={Math.round(h * 7.3)} height={h} className="w-auto opacity-90" style={{ height: h }} />;
}

/* Better Stack's half: the alert wall at 03:00. With the join, the Grinch's change lands on the
   same timeline, two minutes before the wall. */
function WhenCard({ joined }: { joined: boolean }) {
  const W = 540;
  const H = 168;
  const slot = W / BINS;
  const max = Math.max(...bins);
  const wallX = binOf(incident.startedAt) * slot;
  const changeX = binOf(grinch.at) * slot;
  return (
    <Card className="flex h-full flex-col px-10 pt-9 pb-8">
      <Logo src="/sponsors/betterstack.svg" label="Better Stack" h={28} />
      <p className="mt-6 text-[52px] leading-none font-semibold tracking-[-0.03em] text-white">
        When <span className="text-white/40">it broke</span>
      </p>

      <div className="relative mt-auto" style={{ width: W }}>
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block overflow-visible">
          <defs>
            <linearGradient id="insight-bar" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#f2555a" />
              <stop offset="1" stopColor="#f2555a" stopOpacity="0.35" />
            </linearGradient>
          </defs>
          {bins.map((v, i) => {
            const h = v ? Math.max(4, (v / max) * (H - 8)) : 3;
            return (
              <rect
                key={i}
                x={i * slot + 1.5}
                y={H - h}
                width={slot - 3}
                height={h}
                rx={1.5}
                fill={v ? "url(#insight-bar)" : "rgba(255,255,255,0.12)"}
                style={v ? { transformOrigin: `0 ${H}px`, transformBox: "view-box", ...anim("insight-grow", 520, 450 + (i - 20) * 45) } : undefined}
              />
            );
          })}
          <line x1={wallX} x2={wallX} y1={-6} y2={H} stroke="#f2555a" strokeOpacity={0.7} strokeWidth={2} strokeDasharray="4 5" />
          {joined && (
            <g style={anim("insight-fade", 500, 650)}>
              <line x1={changeX} x2={changeX} y1={-6} y2={H} stroke="#a3e635" strokeWidth={2.5} strokeDasharray="4 5" />
              <circle cx={changeX} cy={-6} r={5} fill="#a3e635" />
            </g>
          )}
        </svg>
        <div className="relative mt-3 h-6 font-mono text-[18px] leading-6">
          <span className="absolute left-0 text-white/40">{hhmm(new Date(FROM).toISOString())}</span>
          {joined && (
            <span className="absolute -translate-x-full pr-3 text-grinch" style={{ left: changeX, ...anim("insight-fade", 500, 650) }}>
              {hhmm(grinch.at)}
            </span>
          )}
          <span className="absolute pl-3 text-alert" style={{ left: wallX }}>
            {hhmm(incident.startedAt)}
          </span>
        </div>
      </div>

      <div className="mt-7 flex items-baseline justify-between border-t border-white/10 pt-6">
        <p className="text-[24px] leading-none">
          <span className="font-mono text-white">{incident.id}</span>
          <span className="ml-4 text-white/50">{incident.name}</span>
        </p>
        <p className="font-mono text-[22px] leading-none text-alert">{storm.length} alerts</p>
      </div>
    </Card>
  );
}

/* IP Fabric's half: what changed between the two snapshots. With the join, the Grinch's line
   lights up. */
function WhatCard({ joined }: { joined: boolean }) {
  return (
    <Card className="flex h-full flex-col px-10 pt-9 pb-8">
      <Logo src="/sponsors/ipfabric.svg" label="IP Fabric" h={34} />
      <p className="mt-[22px] text-[52px] leading-none font-semibold tracking-[-0.03em] text-white">
        What <span className="text-white/40">changed</span>
      </p>

      <div className="mt-auto flex items-center gap-4 font-mono text-[20px] leading-none text-white/50">
        <span>
          <span className="text-white">{snapshots.before.id}</span> {hhmm(snapshots.before.takenAt)}
        </span>
        <span className="h-px flex-1 bg-white/15" />
        <span>
          <span className="text-white">{snapshots.after.id}</span> {hhmm(snapshots.after.takenAt)}
        </span>
      </div>

      <ul className="mt-5 -mx-4">
        {changes.map((c) => {
          const hot = joined && c.id === grinch.id;
          return (
            <li
              key={c.id}
              className={cn(
                "flex items-center gap-5 rounded-xl px-4 py-[13px] transition-colors duration-500",
                hot ? "bg-grinch/[0.09] ring-1 ring-grinch/35 ring-inset" : "ring-1 ring-transparent ring-inset",
              )}
            >
              <span className="font-mono text-[20px] text-white/45">{hhmm(c.at)}</span>
              <span className={cn("w-[84px] font-mono text-[22px] transition-colors duration-500", hot ? "text-grinch" : "text-white")}>{c.hostname}</span>
              <span className="flex-1 truncate text-[21px] text-white/60">{SHORT[c.id] ?? c.summary}</span>
              <span className={cn("font-mono text-[18px]", c.ticket ? "text-white/35" : "text-alert")}>{c.ticket ?? "no ticket"}</span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function Insight({ step }: { step: number }) {
  const joined = step >= 1;
  return (
    <Slide>
      <style>{KEYFRAMES}</style>
      <In>
        <Eyebrow>The insight</Eyebrow>
        <Title className="mt-6">
          The answer already exists.
          <br />
          <span className="text-white/40">It is split across two tools.</span>
        </Title>
      </In>

      <In delay={160} className="relative mt-auto grid h-[478px] grid-cols-[620px_1fr_620px]">
        <WhenCard joined={joined} />

        {/* The gap between them. Apart: a faint seam. Joined: Rudolph, with both halves wired to him. */}
        <div className="relative">
          <svg aria-hidden className="absolute inset-0 size-full overflow-visible" viewBox="0 0 440 478" preserveAspectRatio="none">
            <defs>
              <linearGradient id="insight-wire-l" x1="0" x2="1">
                <stop offset="0" stopColor="#f2555a" />
                <stop offset="1" stopColor="#ffffff" stopOpacity="0.7" />
              </linearGradient>
              <linearGradient id="insight-wire-r" x1="1" x2="0">
                <stop offset="0" stopColor="#a3e635" />
                <stop offset="1" stopColor="#ffffff" stopOpacity="0.7" />
              </linearGradient>
            </defs>
            {!joined && <line x1={20} x2={420} y1={200} y2={200} stroke="rgba(255,255,255,0.14)" strokeWidth={2} strokeDasharray="2 10" strokeLinecap="round" />}
            {joined && (
              <>
                <line x1={0} x2={142} y1={200} y2={200} stroke="url(#insight-wire-l)" strokeWidth={3} pathLength={1} strokeDasharray={1} style={anim("insight-draw", 520, 250)} />
                <line x1={440} x2={298} y1={200} y2={200} stroke="url(#insight-wire-r)" strokeWidth={3} pathLength={1} strokeDasharray={1} style={anim("insight-draw", 520, 250)} />
                <circle cx={0} cy={200} r={6} fill="#f2555a" style={anim("insight-pop", 300, 100)} />
                <circle cx={440} cy={200} r={6} fill="#a3e635" style={anim("insight-pop", 300, 100)} />
              </>
            )}
          </svg>
          {joined && (
            <div className="absolute inset-x-0 top-[130px] flex flex-col items-center">
              <div className="relative" style={anim("insight-pop", 520, 0)}>
                <span aria-hidden className="absolute -inset-5 rounded-full bg-[radial-gradient(circle,rgba(242,85,90,0.35),transparent_70%)]" style={{ animation: "insight-halo 3.2s ease-in-out 800ms infinite" }} />
                <BrandMark size={140} shape="glow" />
              </div>
              <p className="mt-9 text-center text-[34px] leading-[1.15] font-semibold tracking-[-0.02em] text-white" style={anim("deck-rise", 600, 450)}>
                Rudolph
                <br />
                connects them.
              </p>
            </div>
          )}
        </div>

        <WhatCard joined={joined} />
      </In>
    </Slide>
  );
}

/* ---- Slide 2: how it works ---- */

/* The agent's four tools, in the order it calls them, with the app's own icons (tool-trace.tsx). */
const TOOLS: { name: keyof typeof META; source: string; does: string }[] = [
  { name: "bstack_incident", source: "Better Stack", does: "incident and alerts" },
  { name: "ipf_compare", source: "IP Fabric", does: "snapshot diff" },
  { name: "ipf_path", source: "IP Fabric", does: "path lookup" },
  { name: "score_changes", source: "Code", does: "deterministic score" },
];

/* The flow's geometry on a 1680 x 440 board (stage pixels). */
const FLOW = { w: 1680, h: 440, cy: 220 };
const ASK = { x: 0, w: 318 };
const GROK = { x: 410, box: 136 };
const CHIPS = { x: 660, w: 520, h: 92, gap: 14 };
const chipTop = (FLOW.h - (4 * CHIPS.h + 3 * CHIPS.gap)) / 2;
const chipCy = (i: number) => chipTop + i * (CHIPS.h + CHIPS.gap) + CHIPS.h / 2;
const BRACKET = CHIPS.x + CHIPS.w + 34;
const VERDICT = { x: 1290, w: 390, h: 290 };

const LIT = (i: number) => 900 + i * 320; // when tool i lights up
const VERDICT_AT = LIT(4) + 120;

function Chip({ i, focus }: { i: number; focus: boolean }) {
  const t = TOOLS[i];
  const meta = META[t.name];
  const code = t.name === "score_changes";
  return (
    <div
      className={cn(
        "absolute flex items-center gap-5 rounded-[20px] border px-6 transition-[opacity,border-color,background-color] duration-500",
        code ? "border-grinch/35 bg-grinch/[0.06]" : "border-white/10 bg-[#111113]",
        focus && !code && "opacity-45",
      )}
      style={{ left: CHIPS.x, top: chipCy(i) - CHIPS.h / 2, width: CHIPS.w, height: CHIPS.h }}
    >
      <div className="flex min-w-0 flex-1 items-center gap-5" style={anim("insight-lit", 420, LIT(i), "ease-out")}>
        <span className={cn("grid size-12 shrink-0 place-items-center rounded-full ring-1 ring-inset", code ? "bg-grinch/10 ring-grinch/30" : "bg-white/[0.04] ring-white/10")}>
          <meta.Icon className={cn("size-6", code ? "text-grinch" : "text-white/70")} />
        </span>
        <span className="min-w-0">
          <span className={cn("block font-mono text-[25px] leading-none", code ? "text-grinch" : "text-white")}>{t.name}</span>
          <span className="mt-2 block text-[19px] leading-none text-white/50">
            {t.source} · {t.does}
          </span>
        </span>
      </div>
      <Check className={cn("size-7 shrink-0", code ? "text-grinch" : "text-ok")} style={anim("insight-pop", 320, LIT(i) + 260)} />
    </div>
  );
}

function Flow({ focus }: { focus: boolean }) {
  const grokRight = GROK.x + GROK.box;
  return (
    <div className="relative" style={{ width: FLOW.w, height: FLOW.h }}>
      {/* The wires, under everything. */}
      <svg aria-hidden className="absolute inset-0 overflow-visible" width={FLOW.w} height={FLOW.h}>
        {/* ask → Grok */}
        <line x1={ASK.x + ASK.w + 14} x2={GROK.x - 14} y1={FLOW.cy} y2={FLOW.cy} stroke="rgba(255,255,255,0.35)" strokeWidth={2.5} pathLength={1} strokeDasharray={1} style={anim("insight-draw", 420, 420)} />
        <circle cx={GROK.x - 14} cy={FLOW.cy} r={5} fill="rgba(255,255,255,0.6)" style={anim("insight-pop", 240, 780)} />
        {/* Grok → each tool, drawn as the agent calls it */}
        {TOOLS.map((t, i) => {
          const x1 = grokRight + 14;
          const x2 = CHIPS.x - 12;
          const mx = (x1 + x2) / 2;
          const y = chipCy(i);
          const code = t.name === "score_changes";
          return (
            <g key={t.name}>
              <path
                d={`M${x1},${FLOW.cy} C${mx},${FLOW.cy} ${mx},${y} ${x2},${y}`}
                fill="none"
                stroke={code ? "#a3e635" : "rgba(255,255,255,0.3)"}
                strokeOpacity={focus && !code ? 0.4 : 1}
                strokeWidth={2.5}
                pathLength={1}
                strokeDasharray={1}
                className="transition-[stroke-opacity] duration-500"
                style={anim("insight-draw", 380, LIT(i) - 260)}
              />
              <circle cx={x2} cy={y} r={4.5} fill={code ? "#a3e635" : "rgba(255,255,255,0.55)"} style={anim("insight-pop", 220, LIT(i) - 20)} />
            </g>
          );
        })}
        {/* the tools' results gather → the verdict */}
        <path
          d={`M${CHIPS.x + CHIPS.w + 10},${chipCy(0)} H${BRACKET} V${chipCy(3)} H${CHIPS.x + CHIPS.w + 10} M${BRACKET},${chipCy(1)} H${CHIPS.x + CHIPS.w + 10} M${BRACKET},${chipCy(2)} H${CHIPS.x + CHIPS.w + 10}`}
          fill="none"
          stroke="rgba(255,255,255,0.22)"
          strokeWidth={2}
          style={anim("insight-fade", 400, VERDICT_AT - 300)}
        />
        <line x1={BRACKET} x2={VERDICT.x - 14} y1={FLOW.cy} y2={FLOW.cy} stroke="#a3e635" strokeWidth={3} pathLength={1} strokeDasharray={1} style={anim("insight-draw", 360, VERDICT_AT - 200)} />
        <circle cx={VERDICT.x - 14} cy={FLOW.cy} r={6} fill="#a3e635" style={anim("insight-pop", 240, VERDICT_AT + 100)} />
      </svg>

      {/* The question, as the on-call engineer types it. */}
      <div className="absolute" style={{ left: ASK.x, top: FLOW.cy - 92, width: ASK.w, ...anim("deck-rise", 600, 120) }}>
        <p className="font-mono text-[18px] tracking-[0.18em] text-white/40 uppercase">On call asks</p>
        <div className="mt-4 rounded-[24px] rounded-tl-md bg-white/[0.07] px-7 py-6 ring-1 ring-white/10 ring-inset">
          <p className="text-[32px] leading-[1.18] font-medium tracking-[-0.015em] text-white">
            Find the Grinch in <span className="font-mono text-[30px] text-white">{incident.id}</span>
          </p>
        </div>
      </div>

      {/* Grok, the agent. */}
      <div className="absolute flex flex-col items-center" style={{ left: GROK.x, top: FLOW.cy - GROK.box / 2, width: GROK.box, ...anim("insight-pop", 520, 640) }}>
        <div className="grid place-items-center rounded-[36px] bg-white/[0.06] ring-1 ring-white/15 ring-inset" style={{ width: GROK.box, height: GROK.box }}>
          <Image src="/sponsors/xai.svg" alt="xAI" width={64} height={70} className="h-[70px] w-auto" />
        </div>
        <p className="mt-5 text-[22px] leading-none font-medium whitespace-nowrap text-white">Grok</p>
        <p className="mt-2 text-[18px] leading-none whitespace-nowrap text-white/45">4.20 Fast</p>
      </div>

      {TOOLS.map((t, i) => (
        <Chip key={t.name} i={i} focus={focus} />
      ))}

      {/* The verdict. */}
      <div className="absolute" style={{ left: VERDICT.x, top: FLOW.cy - VERDICT.h / 2, width: VERDICT.w, height: VERDICT.h, ...anim("deck-rise", 700, VERDICT_AT + 80) }}>
        <Card className="flex h-full flex-col justify-center border-grinch/30 px-9 shadow-[0_0_80px_-20px_rgba(163,230,53,0.35)]">
          <Eyebrow dot="grinch" className="text-grinch/80">
            The Grinch
          </Eyebrow>
          <p className="mt-5 font-mono text-[76px] leading-none font-semibold tracking-[-0.04em] text-grinch">{grinch.hostname}</p>
          <p className="mt-6 text-[26px] leading-none text-white/75">
            rack {grinchRack} · {share}% of alerts
          </p>
        </Card>
      </div>
    </div>
  );
}

function How({ step }: { step: number }) {
  const landed = step >= 1;
  return (
    <Slide>
      <style>{KEYFRAMES}</style>
      <In>
        <Eyebrow>How it works</Eyebrow>
        <p className="mt-5 text-[40px] leading-[1.15] font-medium tracking-[-0.02em] text-white/70">
          A Grok agent with four tools.
        </p>
      </In>

      <div className="mt-14">
        <Flow focus={landed} />
      </div>

      <div className="mt-auto">
        {landed && (
          <In>
            <Title className="text-[80px]">
              Code picks the Grinch. <span className="text-white/40">Grok explains it.</span>
            </Title>
          </In>
        )}
      </div>
    </Slide>
  );
}

export const insightSlides: SlideDef[] = [
  {
    id: "insight",
    chapter: "solution",
    title: "When + what",
    tone: "night",
    steps: 2,
    seconds: 14,
    notes:
      "The answer already exists. It is just split across two tools. Better Stack knows when it broke. IP Fabric knows what changed. Nobody joins them. Rudolph does.",
    render: ({ step }) => <Insight step={step} />,
  },
  {
    id: "how",
    chapter: "solution",
    title: "How it works",
    tone: "night",
    steps: 2,
    seconds: 18,
    notes:
      "Rudolph is a Grok agent with four tools. It pulls the incident from Better Stack, diffs the snapshots in IP Fabric, traces the path, and scores every change. Code picks the Grinch. Grok only explains it. So it never guesses.",
    render: ({ step }) => <How step={step} />,
  },
];

