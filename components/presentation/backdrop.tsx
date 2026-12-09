"use client";

import { useEffect, useRef } from "react";
import { C } from "./parts";
import type { LedState } from "./types";

/* The deck's living backdrop: the night data center from the app, as a film still. A low camera
   stands in the cold aisle of Prague-1 looking down it: two rows of rack cabinets recede into the
   haze on either side (metal frames, perforated doors, 42U of 1U, 2U and 4U servers with vent
   slits and a status LED on each unit), raised-floor tiles with perforated vents underfoot, cable
   trays and a light strip overhead, a cold light at the far end. The camera breathes and sways
   very slowly.

   The status LEDs tell the story's state (parts.tsx LED); a few blue-white activity LEDs flicker
   in every state:
     calm   warm gold, twinkling slowly, like fairy lights
     storm  cranberry, nearly all of them, a faint shared pulse and some blinking
     hunt   red and dimmer, a slow scan travelling down the hall (Rudolph searching)
     found  everything dims to calm gold, one rack on the right glows lime (SW-14)
     fixed  a green wave rolls down the hall, then steady evergreen
   A change travels down the hall as a wave (near racks first), each LED crossfading in about
   half a second.

   It is atmosphere, never a picture: low contrast, and masked out toward the top left and the
   centre left, where the headlines sit.

   Cost: everything that does not change (the hall) is drawn once per resize into an offscreen
   canvas, with every LED's place worked out then too. A frame is one image plus the LEDs, at
   most 30 a second, stopped while the page is hidden or `paused` (the last frame stays); one
   still frame for prefers-reduced-motion. Layout is deterministic: every rack, unit and LED
   comes from a seeded hash of its place. */

/* The hall, in metres. The camera stands in the aisle, between the two rows. */
const HALF = 1.05; // the aisle's half width: where the rack fronts stand
const RACK_H = 2.1;
const RACK_W = 0.6;
const PITCH = 0.62; // one cabinet along the row, with its gap
const U = 0.0445; // one rack unit
const UNITS_V0 = 0.1; // the bottom of the 42U space
const POST = 0.035; // the cabinet's frame posts
const CAM_X = -0.2; // a little toward the left row, so the hall is not a mirror
const CAM_Y = 1.42;
const CEIL = 3.05;
const Z_NEAR = 1.0;
const Z_FAR = 46;
const LED_FAR = 30; // LEDs further than this are lost in the haze
const GRINCH_Z = 7.5; // the lime rack, on the right, about here

/* Colours as indices: the four state colours, then the activity LEDs. */
const COLORS = [C.gold, C.red, C.grinch, C.green, "#cfe0ff"];
const GOLD = 0;
const RED = 1;
const LIME = 2;
const GREEN = 3;
const ACT = 4;

/* Alpha levels the small LEDs are batched into, one fill per colour and level. Squared, so the
   faint end keeps its steps. */
const LEVELS = 12;
const FRAME_MS = 1000 / 30;

const WAVE_MS: Record<LedState, number> = { calm: 1100, storm: 700, hunt: 900, found: 900, fixed: 1700 };
const FADE_MS = 520;

type Story = { from: LedState; to: LedState; at: number };
type Hooks = { redraw: () => void; pause: (paused: boolean) => void };

/* A seeded hash to 0..1, from three integers. */
function rnd(a: number, b: number, c: number) {
  let h = Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca77) ^ Math.imul(c | 0, 0xc2b2ae3d);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/* A soft round light, drawn once per colour and stamped for glows. */
function sprite(color: string, size = 64) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  if (!g) return c;
  const r = size / 2;
  const grad = g.createRadialGradient(r, r, 0, r, r, r);
  grad.addColorStop(0, color);
  grad.addColorStop(0.22, `${color}bb`);
  grad.addColorStop(0.55, `${color}33`);
  grad.addColorStop(1, `${color}00`);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

/* A tile of door perforation: one dark hole on a 4px grid. */
function meshPattern(g: CanvasRenderingContext2D) {
  const c = document.createElement("canvas");
  c.width = c.height = 4;
  const m = c.getContext("2d");
  if (!m) return null;
  m.fillStyle = "rgba(0,0,0,0.85)";
  m.fillRect(1, 1, 2, 2);
  return g.createPattern(c, "repeat");
}

