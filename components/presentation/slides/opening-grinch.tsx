"use client";

import type { ReactNode } from "react";
import { C, In, Slide, Title } from "../parts";
import type { SlideDef } from "../types";

/* Spoken: "Somewhere in your network, a Grinch is hiding. How do you find him?" Shown: only the
   question, and a row of racks.

   Nine cabinets seen from the front, R1 to R9, each 42U of faceplates: a top-of-rack switch, then
   1U and 2U servers with drive bays and vent slits, a few blanking panels. Every unit has its status
   LED in the same spot, all calm gold. One is lime: the top-of-rack switch in R7, which is SW-14 in
   data/scenario.json, the Grinch. It is not marked; finding it is the point.

   The cabinets are translucent and darker at the edges, so the shell's corridor shows through. */

const RACKS = 9;
const GRINCH_RACK = 7; /* SW-14 sits in R7 (data/scenario.json) */

const U = 13; /* one rack unit, in px */
const UNITS = 42;
const CAB_W = 158;
const GAP = 26;
const LABEL_H = 30;
const CAP = 2 * U; /* the cabinet's top: a perforated cap, then the first unit (a multiple of U, so the vent pattern lines up) */
const PLINTH = 20;
const CAB_H = CAP + UNITS * U + 6 + PLINTH;
const RAIL = 12; /* from the cabinet edge to a faceplate */
const FACE_W = CAB_W - 2 * RAIL - 8;
const W = RACKS * CAB_W + (RACKS - 1) * GAP;
const H = LABEL_H + CAB_H;

/* Seeded PRNG (mulberry32), so the racks are filled the same way on every render. */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Unit = { at: number; size: 1 | 2; kind: "switch" | "server" | "storage" | "blank"; glow: number; twinkle?: number };

/* Each rack: its switch on top, then a seeded mix down to the 42nd unit. */
const FILL: Unit[][] = (() => {
  const r = seeded(1407);
  return Array.from({ length: RACKS }, () => {
    const units: Unit[] = [{ at: 0, size: 1, kind: "switch", glow: 0.95 }];
    let at = 1;
    while (at < UNITS) {
      const roll = r();
      const size: 1 | 2 = at === UNITS - 1 ? 1 : roll < 0.45 ? 1 : 2;
      const kind = roll > 0.94 ? "blank" : size === 2 ? "storage" : "server";
      const tw = r();
      units.push({ at, size, kind, glow: 0.45 + r() * 0.5, twinkle: tw < 0.12 ? 2.4 + tw * 30 : undefined });
      at += size;
    }
    return units;
  });
})();

const CSS = `
@keyframes opening-twinkle { 0%, 100% { opacity: 1; } 50% { opacity: 0.3; } }
@media (prefers-reduced-motion: reduce) { .opening-twinkle { animation: none !important; } }
`;

function Faceplate({ x, y, u, grinch }: { x: number; y: number; u: Unit; grinch: boolean }) {
  const h = u.size * U - 1.5;
  const led = grinch ? C.grinch : C.gold;
  const bits: ReactNode[] = [];
  if (u.kind === "switch") {
    for (let row = 0; row < 2; row++)
      for (let p = 0; p < 12; p++)
        bits.push(<rect key={`p${row}${p}`} x={x + 17 + p * 7.6} y={y + 2.4 + row * 4.4} width={5.4} height={3.4} rx={0.6} fill="#000" opacity={0.55} />);
  } else if (u.kind === "storage") {
    for (let b = 0; b < 4; b++)
      bits.push(<rect key={`b${b}`} x={x + 17 + b * 15} y={y + 3} width={12.5} height={h - 6} rx={1} fill="rgba(255,255,255,0.03)" stroke="rgba(255,255,255,0.07)" strokeWidth={0.6} />);
  }
  const vents = u.kind === "switch" || u.kind === "blank" ? 0 : u.kind === "storage" ? FACE_W - 86 : FACE_W * 0.5;
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={FACE_W}
        height={h}
        rx={1.4}
        fill={u.kind === "blank" ? "rgba(255,255,255,0.012)" : "rgba(255,255,255,0.05)"}
        stroke={u.kind === "blank" ? "rgba(255,255,255,0.035)" : "rgba(255,255,255,0.075)"}
        strokeWidth={0.75}
      />
      {bits}
      {vents > 0 && <rect x={x + FACE_W - vents - 4} y={y} width={vents} height={h} fill="url(#opening-vent)" />}
      {u.kind !== "blank" && (
        <g opacity={grinch ? 1 : u.glow}>
          <g className={u.twinkle && !grinch ? "opening-twinkle" : undefined} style={u.twinkle && !grinch ? { animation: `opening-twinkle ${u.twinkle}s ease-in-out ${-u.twinkle / 2}s infinite` } : undefined}>
            <circle cx={x + 7.5} cy={y + U / 2 - 0.75} r={4.6} fill={led} opacity={0.16} />
            <circle cx={x + 7.5} cy={y + U / 2 - 0.75} r={1.9} fill={led} />
          </g>
        </g>
      )}
    </g>
  );
}

