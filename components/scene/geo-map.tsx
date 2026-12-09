"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CITY_LL, CZ_OUTLINE, MAP_H, MAP_W, pretty, project } from "@/lib/geo";
import { useInspect, worst, type Inspect, type Tone } from "@/lib/inspect";
import { layoutFor, network, unitInfo, type Cab } from "@/lib/site-layouts";
import { useScenario, type SiteId } from "@/lib/store";

// Flat map of Czechia for the wide-area sites (Stores, Logistics): one marker per city, WAN lines to the
// Prague data centres, colour = worst status in that city. Hover shows details, click pins and zooms in.

const TONE_FILL: Record<Tone, string> = { ok: "#2bd98a", warn: "#ff8a3d", alert: "#ff3b5c", grinch: "#a3e635" };
const PRAGUE = project(CITY_LL.PRAHA);

type Place = { id: string; city: string; x: number; y: number; cabs: Cab[]; tone: Tone; info: Inspect };

function places(site: SiteId, phase: ReturnType<typeof useScenario.getState>["phase"], grinch: string | null): Place[] {
  const layout = layoutFor(site);
  const bySite = new Map(network().sites.map((s) => [s.siteName, s]));
  const groups = new Map<string, Cab[]>();
  for (const c of layout.cabs) {
    const city = bySite.get(c.id)?.city ?? "PRAHA";
    groups.set(city, [...(groups.get(city) ?? []), c]);
  }
  return [...groups].flatMap(([city, cabs]) => {
    const ll = CITY_LL[city];
    if (!ll) return [];
    const [x, y] = project(ll);
    const units = cabs.map((c) => ({ c, u: unitInfo(layout, c, 0, phase, grinch) }));
    const tone = worst(units.map((x) => x.u.status.tone));
    const devices = cabs.reduce((a, c) => a + c.hosts.length, 0);
    const warehouse = site === "logistics";
    const hyper = cabs.filter((c) => c.sub.startsWith("Hyper")).length;
    const bad = units.filter((x) => x.u.status.tone !== "ok");
    const info: Inspect = warehouse
      ? { ...units[0].u, eyebrow: `Distribution centre · ${pretty(city)}` }
      : {
          eyebrow: `Stores · ${pretty(city)}`,
          title: pretty(city),
          status: bad.length ? { label: bad[0].u.status.label, tone } : { label: "All healthy", tone: "ok" },
          rows: [
            ["Stores", `${cabs.length}${hyper ? ` · ${hyper} hypermarket${hyper > 1 ? "s" : ""}` : ""}`],
            ["Devices", String(devices)],
            ["WAN", "SD-WAN to Prague-1 + Prague-2"],
          ],
          itemsLabel: "Stores",
          items: units
            .map(({ c, u }) => ({ title: c.label, sub: u.status.tone === "ok" ? (c.sub.split(" · ")[0] ?? "") : u.status.label, tone: u.status.tone }))
            .sort((a, b) => (a.tone === b.tone ? a.title.localeCompare(b.title) : a.tone === "ok" ? 1 : -1)),
        };
    return [{ id: city, city, x, y, cabs, tone, info }];
  });
}

