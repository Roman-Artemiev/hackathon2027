"use client";

import Image from "next/image";
import type { CSSProperties, ReactNode } from "react";
import { generateAlertStorm } from "@/lib/alerts";
import { scenario } from "@/lib/scenario";
import { C, Dim, Glass, In, Led, Mark, Nose, Slide, Stamp, Tag, Title } from "../parts";
import type { SlideCtx, SlideDef } from "../types";

/* The middle of the team's script. The presenter speaks the script; the slides only show it, with
   ten words or fewer each.

   1. insight: two glass panels, Better Stack (when: the storm as LEDs) and IP Fabric (what changed:
      three changes between two snapshots), a loose dot on each. Next key: the dots join.
   2. rudolph: meet Rudolph, powered by Grok, with the real app as the picture
      (public/presentation/app.png: the app idle, a rack hovered).
   3. why: one Grinch, one Christmas. Next key: "Let's go Grinch hunting", the handoff to the live app.

   Every figure comes from data/scenario.json and the seeded storm (lib/alerts.ts), the data the
   app itself runs on, so the slides cannot drift from the demo. */

const KEYFRAMES = `
@keyframes insight-pop { from { opacity: 0; transform: scale(.4); } to { opacity: 1; transform: scale(1); } }
@keyframes insight-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
`;

const anim = (name: string, ms: number, delay: number): CSSProperties => ({
  animation: `${name} ${ms}ms cubic-bezier(.2,.8,.2,1) ${delay}ms both`,
});

const hhmm = (iso: string) => iso.slice(11, 16);

/* ---- Facts, from the scenario ---- */

const { incident, snapshots } = scenario;
const storm = generateAlertStorm(scenario);
const grinch = scenario.changes.find((c) => c.blocks) ?? scenario.changes[0];
const grinchRack = scenario.devices.find((d) => d.hostname === grinch.hostname)?.rack ?? "?";
/* The alerts on the Grinch's path (web → db timeouts): the bucket rankCauses (lib/score.ts) gives
   the root cause, pinned at 0.64 by lib/score.test.ts. */
const share = Math.round((storm.filter((a) => a.target).length / storm.length) * 100);

/* ---- 1. Two halves ---- */

/* Better Stack's evidence: the storm as the app's LEDs, one column per 30 s from 02:50. Before 03:00
   a single calm LED; from 03:00 red columns as tall as the alerts in them. */
const BIN_MS = 30_000;
const FROM = Date.parse(incident.startedAt) - 10 * 60_000;
const BINS = 38;
const ROWS = 6;
const PITCH = 13;
const columns = (() => {
  const out = Array<number>(BINS).fill(0);
  for (const a of storm) {
    const b = Math.floor((Date.parse(a.at) - FROM) / BIN_MS);
    if (b >= 0 && b < BINS) out[b]++;
  }
  const max = Math.max(...out);
  return out.map((v) => (v ? Math.max(1, Math.round((v / max) * ROWS)) : 0));
})();
const WALL = Math.round((Date.parse(incident.startedAt) - FROM) / BIN_MS);

function StormLeds() {
  return (
    <div>
      <div className="flex items-end" style={{ height: ROWS * PITCH }}>
        {columns.map((n, i) => (
          <div key={i} className="flex flex-col-reverse items-center" style={{ width: PITCH }}>
            {n === 0 ? (
              <span className="mb-[3px] size-[7px] rounded-full" style={{ background: C.gold, opacity: 0.5 }} />
            ) : (
              Array.from({ length: n }, (_, j) => (
                <span
                  key={j}
                  className="mb-[6px] size-[7px] rounded-full"
                  style={{ background: C.red, boxShadow: `0 0 8px ${C.red}66`, ...anim("insight-pop", 260, 420 + (i - WALL) * 32 + j * 24) }}
                />
              ))
            )}
          </div>
        ))}
      </div>
      <div className="mt-5 flex gap-2">
        <Tag>{hhmm(incident.startedAt)}</Tag>
        <Tag>{storm.length} alerts</Tag>
      </div>
    </div>
  );
}

/* IP Fabric's evidence: the night between the two snapshots, each change a calm LED where it
   happened. */
function ChangeLeds({ width }: { width: number }) {
  const t0 = Date.parse(snapshots.before.takenAt);
  const span = Date.parse(snapshots.after.takenAt) - t0;
  const x = (iso: string) => ((Date.parse(iso) - t0) / span) * width;
  return (
    <div>
      <div className="relative" style={{ width, height: ROWS * PITCH }}>
        <span className="absolute inset-x-0 bottom-[6px] h-px bg-white/15" />
        <span className="absolute bottom-[3px] left-0 size-[7px] rounded-full bg-white/45" />
        <span className="absolute right-0 bottom-[3px] size-[7px] rounded-full bg-white/45" />
        {scenario.changes.map((c, i) => (
          <span
            key={c.id}
            className="absolute bottom-[1.5px] size-[10px] -translate-x-1/2 rounded-full"
            style={{ left: x(c.at), background: C.gold, boxShadow: `0 0 10px ${C.gold}88`, ...anim("insight-pop", 320, 500 + i * 140) }}
          />
        ))}
      </div>
      <div className="mt-5 flex gap-2">
        <Tag>
          {snapshots.before.id} → {snapshots.after.id}
        </Tag>
        <Tag>{scenario.changes.length} changes</Tag>
      </div>
    </div>
  );
}