/* The view: where the vanishing point sits and how wide the lens is, for a canvas W x H. */
type View = { W: number; H: number; f: number; cx: number; cy: number };
const view = (W: number, H: number): View => ({ W, H, f: H * 1.45, cx: W * 0.64, cy: H * 0.6 });
const px = (v: View, x: number, z: number) => v.cx + ((x - CAM_X) * v.f) / z;
const py = (v: View, y: number, z: number) => v.cy - ((y - CAM_Y) * v.f) / z;
const fog = (z: number) => Math.pow(Math.max(0, Math.min(1, 1 - (z - 3) / 36)), 1.1);

/* Every LED, by index into flat arrays: place and size on the canvas, depth, haze, its seeds
   (brightness, phase, speed, lit threshold, blink), whether it is an activity LED and whether
   it is on the Grinch's rack. */
type Leds = {
  n: number;
  x: Float32Array;
  y: Float32Array;
  size: Float32Array;
  z: Float32Array;
  fog: Float32Array;
  seed: Float32Array;
  act: Uint8Array;
  grinch: Uint8Array;
  /* The Grinch's rack: the centre and size of its glow, and its front as four corners. */
  halo: { x: number; y: number; r: number; face: number[] } | null;
};
const PER_LED = 12;

/* The units in one cabinet, bottom up: [first U, height in U, kind] where kind 0 is a server, 1
   a storage shelf (drive bays), 2 a blank panel. Some cabinets are not full at the top. */
function units(side: number, k: number): [number, number, number][] {
  const list: [number, number, number][] = [];
  const top = 42 - (rnd(side, k, 900) < 0.35 ? Math.floor(rnd(side, k, 901) * 10) : 0);
  let u = 0;
  let i = 0;
  while (u < top) {
    const r = rnd(side, k, i++);
    const h = r < 0.42 ? 1 : r < 0.72 ? 2 : r < 0.82 ? 4 : r < 0.92 ? 1 : 2;
    const kind = r < 0.72 ? 0 : r < 0.82 ? 1 : 2;
    if (u + h > top) break;
    list.push([u, h, kind]);
    u += h;
  }
  if (u < 42) list.push([u, 42 - u, 2]);
  return list;
}