function Cabinet({ i }: { i: number }) {
  const x = i * (CAB_W + GAP);
  const y = LABEL_H;
  const rack = i + 1;
  return (
    <g style={{ animation: `deck-rise 560ms cubic-bezier(.2,.8,.2,1) ${200 + i * 60}ms both` }}>
      <text x={x + CAB_W / 2} y={16} textAnchor="middle" className="font-mono" fontSize={16} fill="rgba(255,255,255,0.38)">
        R{rack}
      </text>
      {/* The frame: translucent, darker at the edges and toward the floor. */}
      <rect x={x} y={y} width={CAB_W} height={CAB_H} rx={5} fill="url(#opening-cab)" stroke="rgba(255,255,255,0.1)" strokeWidth={1} />
      <rect x={x} y={y} width={CAB_W} height={CAB_H} rx={5} fill="url(#opening-shade)" />
      {/* Top cap, perforated; rails with their holes; the plinth. */}
      <rect x={x + 8} y={y + 6} width={CAB_W - 16} height={CAP - 12} rx={2} fill="url(#opening-perf)" />
      <rect x={x + 5} y={y + CAP} width={5} height={UNITS * U} fill="url(#opening-rail)" />
      <rect x={x + CAB_W - 10} y={y + CAP} width={5} height={UNITS * U} fill="url(#opening-rail)" />
      <rect x={x + 4} y={y + CAB_H - PLINTH} width={CAB_W - 8} height={PLINTH - 4} rx={2} fill="rgba(0,0,0,0.45)" stroke="rgba(255,255,255,0.05)" strokeWidth={0.75} />
      {FILL[i].map((u) => (
        <Faceplate key={u.at} x={x + RAIL + 4} y={y + CAP + u.at * U} u={u} grinch={rack === GRINCH_RACK && u.kind === "switch"} />
      ))}
    </g>
  );
}

function Racks() {
  return (
    <svg aria-hidden width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="block overflow-visible">
      <defs>
        <linearGradient id="opening-cab" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#060607" stopOpacity="0.94" />
          <stop offset="0.14" stopColor="#111113" stopOpacity="0.72" />
          <stop offset="0.5" stopColor="#151517" stopOpacity="0.52" />
          <stop offset="0.86" stopColor="#111113" stopOpacity="0.72" />
          <stop offset="1" stopColor="#060607" stopOpacity="0.94" />
        </linearGradient>
        <linearGradient id="opening-shade" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#000" stopOpacity="0.15" />
          <stop offset="0.2" stopColor="#000" stopOpacity="0" />
          <stop offset="0.75" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.4" />
        </linearGradient>
        {/* Vent slits, one row per unit (units start on multiples of U). */}
        <pattern id="opening-vent" y={(LABEL_H + CAP) % U} width={3.6} height={U} patternUnits="userSpaceOnUse">
          <rect x={0.6} y={3.5} width={1.3} height={U - 8} rx={0.5} fill="#000" opacity={0.6} />
        </pattern>
        <pattern id="opening-perf" width={5} height={4} patternUnits="userSpaceOnUse">
          <circle cx={2.5} cy={2} r={0.9} fill="#000" opacity={0.6} />
        </pattern>
        <pattern id="opening-rail" width={5} height={U / 3} patternUnits="userSpaceOnUse">
          <rect width={5} height={U / 3} fill="rgba(255,255,255,0.05)" />
          <rect x={1.5} y={1.2} width={2} height={1.8} fill="#000" opacity={0.7} />
        </pattern>
      </defs>
      {Array.from({ length: RACKS }, (_, i) => (
        <Cabinet key={i} i={i} />
      ))}
    </svg>
  );
}

function Grinch() {
  return (
    <Slide>
      <style>{CSS}</style>
      <In>
        <Title>Where&apos;s the Grinch?</Title>
      </In>
      <div className="my-auto flex justify-center pt-6">
        <Racks />
      </div>
    </Slide>
  );
}

export const grinchSlide: SlideDef = {
  id: "grinch",
  state: "hunt",
  chapter: "problem",
  title: "A Grinch is hiding",
  tone: "dark",
  seconds: 7,
  notes: "At that very moment, somewhere in your network, a Grinch is hiding. But how do you find him?",
  render: () => <Grinch />,
};