const PANEL = { w: 620, h: 480 };
const INNER = PANEL.w - 2 * 52;

function Source({ logo, label, logoH, word, children }: { logo: string; label: string; logoH: number; word: string; children: ReactNode }) {
  return (
    <Glass className="flex flex-col px-[52px] pt-12 pb-11" style={{ width: PANEL.w, height: PANEL.h }}>
      <Image src={logo} alt={label} width={Math.round(logoH * 7)} height={logoH} className="w-auto self-start opacity-90" style={{ height: logoH }} />
      <p className="mt-10 text-[76px] leading-none font-semibold tracking-[-0.045em] text-white">{word}</p>
      <div className="mt-auto">{children}</div>
    </Glass>
  );
}

/* The room between the panels: a loose dot on each panel's edge. Next key: they join. */
function Join({ joined }: { joined: boolean }) {
  const w = 1696 - 2 * PANEL.w;
  const y = PANEL.h / 2;
  return (
    <div className="relative shrink-0" style={{ width: w, height: PANEL.h }}>
      <svg aria-hidden className="absolute inset-0 overflow-visible" width={w} height={PANEL.h}>
        {joined ? (
          <line x1={0} x2={w} y1={y} y2={y} stroke={C.red} strokeWidth={2.5} pathLength={1} strokeDasharray={1} style={{ filter: `drop-shadow(0 0 6px ${C.red}aa)`, ...anim("insight-draw", 700, 120) }} />
        ) : (
          <line x1={22} x2={w - 22} y1={y} y2={y} stroke="rgba(255,255,255,0.18)" strokeWidth={2} strokeDasharray="0.1 11" strokeLinecap="round" />
        )}
        {[0, w].map((cx) => (
          <circle
            key={cx}
            cx={cx}
            cy={y}
            r={8}
            fill={joined ? C.red : C.ground}
            stroke={joined ? C.red : "rgba(255,255,255,0.4)"}
            strokeWidth={2}
            className="transition-[fill,stroke] duration-500"
            style={{ filter: joined ? `drop-shadow(0 0 10px ${C.red}aa)` : undefined }}
          />
        ))}
      </svg>
      {joined && (
        <p className="absolute inset-x-0 text-center text-[42px] leading-none font-semibold tracking-[-0.04em] text-white" style={{ bottom: y + 30, ...anim("insight-pop", 520, 380) }}>
          Connect the dots
          <Nose />
        </p>
      )}
    </div>
  );
}

function Halves({ step }: { step: number }) {
  return (
    <Slide>
      <style>{KEYFRAMES}</style>
      <In>
        <Stamp state="hunt">
          24 Dec · {hhmm(incident.startedAt)} · {incident.id}
        </Stamp>
        <Title className="mt-6">
          Two tools. <Dim>Two halves.</Dim>
        </Title>
      </In>

      <div className="flex flex-1 items-center">
        <In delay={120} className="flex items-center">
          <Source logo="/sponsors/betterstack.svg" label="Better Stack" logoH={34} word="When">
            <StormLeds />
          </Source>
          <Join joined={step >= 1} />
          <Source logo="/sponsors/ipfabric.svg" label="IP Fabric" logoH={38} word="What changed">
            <ChangeLeds width={INNER} />
          </Source>
        </In>
      </div>
    </Slide>
  );
}

/* ---- 2. Meet Rudolph ---- */

/* Shows only the mark at the left of a sponsor's wordmark: the image at height h, cut to width w. */
function MarkOf({ src, label, h, w }: { src: string; label: string; h: number; w: number }) {
  return (
    <span className="block shrink-0 overflow-hidden" style={{ width: w, height: h }}>
      <Image src={src} alt={label} width={Math.round(h * 7.4)} height={h} className="h-full w-auto max-w-none opacity-90" />
    </span>
  );
}