/* Draws the hall once into `g` (W x H in CSS pixels) and returns every LED's place. */
function buildHall(g: CanvasRenderingContext2D, v: View, mesh: CanvasPattern | null): Leds {
  const { W, H } = v;
  g.clearRect(0, 0, W, H);
  g.lineCap = "round";

  /* The cold light at the far end, and the haze it makes. */
  const far = g.createRadialGradient(v.cx, v.cy, 0, v.cx, v.cy, H * 0.55);
  far.addColorStop(0, "rgba(205,220,245,0.10)");
  far.addColorStop(0.25, "rgba(160,180,210,0.04)");
  far.addColorStop(1, "rgba(160,180,210,0)");
  g.fillStyle = far;
  g.fillRect(0, 0, W, H);

  /* ---- The ceiling: light panels down the middle, cable trays over each row. ---- */
  for (let z = 2.2; z < Z_FAR; z += 2.4) {
    const a = fog(z);
    const z2 = z + 1.2;
    const panel = (w: number, alpha: number) => {
      g.fillStyle = `rgba(215,228,250,${alpha * a})`;
      g.beginPath();
      g.moveTo(px(v, -w, z), py(v, CEIL - 0.02, z));
      g.lineTo(px(v, w, z), py(v, CEIL - 0.02, z));
      g.lineTo(px(v, w, z2), py(v, CEIL - 0.02, z2));
      g.lineTo(px(v, -w, z2), py(v, CEIL - 0.02, z2));
      g.fill();
    };
    panel(0.32, 0.018);
    panel(0.08, 0.1);
  }

  for (const side of [-1, 1]) {
    const x0 = side * 0.72;
    const x1 = side * 1.0;
    const ty = 2.55;
    /* The tray's underside, then its rims and the cable bundles running in it. */
    for (let z = Z_NEAR; z < Z_FAR; z += 0.5) {
      const z2 = z + 0.5;
      g.fillStyle = `rgba(255,255,255,${0.025 * fog(z)})`;
      g.beginPath();
      g.moveTo(px(v, x0, z), py(v, ty, z));
      g.lineTo(px(v, x1, z), py(v, ty, z));
      g.lineTo(px(v, x1, z2), py(v, ty, z2));
      g.lineTo(px(v, x0, z2), py(v, ty, z2));
      g.fill();
    }
    g.lineWidth = 1;
    for (const [x, y, a] of [
      [x0, ty, 0.09],
      [x0, ty + 0.1, 0.06],
      [x1, ty, 0.05],
      [side * 0.8, ty + 0.05, 0.05],
      [side * 0.86, ty + 0.06, 0.04],
      [side * 0.92, ty + 0.045, 0.045],
    ] as const) {
      g.strokeStyle = `rgba(200,210,225,${a})`;
      g.beginPath();
      g.moveTo(px(v, x, Z_NEAR), py(v, y, Z_NEAR));
      g.lineTo(px(v, x, Z_FAR), py(v, y, Z_FAR));
      g.stroke();
    }
    /* Hangers up to the ceiling. */
    g.beginPath();
    for (let z = 1.8; z < 24; z += 1.2) {
      for (const x of [x0, x1]) {
        g.moveTo(px(v, x, z), py(v, ty + 0.1, z));
        g.lineTo(px(v, x, z), py(v, CEIL, z));
      }
    }
    g.strokeStyle = "rgba(200,210,225,0.04)";
    g.stroke();
  }

  /* ---- The raised floor: 600mm tiles, a perforated vent tile every other one down the middle. ---- */
  const tile = 0.6;
  const seams = [-HALF, -0.9, -0.3, 0.3, 0.9, HALF];
  for (let zi = 0; zi * tile + Z_NEAR < 30; zi++) {
    const z = Z_NEAR + zi * tile;
    const z2 = z + tile;
    const a = fog(z);
    if (zi % 2 === 0) {
      /* The vent tile's holes, in perspective, while they are big enough to see. */
      const holes = 9;
      const step = 0.52 / (holes - 1);
      const r = (0.012 * v.f) / z;
      if (r > 0.5) {
        g.fillStyle = `rgba(150,170,200,${0.06 * a})`;
        g.beginPath();
        for (let i = 0; i < holes; i++)
          for (let j = 0; j < holes; j++) {
            const hz = z + 0.04 + j * step;
            g.rect(px(v, -0.26 + i * step, hz) - r / 2, py(v, 0, hz) - r / 4, r, r / 2);
          }
        g.fill();
      }
    }
    g.strokeStyle = `rgba(255,255,255,${0.045 * a})`;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(px(v, -HALF, z2), py(v, 0, z2));
    g.lineTo(px(v, HALF, z2), py(v, 0, z2));
    for (const x of seams) {
      g.moveTo(px(v, x, z), py(v, 0, z));
      g.lineTo(px(v, x, z2), py(v, 0, z2));
    }
    g.stroke();
  }
  /* The cold light on the floor: a long soft streak toward the far end. */
  const sheen = g.createLinearGradient(0, H, 0, v.cy);
  sheen.addColorStop(0, "rgba(190,205,235,0)");
  sheen.addColorStop(1, "rgba(190,205,235,0.05)");
  g.fillStyle = sheen;
  g.beginPath();
  g.moveTo(px(v, -0.5, Z_NEAR), H);
  g.lineTo(px(v, 0.5, Z_NEAR), H);
  g.lineTo(v.cx, v.cy);
  g.fill();

  /* ---- The two rows of cabinets, far to near. ---- */
  const list: number[] = [];
  let halo: Leds["halo"] = null;

  for (const side of [-1, 1]) {
    const xw = side * HALF;
    const offset = side === 1 ? 0.24 : 0;
    const kMax = Math.floor((Z_FAR - Z_NEAR - offset) / PITCH);
    const grinchK = Math.round((GRINCH_Z - Z_NEAR - offset) / PITCH);
    for (let k = kMax; k >= 0; k--) {
      const z0 = Z_NEAR + offset + k * PITCH;
      const xa = px(v, xw, z0);
      const xb = px(v, xw, z0 + RACK_W);
      if ((xa < -60 && xb < -60) || (xa > W + 60 && xb > W + 60)) continue;
      const a = fog(z0 + RACK_W / 2);
      if (a <= 0.01) continue;
      const faceW = Math.abs(xb - xa);
      const unitPx = (U * v.f) / z0;
      const grinch = side === 1 && k === grinchK;

      /* A point on this cabinet's front, u along the row and y up, on the canvas. */
      const P = (u: number, y: number): [number, number] => [px(v, xw, z0 + u), py(v, y, z0 + u)];
      const quad = (path: CanvasRenderingContext2D | Path2D, u0: number, v0: number, u1: number, v1: number) => {
        const p0 = P(u0, v0);
        const p1 = P(u1, v0);
        const p2 = P(u1, v1);
        const p3 = P(u0, v1);
        path.moveTo(p0[0], p0[1]);
        path.lineTo(p1[0], p1[1]);
        path.lineTo(p2[0], p2[1]);
        path.lineTo(p3[0], p3[1]);
        path.closePath();
      };
      const seg = (path: Path2D, u0: number, v0: number, u1: number, v1: number) => {
        const p0 = P(u0, v0);
        const p1 = P(u1, v1);
        path.moveTo(p0[0], p0[1]);
        path.lineTo(p1[0], p1[1]);
      };

      /* The cabinet: a dark metal body, its frame a little lighter, the edges catching light. */
      g.fillStyle = `rgba(28,30,35,${0.85 * a})`;
      g.beginPath();
      quad(g, 0, 0, RACK_W, RACK_H);
      g.fill();
      g.fillStyle = `rgba(255,255,255,${0.035 * a})`;
      g.beginPath();
      quad(g, 0, 0, POST, RACK_H);
      quad(g, RACK_W - POST, 0, RACK_W, RACK_H);
      quad(g, POST, RACK_H - 0.12, RACK_W - POST, RACK_H);
      quad(g, POST, 0, RACK_W - POST, UNITS_V0);
      g.fill();
      const edges = new Path2D();
      seg(edges, 0, 0, 0, RACK_H);
      seg(edges, 0, RACK_H, RACK_W, RACK_H);
      g.strokeStyle = `rgba(255,255,255,${0.07 * a})`;
      g.lineWidth = 1;
      g.stroke(edges);

      /* The units: faceplates with thin seams between them, then vents, drive bays and handles. */
      const plates = new Path2D();
      const blanks = new Path2D();
      const marks = new Path2D();
      for (const [u0, h, kind] of units(side, k)) {
        const v0 = UNITS_V0 + u0 * U + 0.0025;
        const v1 = UNITS_V0 + (u0 + h) * U - 0.0025;
        quad(kind === 2 ? blanks : plates, POST + 0.004, v0, RACK_W - POST - 0.004, v1);

        if (kind !== 2 && unitPx > 2.2 && faceW > 6) {
          const slits = Math.min(4, h * 2);
          for (let s = 0; s < slits; s++) {
            const vs = v0 + ((s + 1) * (v1 - v0)) / (slits + 1);
            seg(marks, 0.36, vs, 0.52, vs);
          }
          if (kind === 1) for (let d = 0; d < 6; d++) seg(marks, 0.13 + d * 0.035, v0 + 0.006, 0.13 + d * 0.035, v1 - 0.006);
          const vm = (v0 + v1) / 2;
          seg(marks, 0.1, vm - 0.006, 0.1, vm + 0.006);
        }

        /* Its status LED, at the same place on every unit, and an activity LED beside some. */
        if (kind !== 2 && z0 < LED_FAR) {
          const lv = v0 + Math.min(U, v1 - v0) * 0.5;
          const zl = z0 + 0.058;
          const row = side * 1000 + k;
          list.push(px(v, xw, zl), py(v, lv, zl), (0.011 * v.f) / zl, zl, fog(zl));
          list.push(0.5 + 0.5 * rnd(row, u0, 11), rnd(row, u0, 12) * 6.283, 0.35 + 0.85 * rnd(row, u0, 13), rnd(row, u0, 14), rnd(row, u0, 15));
          list.push(0, grinch ? 1 : 0);
          if (rnd(row, u0, 16) < 0.45) {
            const za = z0 + 0.074;
            list.push(px(v, xw, za), py(v, lv, za), (0.006 * v.f) / za, za, fog(za));
            list.push(0.6, rnd(row, u0, 17) * 6.283, 1.5 + 4 * rnd(row, u0, 18), rnd(row, u0, 19), 0);
            list.push(1, grinch ? 1 : 0);
          }
        }
      }
      g.fillStyle = `rgba(255,255,255,${0.038 * a})`;
      g.fill(plates);
      g.fillStyle = `rgba(255,255,255,${0.018 * a})`;
      g.fill(blanks);
      g.strokeStyle = `rgba(0,0,0,${0.5 * a})`;
      g.lineWidth = 1;
      g.stroke(plates);
      g.stroke(marks);

      /* The perforated door over it all: a fine mesh, where the cabinet is big enough to show it. */
      if (mesh && faceW > 10) {
        g.save();
        g.globalAlpha = 0.5 * a;
        g.fillStyle = mesh;
        g.beginPath();
        quad(g, POST, UNITS_V0, RACK_W - POST, RACK_H - 0.12);
        g.fill();
        g.restore();
      }

      if (grinch) {
        const zm = z0 + RACK_W / 2;
        const face = [P(0, 0), P(RACK_W, 0), P(RACK_W, RACK_H), P(0, RACK_H)].flat();
        halo = { x: px(v, xw, zm), y: py(v, RACK_H * 0.5, zm), r: ((RACK_H * v.f) / zm) * 1.25, face };
      }
    }
  }

  const n = list.length / PER_LED;
  const leds: Leds = {
    n,
    x: new Float32Array(n),
    y: new Float32Array(n),
    size: new Float32Array(n),
    z: new Float32Array(n),
    fog: new Float32Array(n),
    seed: new Float32Array(n * 5),
    act: new Uint8Array(n),
    grinch: new Uint8Array(n),
    halo,
  };
  for (let i = 0; i < n; i++) {
    const o = i * PER_LED;
    leds.x[i] = list[o];
    leds.y[i] = list[o + 1];
    leds.size[i] = list[o + 2];
    leds.z[i] = list[o + 3];
    leds.fog[i] = list[o + 4];
    for (let s = 0; s < 5; s++) leds.seed[i * 5 + s] = list[o + 5 + s];
    leds.act[i] = list[o + 10];
    leds.grinch[i] = list[o + 11];
  }
  return leds;
}