export default function GeoMap({ site }: { site: SiteId }) {
  const phase = useScenario((s) => s.phase);
  const grinch = useScenario((s) => s.grinch);
  const { hoverId, pinnedId, setHover, setPinned } = useInspect();
  const pts = useMemo(() => places(site, phase, grinch), [site, phase, grinch]);
  const context = useMemo(() => (site === "logistics" ? places("stores", phase, grinch) : []), [site, phase, grinch]);
  const warehouse = site === "logistics";

  // Zoom + pan in map units.
  const [view, setView] = useState({ k: 1, x: 0, y: 0 });
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ x: number; y: number; vx: number; vy: number; moved: boolean } | null>(null);
  const [dragging, setDragging] = useState(false);

  // Mounted fresh per site and per "Reset view" (see SceneMount key), so only the pin needs clearing.
  useEffect(() => setPinned(null), [setPinned]);
  useEffect(() => () => setHover(null), [setHover]);

  // Screen -> SVG user units (s = pixels per unit).
  const toMap = (clientX: number, clientY: number) => {
    const m = svg.current!.getScreenCTM()!;
    const p = new DOMPoint(clientX, clientY).matrixTransform(m.inverse());
    return { mx: p.x, my: p.y, s: m.a };
  };

  const onWheel = (e: React.WheelEvent) => {
    const { mx, my } = toMap(e.clientX, e.clientY);
    setView((v) => {
      const k = Math.min(6, Math.max(1, v.k * (e.deltaY < 0 ? 1.15 : 1 / 1.15)));
      // keep the point under the cursor fixed
      const px = (mx - v.x) / v.k;
      const py = (my - v.y) / v.k;
      return k === 1 ? { k: 1, x: 0, y: 0 } : { k, x: mx - px * k, y: my - py * k };
    });
  };
  const onDown = (e: React.PointerEvent) => {
    drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false };
    setDragging(true);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || view.k === 1) return;
    const { s } = toMap(e.clientX, e.clientY);
    const dx = (e.clientX - d.x) / s;
    const dy = (e.clientY - d.y) / s;
    if (Math.abs(dx) + Math.abs(dy) > 2) d.moved = true;
    setView((v) => ({ ...v, x: d.vx + dx, y: d.vy + dy }));
  };
  const onUp = () => {
    setDragging(false);
    setTimeout(() => (drag.current = null), 0);
  };

  const focus = (p: Place) => {
    if (drag.current?.moved) return;
    if (pinnedId === p.id) {
      setPinned(null);
      setView({ k: 1, x: 0, y: 0 });
      return;
    }
    setPinned(p.info, p.id);
    setHover(null);
    const k = 2.6;
    setView({ k, x: MAP_W / 2 - p.x * k, y: MAP_H / 2 - p.y * k });
  };

  const r = (p: Place) => (warehouse ? 10 : 3.2 + Math.sqrt(p.cabs.length) * 2.4);
  const outline = CZ_OUTLINE.map(project)
    .map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`)
    .join(" ");
  const hubTone: Tone = phase === "storm" || phase === "found" ? "alert" : "ok";
  const active = hoverId ?? pinnedId;
  // Label the biggest cities, but not the ones crowding the Prague hub.
  const nearHub = (p: Place) => p.city !== "PRAHA" && Math.hypot(p.x - PRAGUE[0], p.y - PRAGUE[1]) < 45;
  const labelled = new Set(
    [...pts]
      .filter((p) => warehouse || !nearHub(p))
      .sort((a, b) => b.cabs.length - a.cabs.length)
      .slice(0, warehouse ? 6 : 12)
      .map((p) => p.id),
  );
  const inv = 1 / view.k; // keep strokes and labels the same size while zoomed

  return (
    <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_40%_40%,#10162a_0%,#070a12_70%)]">
      {/* keep the map clear of the title (top), control bar (bottom) and side panel (right) */}
      <div className="absolute bottom-20 left-6 right-[360px] top-28">
      <svg
        ref={svg}
        className="h-full w-full cursor-grab select-none overflow-visible active:cursor-grabbing"
        viewBox={`-40 -40 ${MAP_W + 80} ${MAP_H + 80}`}
        preserveAspectRatio="xMidYMid meet"
        onWheel={onWheel}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerLeave={onUp}
      >
        <defs>
          <pattern id="dots" width="9" height="9" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="0.9" fill="#2a3452" />
          </pattern>
          <clipPath id="cz">
            <path d={outline} />
          </clipPath>
          <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" />
          </filter>
        </defs>
        <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`} style={{ transition: dragging ? undefined : "transform 450ms cubic-bezier(.2,.8,.2,1)" }}>
          <path d={outline} fill="#0f1524" stroke="#34416a" strokeWidth={1.4 * inv} />
          <rect x={0} y={0} width={MAP_W} height={MAP_H} fill="url(#dots)" clipPath="url(#cz)" opacity={0.8} />

          {/* background stores on the logistics map, for context */}
          {context.map((p) => (
            <circle key={`ctx-${p.id}`} cx={p.x} cy={p.y} r={1.6 * inv + 0.6} fill="#56658f" opacity={0.35} />
          ))}

          {/* WAN lines to the Prague data centres */}
          {pts.map((p) => {
            const lit = active === p.id;
            const mx = (p.x + PRAGUE[0]) / 2;
            const my = (p.y + PRAGUE[1]) / 2 - Math.hypot(p.x - PRAGUE[0], p.y - PRAGUE[1]) * 0.18;
            return (
              <path
                key={`wan-${p.id}`}
                d={`M${p.x} ${p.y} Q${mx} ${my} ${PRAGUE[0]} ${PRAGUE[1]}`}
                fill="none"
                stroke={lit ? "#a9bcff" : p.tone !== "ok" ? TONE_FILL[p.tone] : "#56658f"}
                strokeWidth={(lit ? 1.8 : 0.9) * inv}
                strokeDasharray={`${4 * inv} ${3 * inv}`}
                opacity={lit ? 1 : p.tone !== "ok" ? 0.7 : active ? 0.08 : 0.22}
              >
                {(lit || p.tone !== "ok") && <animate attributeName="stroke-dashoffset" from={14 * inv} to="0" dur="0.8s" repeatCount="indefinite" />}
              </path>
            );
          })}

          {/* Prague hub: both data centres + HQ */}
          <g transform={`translate(${PRAGUE[0]} ${PRAGUE[1]}) scale(${inv})`}>
            <circle r={18} fill={TONE_FILL[hubTone]} opacity={0.18} filter="url(#glow)">
              {hubTone === "alert" && <animate attributeName="opacity" values="0.1;0.45;0.1" dur="1.2s" repeatCount="indefinite" />}
            </circle>
            <rect x={-7} y={-7} width={14} height={14} rx={2} transform="rotate(45)" fill="#0b0d14" stroke={TONE_FILL[hubTone]} strokeWidth={2} />
            <text
              y={-34}
              textAnchor="middle"
              className="fill-white font-mono"
              fontSize={9.5}
              letterSpacing={1}
              style={{ paintOrder: "stroke", stroke: "#070a12", strokeWidth: 3 }}
            >
              PRAGUE-1 · PRAGUE-2 · HQ
            </text>
          </g>

          {/* cities */}
          {pts.map((p) => {
            const rad = r(p);
            const on = active === p.id;
            const fill = TONE_FILL[p.tone];
            return (
              <g
                key={p.id}
                transform={`translate(${p.x} ${p.y}) scale(${inv})`}
                className="cursor-pointer"
                onPointerEnter={() => setHover(p.info, p.id)}
                onPointerLeave={() => setHover(null)}
                onClick={() => focus(p)}
              >
                {p.tone !== "ok" && (
                  <circle r={rad + 6} fill={fill} opacity={0.25}>
                    <animate attributeName="r" values={`${rad + 2};${rad + 12};${rad + 2}`} dur="1.6s" repeatCount="indefinite" />
                    <animate attributeName="opacity" values="0.4;0;0.4" dur="1.6s" repeatCount="indefinite" />
                  </circle>
                )}
                {warehouse ? (
                  <rect x={-rad} y={-rad * 0.7} width={rad * 2} height={rad * 1.4} rx={2.5} fill={fill} fillOpacity={on ? 0.45 : 0.22} stroke={on ? "#fff" : fill} strokeWidth={on ? 2 : 1.4} />
                ) : (
                  <circle r={rad} fill={fill} fillOpacity={on ? 0.45 : 0.2} stroke={on ? "#fff" : fill} strokeWidth={on ? 2 : 1.2} />
                )}
                {!warehouse && p.cabs.length >= 3 && (
                  <text textAnchor="middle" dy="0.35em" className="pointer-events-none fill-white font-mono" fontSize={rad > 10 ? 10 : 8} fontWeight={600}>
                    {p.cabs.length}
                  </text>
                )}
                {(labelled.has(p.id) || on || (view.k > 2.2 && !nearHub(p))) && (
                  <text
                    x={rad + 5}
                    dy="0.35em"
                    className="pointer-events-none fill-white/70 font-mono"
                    fontSize={on ? 11 : 9.5}
                    letterSpacing={0.6}
                    style={{ paintOrder: "stroke", stroke: "#070a12", strokeWidth: 3 }}
                  >
                    {warehouse ? `LOG ${pretty(p.city)}` : pretty(p.city)}
                  </text>
                )}
              </g>
            );
          })}
        </g>
      </svg>
      </div>

      {/* legend */}
      <div className="pointer-events-none absolute bottom-24 right-[372px] flex items-center gap-3 rounded-full border border-white/10 bg-black/55 px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-white/50 backdrop-blur">
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-ok" /> healthy
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-orange-400" /> degraded
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2 rotate-45 border border-white/60" /> data centres
        </span>
        {!warehouse && <span>size = stores</span>}
      </div>
    </div>
  );
}