/* What he does, as the app does it, each with its real evidence (the presenter says the rest). */
const FLOW: { icon: ReactNode; label: string; proof: string }[] = [
  {
    icon: (
      <>
        <MarkOf src="/sponsors/betterstack.svg" label="Better Stack" h={22} w={28} />
        <MarkOf src="/sponsors/ipfabric.svg" label="IP Fabric" h={24} w={24} />
      </>
    ),
    label: "Reads both",
    proof: `${storm.length} alerts · ${scenario.changes.length} changes`,
  },
  {
    icon: <Image src="/sponsors/xai.svg" alt="xAI" width={24} height={26} className="h-[26px] w-auto opacity-90" />,
    label: "Grok hunts",
    proof: "4 tools · 4.5 s",
  },
  { icon: <Led state="found" size={14} />, label: "Finds the Grinch", proof: `${grinch.hostname} · rack ${grinchRack} · ${share}%` },
  { icon: <Led state="fixed" size={14} />, label: "Rolls back", proof: "path checked" },
];

function Meet() {
  return (
    <Slide>
      <div className="flex flex-1 items-center justify-between gap-[72px]">
        <div className="w-[452px] shrink-0">
          <In>
            <Mark size={88} preload />
            <Stamp state="found" className="mt-10">
              {incident.id} · on the case
            </Stamp>
            <Title className="mt-5">
              Meet Rudolph
              <Nose />
            </Title>
          </In>
          <ol className="relative mt-12 grid gap-4">
            <span aria-hidden className="absolute top-8 bottom-8 left-[37px] w-px bg-white/12" />
            {FLOW.map((f, i) => (
              <In key={f.label} delay={240 + i * 140}>
                <li className="relative flex items-center gap-5">
                  <Glass className="flex h-[60px] w-[76px] shrink-0 items-center justify-center gap-2 rounded-[16px] bg-[#111113]">{f.icon}</Glass>
                  <div>
                    <p className="text-[27px] leading-none font-semibold tracking-[-0.03em] text-white">{f.label}</p>
                    <p className="mt-2 font-mono text-[18px] leading-none text-white/45">{f.proof}</p>
                  </div>
                </li>
              </In>
            ))}
          </ol>
        </div>

        {/* The real app, idle, a rack hovered: Prague-1 in 3D and Rudolph's panel. */}
        <In delay={140} className="min-w-0 flex-1">
          <Glass className="overflow-hidden p-2">
            <Image
              src="/presentation/app.png"
              alt="The Rudolph app: Prague-1 in 3D, a rack's device card, and Rudolph's chat"
              width={1920}
              height={1080}
              preload
              className="block h-auto w-full rounded-[13px]"
            />
          </Glass>
        </In>
      </div>
    </Slide>
  );
}

/* ---- 3. Why ---- */

function Why({ ctx }: { ctx: SlideCtx }) {
  const go = ctx.step >= 1;
  return (
    <Slide>
      <div className="flex flex-1 flex-col justify-center">
        <In>
          <Stamp state="fixed">24 Dec · Christmas Eve</Stamp>
          <Title size="big" className="mt-8 text-[168px] leading-[0.92]">
            One Grinch.
            <br />
            <Dim>One Christmas</Dim>
            <Nose />
          </Title>
        </In>
        <div className="mt-16 h-[88px]">
          {go && (
            <In>
              <button type="button" onClick={ctx.next} className="group transition-transform duration-300 hover:-translate-y-0.5">
                <Glass className="flex h-[88px] items-center gap-5 pr-10 pl-4">
                  <Mark size={58} />
                  <span className="text-[34px] font-semibold tracking-[-0.03em] text-white">Let&apos;s go Grinch hunting</span>
                  <span aria-hidden className="text-[32px] text-white/40 transition-transform group-hover:translate-x-1">
                    →
                  </span>
                </Glass>
              </button>
            </In>
          )}
        </div>
      </div>
    </Slide>
  );
}

export const insightSlides: SlideDef[] = [
  {
    id: "insight",
    chapter: "problem",
    title: "Two tools, two halves",
    tone: "dark",
    state: "hunt",
    steps: 2,
    seconds: 12,
    notes:
      "Better Stack tells us what broke and when. IP Fabric shows us how the network works and what has changed. But someone still needs to connect the dots.",
    render: ({ step }) => <Halves step={step} />,
  },
  {
    id: "rudolph",
    chapter: "solution",
    title: "Meet Rudolph",
    tone: "dark",
    state: "found",
    seconds: 15,
    notes:
      "That's why we built Rudolph, powered by Grok. Meet Rudolph, your network detective. He combines both platforms, hunts down the root cause, shows it on a 3D map, and recommends a fix.",
    render: () => <Meet />,
  },
  {
    id: "why",
    chapter: "solution",
    title: "One Grinch, one Christmas",
    tone: "dark",
    state: "fixed",
    steps: 2,
    seconds: 13,
    notes:
      "Instead of chasing alerts all Christmas Eve, engineers fix the real problem and get back to their families. 500 alerts. One Grinch to catch. One Christmas to save. Let's go Grinch hunting!",
    render: (ctx) => <Why ctx={ctx} />,
  },
];