/* Runs the backdrop on a canvas until the returned stop is called. */
function run(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, story: { current: Story }, hooks: Hooks, startPaused: boolean) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const sprites = COLORS.map((c) => sprite(c));
  const snowSprite = sprite("#ffffff", 32);
  const buckets: number[][] = Array.from({ length: COLORS.length * LEVELS }, () => []);
  const glows: number[][] = COLORS.map(() => []);
  const hall = document.createElement("canvas");
  const hg = hall.getContext("2d");
  if (!hg) return () => {};
  const mesh = meshPattern(hg);

  let dpr = 1;
  let v = view(1, 1);
  let leds: Leds | null = null;
  let paused = startPaused;
  const t0 = performance.now();

  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const W = Math.max(1, canvas.clientWidth);
    const H = Math.max(1, canvas.clientHeight);
    canvas.width = hall.width = Math.round(W * dpr);
    canvas.height = hall.height = Math.round(H * dpr);
    v = view(W, H);
    hg.setTransform(dpr, 0, 0, dpr, 0, 0);
    leds = buildHall(hg, v, mesh);
  };

  /* One LED's colour and brightness in a state, into `out`. */
  const out = { c: GOLD, a: 0 };
  const look = (s: LedState, i: number, L: Leds, t: number, sweep: number, pulse: number) => {
    const o = i * 5;
    const base = L.seed[o];
    const ph = L.seed[o + 1];
    const spd = L.seed[o + 2];
    const lit = L.seed[o + 3];
    if (L.act[i]) {
      /* Activity: a quick blue-white flicker, sparse, a little busier in a storm. */
      out.c = ACT;
      out.a = Math.sin(t * spd * 2 + ph) > (s === "storm" ? 0.35 : 0.6) && Math.sin(t * spd * 5.3 + ph * 2) > 0 ? 0.5 : 0;
      return;
    }
    const tw = 0.5 + 0.5 * Math.sin(t * spd + ph);
    switch (s) {
      case "calm":
        out.c = GOLD;
        out.a = lit < 0.74 ? base * (0.32 + 0.68 * tw * tw) : 0;
        return;
      case "storm":
        out.c = RED;
        out.a = lit < 0.94 ? base * (0.5 + 0.5 * pulse) * (L.seed[o + 4] < 0.22 ? (Math.sin(t * 7 + ph * 3) > 0 ? 1 : 0.2) : 1) : 0;
        return;
      case "hunt": {
        const d = (L.z[i] - sweep) / 2.4;
        out.c = RED;
        out.a = lit < 0.88 ? base * (0.26 + 0.74 * Math.exp(-d * d)) : 0;
        return;
      }
      case "found":
        if (L.grinch[i]) {
          out.c = LIME;
          out.a = 0.8 + 0.2 * tw;
        } else {
          out.c = GOLD;
          out.a = lit < 0.66 ? base * 0.28 * (0.3 + 0.7 * tw * tw) : 0;
        }
        return;
      case "fixed":
        out.c = GREEN;
        out.a = lit < 0.8 ? base * (0.62 + 0.18 * tw) : 0;
        return;
    }
  };

  const push = (c: number, a: number, x: number, y: number, d: number) => {
    if (a < 0.012) return;
    const level = Math.min(LEVELS - 1, Math.floor(Math.sqrt(Math.min(1, a)) * LEVELS));
    buckets[c * LEVELS + level].push(x - d / 2, y - d / 2, d);
  };

  const draw = (now: number) => {
    const L = leds;
    if (!L) return;
    const { W, H } = v;
    const t = reduced ? 40 : (now - t0) / 1000;
    const s = story.current;
    const since = reduced ? 1e9 : now - s.at;
    const wave = WAVE_MS[s.to];
    const sweep = 2 + ((t / 6.5) % 1) * 24;
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.2);

    /* The camera breathes: a slow push in and out toward the far end, and a little sway. */
    const zoom = reduced ? 1 : 1 + 0.018 * (0.5 - 0.5 * Math.cos(t * 0.045));
    const dx = reduced ? 0 : 7 * Math.sin(t * 0.031);
    const dy = reduced ? 0 : 3.5 * Math.sin(t * 0.047 + 1);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom, dpr * (v.cx * (1 - zoom) + dx), dpr * (v.cy * (1 - zoom) + dy));
    ctx.drawImage(hall, 0, 0, W, H);

    for (const b of buckets) b.length = 0;
    for (const g of glows) g.length = 0;

    for (let i = 0; i < L.n; i++) {
      const z = L.z[i];
      const p = Math.max(0, Math.min(1, (since - ((z - Z_NEAR) / (LED_FAR - Z_NEAR)) * wave) / FADE_MS));
      const act = L.act[i] === 1;
      const d = Math.max(0.9, L.size[i]);
      for (let pass = 0; pass < 2; pass++) {
        /* Activity LEDs follow the new state at once; status LEDs crossfade. */
        const w = act ? (pass === 1 ? 1 : 0) : pass === 0 ? 1 - p : p;
        if (w <= 0) continue;
        look(pass === 0 ? s.from : s.to, i, L, t, sweep, pulse);
        const a = out.a * w * L.fog[i] * 0.95;
        if (a < 0.012) continue;
        push(out.c, a, L.x[i], L.y[i], d);
        if (out.c === LIME) glows[LIME].push(L.x[i], L.y[i], Math.max(14, L.size[i] * 12), a * 0.4);
        else if (z < 14) glows[out.c].push(L.x[i], L.y[i], Math.max(7, L.size[i] * 7), a * (act ? 0.1 : 0.26));
      }
    }

    for (let c = 0; c < COLORS.length; c++) {
      ctx.fillStyle = COLORS[c];
      for (let l = 0; l < LEVELS; l++) {
        const b = buckets[c * LEVELS + l];
        if (!b.length) continue;
        const lv = (l + 0.5) / LEVELS;
        ctx.globalAlpha = lv * lv;
        ctx.beginPath();
        for (let i = 0; i < b.length; i += 3) ctx.rect(b[i], b[i + 1], b[i + 2], b[i + 2]);
        ctx.fill();
      }
      const g = glows[c];
      for (let i = 0; i < g.length; i += 4) {
        ctx.globalAlpha = Math.min(1, g[i + 3]);
        const d = g[i + 2];
        ctx.drawImage(sprites[c], g[i] - d / 2, g[i + 1] - d / 2, d, d);
      }
    }

    /* The Grinch's rack, lit from inside: a lime haze around it and on the floor below. */
    if (L.halo) {
      const pg = Math.max(0, Math.min(1, (since - ((GRINCH_Z - Z_NEAR) / (LED_FAR - Z_NEAR)) * wave) / FADE_MS));
      const w = (s.to === "found" ? pg : 0) + (s.from === "found" ? 1 - pg : 0);
      if (w > 0) {
        const h = L.halo;
        ctx.globalAlpha = 0.09 * w;
        ctx.fillStyle = C.grinch;
        ctx.beginPath();
        ctx.moveTo(h.face[0], h.face[1]);
        for (let i = 2; i < 8; i += 2) ctx.lineTo(h.face[i], h.face[i + 1]);
        ctx.fill();
        ctx.globalAlpha = 0.22 * w;
        ctx.drawImage(sprites[LIME], h.x - h.r, h.y - h.r, h.r * 2, h.r * 2);
        ctx.globalAlpha = 0.06 * w;
        ctx.drawImage(sprites[LIME], h.x - h.r * 1.3, h.y + h.r * 0.5, h.r * 2.6, h.r * 1.1);
      }
    }

    /* A few slow flakes in the foreground, out of focus, outside the camera's sway. */
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (let i = 0; i < 14; i++) {
      const vel = 9 + 16 * rnd(31, i, 1);
      const size = 2.5 + 5 * rnd(31, i, 2);
      const x = rnd(31, i, 3) * W + Math.sin(t * 0.25 + i) * 14;
      const y = ((rnd(31, i, 4) * (H + 40) + t * vel) % (H + 40)) - 20;
      ctx.globalAlpha = 0.04 + 0.08 * rnd(31, i, 5);
      ctx.drawImage(snowSprite, x - size, y - size, size * 2, size * 2);
    }
    ctx.globalAlpha = 1;
  };

  let raf = 0;
  let last = 0;
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop);
    if (now - last < FRAME_MS - 1) return;
    last = now;
    draw(now);
  };
  /* Runs the loop only while it is wanted: visible, not paused, motion allowed. */
  const start = () => {
    cancelAnimationFrame(raf);
    if (reduced) draw(performance.now());
    else if (!document.hidden && !paused) raf = requestAnimationFrame(loop);
  };
  hooks.redraw = () => {
    if (reduced || paused) draw(performance.now());
  };
  hooks.pause = (p) => {
    paused = p;
    start();
  };
  const ro = new ResizeObserver(() => {
    resize();
    draw(performance.now());
  });
  resize();
  draw(performance.now());
  ro.observe(canvas);
  document.addEventListener("visibilitychange", start);
  start();
  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    document.removeEventListener("visibilitychange", start);
    hooks.redraw = () => {};
    hooks.pause = () => {};
  };
}

/* Mount once behind the stage, full window, and pass the current slide's state. `paused` stops
   the loop (the last frame stays), e.g. while the live app has the screen. */
export function Backdrop({ state, paused = false, className }: { state: LedState; paused?: boolean; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const story = useRef<Story>({ from: state, to: state, at: -1e9 });
  const hooks = useRef<Hooks>({ redraw: () => {}, pause: () => {} });
  const pausedRef = useRef(paused);

  /* A new state starts a wave from the near end of the hall. */
  useEffect(() => {
    const s = story.current;
    if (state === s.to) return;
    s.from = s.to;
    s.to = state;
    s.at = performance.now();
    hooks.current.redraw();
  }, [state]);

  useEffect(() => {
    pausedRef.current = paused;
    hooks.current.pause(paused);
  }, [paused]);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    return run(canvas, ctx, story, hooks.current, pausedRef.current);
  }, []);

  return (
    <div aria-hidden className={className ?? "pointer-events-none absolute inset-0 overflow-hidden"}>
      {/* A faint haze of the state's colour at the far end of the hall, crossfading with it. */}
      {(["calm", "storm", "hunt", "found", "fixed"] as const).map((s) => (
        <div
          key={s}
          className="absolute inset-0 transition-opacity duration-[1200ms] ease-out motion-reduce:transition-none"
          style={{ opacity: s === state ? 1 : 0, background: `radial-gradient(ellipse 46% 34% at 64% 60%, ${HAZE[s]}, transparent 70%)` }}
        />
      ))}
      <canvas
        ref={ref}
        className="absolute inset-0 size-full"
        style={{
          /* The hall lives low and to the right; it fades out toward the top left and the centre
             left, where the headlines are, and toward every edge. */
          maskImage:
            "radial-gradient(ellipse 70% 78% at 64% 64%, black 28%, transparent 100%), linear-gradient(150deg, transparent 14%, black 60%), linear-gradient(90deg, rgba(0,0,0,0.3) 5%, black 58%)",
          maskComposite: "intersect, intersect",
          opacity: 0.9,
        }}
      />
    </div>
  );
}

const HAZE: Record<LedState, string> = {
  calm: "rgba(242,193,78,0.045)",
  storm: "rgba(242,85,90,0.07)",
  hunt: "rgba(242,85,90,0.045)",
  found: "rgba(163,230,53,0.04)",
  fixed: "rgba(62,207,126,0.06)",
};
