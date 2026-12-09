"use client";

import { Edges, Grid, Html, Line, OrbitControls, QuadraticBezierLine } from "@react-three/drei";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { rngFrom } from "@/lib/ipf/rng";
import { GrinchActor } from "./grinch-actor";
import { SponsorBanner } from "./sponsor-banner";
import { rackInspect, unitInspect, useInspect } from "@/lib/inspect";
import { FLOOR_H, layoutFor, network, type Cab, type Layout } from "@/lib/site-layouts";
import { useScenario, type Floor, type Phase } from "@/lib/store";

// One building per site (data centres and HQ have two floors). Prague-1 carries the incident:
// R1/R2/R7 go red, SW-14 (rack R7, top unit) turns Grinch green, rollback sends a green wave.
// Outside: a snowy campus with decorated trees.

// Server-driven where /api/topology has data: rack heat follows racks[].status (down = red,
// slow = orange), the Grinch follows grinch.hostname/rack, blast arcs follow blastRadius[].to.
// The static maps are only the fallback until the first topology arrives.
type Hot = Record<string, "red" | "orange">;
const HOT_FALLBACK: Hot = { R1: "red", R2: "red", R7: "red", R3: "orange", R5: "orange" };
const ARC_FALLBACK = ["R1", "R2", "R3"];
type GrinchAt = { rack: string; host: string };

/** Rack heat from the server topology (current phase only), else the scripted fallback. */
function useHot(): Hot {
  const topo = useScenario((s) => s.server.topology);
  const phase = useScenario((s) => s.phase);
  return useMemo(() => {
    if (!topo || topo.phase !== phase) return HOT_FALLBACK;
    const out: Hot = {};
    for (const r of topo.racks) if (r.status !== "ok") out[r.rack] = r.status === "down" ? "red" : "orange";
    return out;
  }, [topo, phase]);
}

/** Where the Grinch sits: server grinch (hostname + rack), else SW-14 in R7. */
function useGrinchAt(): GrinchAt {
  const g = useScenario((s) => s.server.topology?.grinch ?? s.server.incident?.state.grinch ?? null);
  const rack = useScenario((s) => s.grinchRack);
  return useMemo(() => ({ rack: g?.rack ?? rack ?? "R7", host: g?.hostname ?? "SW-14" }), [g, rack]);
}

/** Unit index of `host` in a named rack (top two units are the ToRs), else the top unit. */
const unitOf = (cab: Cab, host: string) => {
  const i = cab.hosts.indexOf(host);
  return i >= 0 && i < 2 ? cab.units - 2 + i : cab.units - 1;
};

const C = {
  gold: new THREE.Color("#ffbf5a").multiplyScalar(1.3),
  warm: new THREE.Color("#ffe2a8"),
  red: new THREE.Color("#ff3b5c").multiplyScalar(2),
  orange: new THREE.Color("#ff8a3d").multiplyScalar(1.6),
  green: new THREE.Color("#2bd98a").multiplyScalar(1.8),
  grinch: new THREE.Color("#a3e635").multiplyScalar(2.4),
  dim: new THREE.Color("#2a3150"),
  blue: new THREE.Color("#6f86ff").multiplyScalar(1.4),
  hover: new THREE.Color("#ffffff").multiplyScalar(2.2),
};

const floorY = (f: number) => f * FLOOR_H;
const visible = (c: Cab, floor: Floor) => floor === "all" || c.floor === floor;
const yBase = (c: Cab, floor: Floor) => (floor === "all" ? floorY(c.floor) : 0);

function ledColor(cab: Cab, idx: number, u: number, incidentSite: boolean, phase: Phase, t: number, grinch: string | null, hotMap: Hot, at: GrinchAt, out: THREE.Color) {
  const seed = (idx * 31 + u * 7) % 13;
  const twinkle = 0.55 + 0.45 * Math.sin(t * 1.6 + seed * 1.7);
  if (cab.tone === "core") return out.copy(C.blue).multiplyScalar(0.55 + 0.25 * twinkle);
  if (cab.tone === "warn") return out.copy(C.orange).multiplyScalar(0.6 + 0.4 * twinkle);
  if (cab.tone === "new") return out.copy(C.green).multiplyScalar(0.8);
  const live = incidentSite && phase !== "calm" && cab.floor === 0;
  if (incidentSite && phase === "rolledBack") {
    const wave = Math.max(0, 1 - Math.abs(((t * 6) % 22) - 11 - cab.x) / 2.5);
    return out.copy(C.green).multiplyScalar(0.4 + wave * 0.8);
  }
  if (!live) return out.copy(seed % 3 === 0 ? C.warm : C.gold).multiplyScalar(seed % 2 ? 0.22 + 0.33 * twinkle : 0.14);
  if (grinch && cab.id === at.rack && u === unitOf(cab, at.host)) return out.copy(C.grinch).multiplyScalar(0.7 + 0.6 * Math.abs(Math.sin(t * 4)));
  const hot = hotMap[cab.id];
  if (hot === "red") return out.copy(C.red).multiplyScalar(seed % 3 ? 0.5 + 0.45 * Math.abs(Math.sin(t * 5 + seed)) : 0.22);
  if (hot === "orange") return out.copy(C.orange).multiplyScalar(seed % 2 ? 0.65 : 0.22);
  return out.copy(C.dim);
}

/** Pick a rack. On a two-floor site seen as "All", also switch to that rack's floor so nothing hides it. */
function focusRack(layout: Layout, c: Cab | null) {
  const st = useScenario.getState();
  if (!c || st.selectedRack === c.id) return st.selectRack(null);
  if (st.floor === "all" && layout.floors.length > 1) useScenario.setState({ floor: c.floor, selectedRack: c.id });
  else st.selectRack(c.id);
}

const STATUS = { ok: new THREE.Color("#2bd98a").multiplyScalar(0.55) };

/** Status of a whole cabinet, as the light bar on its roof shows it. */
function capColor(cab: Cab, incidentSite: boolean, phase: Phase, t: number, grinch: string | null, hotMap: Hot, at: GrinchAt, out: THREE.Color) {
  const pulse = 0.65 + 0.35 * Math.sin(t * 5);
  if (cab.tone === "core") return out.copy(C.blue).multiplyScalar(0.8);
  if (cab.tone === "warn") return out.copy(C.orange).multiplyScalar(pulse);
  if (cab.tone === "new") return out.copy(C.green);
  if (incidentSite && cab.floor === 0) {
    if (phase === "rolledBack") return out.copy(C.green).multiplyScalar(0.45);
    if (phase === "found" && grinch && cab.id === at.rack) return out.copy(C.grinch).multiplyScalar(pulse);
    if ((phase === "storm" || phase === "found") && hotMap[cab.id] === "red") return out.copy(C.red).multiplyScalar(pulse);
    if ((phase === "storm" || phase === "found") && hotMap[cab.id] === "orange") return out.copy(C.orange).multiplyScalar(0.8);
    if (phase === "storm" || phase === "found") return out.copy(STATUS.ok).multiplyScalar(0.18);
  }
  return out.copy(STATUS.ok).multiplyScalar(0.3);
}

/** Cabinets: body, front LED strips, a status light bar on the roof. The whole cabinet is the hover target. */
function Racks({ layout }: { layout: Layout }) {
  const phase = useScenario((s) => s.phase);
  const grinch = useScenario((s) => s.grinch);
  const floor = useScenario((s) => s.floor);
  const selected = useScenario((s) => s.selectedRack);
  const setInspect = useInspect((s) => s.setHover);
  const hoverId = useInspect((s) => s.hoverId);
  const hotMap = useHot();
  const at = useGrinchAt();
  const incidentSite = layout.id === "prague-1";
  const cabs = useMemo(() => layout.cabs.filter((c) => visible(c, floor)), [layout, floor]);
  const chunkMap = useMemo(() => cabs.flatMap((c, ci) => Array.from({ length: c.units }, (_, u) => ({ ci, u }))), [cabs]);
  const chunks = useRef<THREE.InstancedMesh>(null);
  const bodies = useRef<THREE.InstancedMesh>(null);
  const caps = useRef<THREE.InstancedMesh>(null);
  const col = useMemo(() => new THREE.Color(), []);

  useEffect(() => {
    const tmp = new THREE.Object3D();
    const m = chunks.current;
    const b = bodies.current;
    const k = caps.current;
    if (!m || !b || !k) return;
    let i = 0;
    cabs.forEach((c, ci) => {
      const y0 = yBase(c, floor);
      tmp.position.set(c.x, y0 + c.h / 2, c.z);
      tmp.scale.set(c.w, c.h, c.d);
      tmp.updateMatrix();
      b.setMatrixAt(ci, tmp.matrix);
      tmp.position.set(c.x, y0 + c.h + 0.03, c.z);
      tmp.scale.set(c.w * 0.86, 0.05, c.d * 0.86);
      tmp.updateMatrix();
      k.setMatrixAt(ci, tmp.matrix);
      const gap = (c.h - 0.2) / c.units;
      for (let u = 0; u < c.units; u++) {
        tmp.position.set(c.x, y0 + 0.12 + gap * (u + 0.5), c.z + c.d / 2 + 0.008);
        tmp.scale.set(c.w * 0.74, gap * 0.46, 0.02);
        tmp.updateMatrix();
        m.setMatrixAt(i++, tmp.matrix);
      }
    });
    for (const x of [m, b, k]) {
      x.instanceMatrix.needsUpdate = true;
      x.computeBoundingSphere();
    }
  }, [cabs, floor]);

  useEffect(() => {
    const b = bodies.current;
    if (!b) return;
    cabs.forEach((c, ci) =>
      b.setColorAt(ci, col.set(c.id === selected ? "#4a5378" : c.id === hoverId ? "#363e5c" : c.tone === "core" ? "#26338a" : "#1b202d")),
    );
    if (b.instanceColor) b.instanceColor.needsUpdate = true;
  }, [cabs, selected, hoverId, col]);

  useFrame(({ clock }) => {
    const m = chunks.current;
    const k = caps.current;
    if (!m || !k) return;
    const t = clock.elapsedTime;
    const focus = selected ?? hoverId;
    const hu = useInspect.getState().hoverUnit;
    let i = 0;
    cabs.forEach((c, ci) => {
      const dim = focus && c.id !== focus ? (hotMap[c.id] ? 0.55 : 0.3) : 1;
      for (let u = 0; u < c.units; u++) {
        if (c.id === hoverId && u === hu) {
          m.setColorAt(i++, C.hover);
          continue;
        }
        ledColor(c, ci, u, incidentSite, phase, t, grinch, hotMap, at, col);
        m.setColorAt(i++, col.multiplyScalar(dim));
      }
      k.setColorAt(ci, capColor(c, incidentSite, phase, t, grinch, hotMap, at, col).multiplyScalar(c.id === focus ? 1.6 : dim));
    });
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    if (k.instanceColor) k.instanceColor.needsUpdate = true;
  });

  const cabAt = (e: ThreeEvent<PointerEvent | MouseEvent>, kind: "body" | "chunk") => {
    if (e.instanceId === undefined) return null;
    return cabs[kind === "chunk" ? (chunkMap[e.instanceId]?.ci ?? -1) : e.instanceId] ?? null;
  };
  const onMove = (e: ThreeEvent<PointerEvent>, kind: "body" | "chunk") => {
    e.stopPropagation();
    const c = cabAt(e, kind);
    if (!c) return;
    document.body.style.cursor = "pointer";
    // The unit is picked by height on the cabinet, so the whole rack face is an easy target.
    const gap = (c.h - 0.2) / c.units;
    const u = c.kind === "device" ? null : THREE.MathUtils.clamp(Math.floor((e.point.y - yBase(c, floor) - 0.12) / gap), 0, c.units - 1);
    const st = useInspect.getState();
    if (st.hoverId === c.id && st.hoverUnit === u) return;
    setInspect(u === null ? rackInspect(layout, c, phase, grinch) : unitInspect(layout, c, u, phase, grinch), c.id, u);
  };
  const onOut = () => {
    document.body.style.cursor = "";
    setInspect(null);
  };
  const onClick = (e: ThreeEvent<MouseEvent>, kind: "body" | "chunk") => {
    e.stopPropagation();
    const c = cabAt(e, kind);
    if (c) {
      setInspect(null);
      focusRack(layout, c);
    }
  };

  const outlined = cabs.filter((c) => c.id === hoverId || c.id === selected);

  return (
    <group>
      <instancedMesh
        key={`b-${layout.id}-${floor}`}
        ref={bodies}
        args={[undefined, undefined, cabs.length]}
        castShadow
        onPointerMove={(e) => onMove(e, "body")}
        onPointerOut={onOut}
        onClick={(e) => onClick(e, "body")}
      >
        <boxGeometry />
        <meshStandardMaterial metalness={0.35} roughness={0.6} />
      </instancedMesh>
      <instancedMesh
        key={`c-${layout.id}-${floor}`}
        ref={chunks}
        args={[undefined, undefined, chunkMap.length]}
        onPointerMove={(e) => onMove(e, "chunk")}
        onPointerOut={onOut}
        onClick={(e) => onClick(e, "chunk")}
      >
        <boxGeometry />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <instancedMesh key={`k-${layout.id}-${floor}`} ref={caps} args={[undefined, undefined, cabs.length]} raycast={() => null}>
        <boxGeometry />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      {outlined.map((c) => (
        <mesh key={`o-${c.id}`} position={[c.x, yBase(c, floor) + c.h / 2, c.z]} raycast={() => null}>
          <boxGeometry args={[c.w + 0.06, c.h + 0.06, c.d + 0.06]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          <Edges color={c.id === selected ? "#ffffff" : "#9fb4ff"} lineWidth={c.id === selected ? 2 : 1.5} />
        </mesh>
      ))}
    </group>
  );
}

/** Cables from IP Fabric links, routed like overhead trays: up, across, down. Light up for the hovered rack and the incident. */
function Cables({ layout }: { layout: Layout }) {
  const floor = useScenario((s) => s.floor);
  const phase = useScenario((s) => s.phase);
  const grinch = useScenario((s) => s.grinch);
  const selected = useScenario((s) => s.selectedRack);
  const hoverId = useInspect((s) => s.hoverId);
  const focus = selected ?? hoverId;
  const incidentSite = layout.id === "prague-1";
  const dashes = useRef(new Map<string, THREE.Object3D>());

  const routes = useMemo(() => {
    const byHost = new Map<string, Cab>();
    for (const c of layout.cabs) for (const h of c.hosts) byHost.set(h, c);
    const out: { key: string; pts: [number, number, number][]; cabs: [string, string]; hosts: [string, string] }[] = [];
    network().links.forEach((l, i) => {
      const a = byHost.get(l.a.hostname);
      const b = byHost.get(l.b.hostname);
      if (!a || !b || a === b) return;
      const va = visible(a, floor);
      const vb = visible(b, floor);
      if (!va && !vb) return;
      const [p, q] = va ? [a, b] : [b, a];
      if (!va || !vb) {
        if (p.floor !== 0) return; // only draw risers going up from the ground floor
      }
      const off = ((i % 7) - 3) * 0.035;
      const top = (c: Cab) => [c.x + off, yBase(c, floor) + c.h + 0.06, c.z] as [number, number, number];
      const pa = top(p);
      let pts: [number, number, number][];
      if (va && vb && p.floor === q.floor) {
        const tray = Math.max(p.h, q.h) + yBase(p, floor) + 0.5 + Math.abs(off);
        const pb = top(q);
        pts = [pa, [pa[0], tray, pa[2]], [pb[0], tray, pa[2]], [pb[0], tray, pb[2]], pb];
      } else {
        const lower = p.floor === 0 ? p : q;
        const upper = lower === p ? q : p;
        const from = top(lower);
        const riser = va && vb ? FLOOR_H - 0.3 + off : 3.2 + off;
        const end: [number, number, number] = va && vb ? [upper.x + off, FLOOR_H, upper.z] : [upper.x + off, riser, upper.z];
        pts = [from, [from[0], riser, from[2]], [end[0], riser, from[2]], [end[0], riser, end[2]], end];
      }
      out.push({ key: `${l.a.hostname}-${l.ai}`, pts, cabs: [a.id, b.id], hosts: [l.a.hostname, l.b.hostname] });
    });
    return out;
  }, [layout, floor]);

  useFrame((_, dt) => {
    for (const l of dashes.current.values()) {
      const mat = (l as unknown as { material?: { dashOffset: number } }).material;
      if (mat) mat.dashOffset -= dt * 1.2;
    }
  });

  const hotHosts = new Set(["SW-01", "SW-02", "SW-03", "SW-04", "SW-13", "SW-14"]);
  return (
    <group>
      {routes.map((r) => {
        const touchesFocus = !!focus && r.cabs.includes(focus);
        const isGrinch = incidentSite && grinch && phase === "found" && r.hosts.includes("SW-14");
        const isHot = incidentSite && (phase === "storm" || phase === "found") && r.hosts.some((h) => hotHosts.has(h));
        const fixed = incidentSite && phase === "rolledBack" && r.hosts.includes("SW-14");
        const color = isGrinch ? "#a3e635" : fixed ? "#2bd98a" : touchesFocus ? "#c3d0ff" : isHot ? "#ff3b5c" : "#7f93c9";
        const lit = isGrinch || fixed || touchesFocus || isHot;
        return (
          <Line
            key={r.key}
            ref={(el) => {
              if (lit && el) dashes.current.set(r.key, el as unknown as THREE.Object3D);
              else dashes.current.delete(r.key);
            }}
            points={r.pts}
            color={color}
            lineWidth={isGrinch ? 3 : touchesFocus ? 2.4 : lit ? 1.8 : 1.3}
            transparent
            opacity={lit ? 1 : focus ? 0.15 : 0.55}
            dashed={lit}
            dashSize={0.35}
            gapSize={0.15}
            raycast={() => null}
          />
        );
      })}
    </group>
  );
}

/** Floor slab(s) + walls. Upper floor is a lifted glass deck so the hall below stays visible. */
function Building({ layout }: { layout: Layout }) {
  const floor = useScenario((s) => s.floor);
  const { cx, cz, w, d } = layout.hall;
  const levels = layout.floors.length > 1 && floor === "all" ? [0, 1] : [0];
  return (
    <group position={[cx, 0, cz]}>
      {levels.map((lv) => {
        const y = floorY(lv);
        const upper = lv === 1;
        return (
          <group key={lv} position={[0, y, 0]}>
            <mesh rotation-x={-Math.PI / 2} position={[0, upper ? -0.02 : 0.001, 0]} receiveShadow>
              <planeGeometry args={[w, d]} />
              {upper ? (
                <meshPhysicalMaterial color="#1b2234" transparent opacity={0.55} roughness={0.2} metalness={0.1} />
              ) : (
                <meshStandardMaterial color="#161a25" roughness={0.85} />
              )}
            </mesh>
            <Grid position={[0, 0.01, 0]} args={[w, d]} cellSize={0.6} cellThickness={0.5} cellColor={upper ? "#34406a" : "#252c3e"} sectionSize={0} fadeDistance={80} />
            {[
              [0, -d / 2, w, 0.2],
              [0, d / 2, w, 0.2],
              [-w / 2, 0, 0.2, d],
              [w / 2, 0, 0.2, d],
            ].map(([x, z, ww, dd], i) => (
              <group key={i}>
                <mesh position={[x, upper ? 0.2 : 0.3, z]}>
                  <boxGeometry args={[ww, upper ? 0.4 : 0.6, dd]} />
                  <meshStandardMaterial color={upper ? "#6b7896" : "#4a5266"} roughness={0.9} transparent={upper} opacity={upper ? 0.6 : 1} />
                </mesh>
                {/* snow on the wall tops */}
                <mesh position={[x, upper ? 0.42 : 0.63, z]}>
                  <boxGeometry args={[ww + 0.04, 0.06, dd + 0.04]} />
                  <meshStandardMaterial color="#e6edf8" roughness={1} />
                </mesh>
              </group>
            ))}
            {upper &&
              [
                [-w / 2, -d / 2],
                [w / 2, -d / 2],
                [-w / 2, d / 2],
                [w / 2, d / 2],
              ].map(([x, z], i) => (
                <mesh key={i} position={[x, -FLOOR_H / 2, z]}>
                  <boxGeometry args={[0.25, FLOOR_H, 0.25]} />
                  <meshStandardMaterial color="#3a4256" />
                </mesh>
              ))}
            <Garland w={w} d={d} y={upper ? 0.48 : 0.7} incidentSite={layout.id === "prague-1"} />
            <Html position={[-w / 2 + 0.6, upper ? 0.9 : 1.1, d / 2]} center distanceFactor={18} zIndexRange={[5, 0]}>
              <div className="pointer-events-none w-max rounded border border-white/10 bg-black/60 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-widest text-white/60">
                F{lv + 1} · {layout.floors[lv]}
              </div>
            </Html>
          </group>
        );
      })}
    </group>
  );
}

/** String of lights along the walls. */
function Garland({ w, d, y, incidentSite }: { w: number; d: number; y: number; incidentSite: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const phase = useScenario((s) => s.phase);
  const pts = useMemo(() => {
    const out: [number, number, number][] = [];
    const step = 0.7;
    for (let x = -w / 2; x <= w / 2; x += step) out.push([x, y, -d / 2], [x, y, d / 2]);
    for (let z = -d / 2 + step; z < d / 2; z += step) out.push([-w / 2, y, z], [w / 2, y, z]);
    return out;
  }, [w, d, y]);
  const col = useMemo(() => new THREE.Color(), []);
  const palette = useMemo(() => ["#ff3b5c", "#ffbf5a", "#2bd98a", "#fff4d6"].map((c) => new THREE.Color(c)), []);

  useEffect(() => {
    const tmp = new THREE.Object3D();
    pts.forEach((p, i) => {
      tmp.position.set(...p);
      tmp.updateMatrix();
      ref.current?.setMatrixAt(i, tmp.matrix);
    });
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
  }, [pts]);

  useFrame(({ clock }) => {
    const m = ref.current;
    if (!m) return;
    const t = clock.elapsedTime;
    const storm = incidentSite && (phase === "storm" || phase === "found");
    const ok = incidentSite && phase === "rolledBack";
    for (let i = 0; i < pts.length; i++) {
      const on = 0.5 + 0.5 * Math.sin(t * 2 + i * 0.9);
      if (storm) col.set("#ff3b5c").multiplyScalar(i % 2 ? 0.3 + on : 0.15);
      else if (ok) col.set("#2bd98a").multiplyScalar(0.6 + on);
      else col.copy(palette[i % 4]).multiplyScalar(0.5 + on * 1.1);
      m.setColorAt(i, col);
    }
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });

  return (
    <instancedMesh key={pts.length} ref={ref} args={[undefined, undefined, pts.length]}>
      <sphereGeometry args={[0.045, 8, 8]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}

/** Snowy campus: decorated trees, a big tree with presents, snow drifts, moon. */
function Christmas({ layout }: { layout: Layout }) {
  const { cx, cz, w, d } = layout.hall;
  const trees = useMemo(() => {
    const out: { x: number; z: number; s: number }[] = [];
    const r = rngFrom(`trees:${layout.id}`);
    const ring = (n: number, off: number) => {
      for (let i = 0; i < n; i++) {
        const side = i % 4;
        const k = (Math.floor(i / 4) + 0.5) / Math.ceil(n / 4) - 0.5;
        const x = side < 2 ? cx + k * (w + 4) : cx + (side === 2 ? -1 : 1) * (w / 2 + off + r() * 2);
        const z = side < 2 ? cz + (side === 0 ? -1 : 1) * (d / 2 + off + r() * 2) : cz + k * (d + 4);
        out.push({ x, z, s: 0.7 + r() * 0.6 });
      }
    };
    ring(16, 2.2);
    ring(12, 7);
    return out;
  }, [layout.id, cx, cz, w, d]);
  const big = { x: cx - w / 2 - 3.2, z: cz + d / 2 + 3.2, s: 2.3 };
  const all = useMemo(() => [...trees, big], [trees, big.x, big.z]); // eslint-disable-line react-hooks/exhaustive-deps

  const cones = useRef<THREE.InstancedMesh>(null);
  const stars = useRef<THREE.InstancedMesh>(null);
  const orns = useRef<THREE.InstancedMesh>(null);
  const drifts = useRef<THREE.InstancedMesh>(null);
  const ornPts = useMemo(() => {
    const r = rngFrom(`orn:${layout.id}`);
    return all.flatMap((t) =>
      Array.from({ length: t.s > 2 ? 60 : 12 }, () => {
        const h = r();
        const a = r() * Math.PI * 2;
        const rad = (1 - h) * 0.95 * t.s;
        return [t.x + Math.cos(a) * rad, 0.45 * t.s + h * 2.4 * t.s, t.z + Math.sin(a) * rad] as [number, number, number];
      }),
    );
  }, [all, layout.id]);

  useEffect(() => {
    const tmp = new THREE.Object3D();
    all.forEach((t, i) => {
      [0, 1, 2].forEach((k) => {
        const rad = [1, 0.78, 0.55][k] * t.s;
        const hh = [1.3, 1.1, 0.95][k] * t.s;
        tmp.position.set(t.x, (0.35 + k * 0.75) * t.s + hh / 2, t.z);
        tmp.scale.set(rad, hh, rad);
        tmp.updateMatrix();
        cones.current?.setMatrixAt(i * 3 + k, tmp.matrix);
      });
      tmp.position.set(t.x, 3.25 * t.s, t.z);
      tmp.scale.setScalar(0.16 * t.s);
      tmp.updateMatrix();
      stars.current?.setMatrixAt(i, tmp.matrix);
      tmp.position.set(t.x, 0.02, t.z);
      tmp.scale.set(1.15 * t.s, 0.14, 1.15 * t.s);
      tmp.updateMatrix();
      drifts.current?.setMatrixAt(i, tmp.matrix);
    });
    ornPts.forEach((p, i) => {
      tmp.position.set(...p);
      tmp.scale.setScalar(1);
      tmp.updateMatrix();
      orns.current?.setMatrixAt(i, tmp.matrix);
    });
    for (const m of [cones, stars, orns, drifts]) if (m.current) m.current.instanceMatrix.needsUpdate = true;
  }, [all, ornPts]);

  const col = useMemo(() => new THREE.Color(), []);
  const palette = useMemo(() => ["#ff3b5c", "#ffbf5a", "#fff4d6", "#6fb8ff"].map((c) => new THREE.Color(c)), []);
  useFrame(({ clock }) => {
    const m = orns.current;
    if (!m) return;
    const t = clock.elapsedTime;
    for (let i = 0; i < ornPts.length; i++) {
      col.copy(palette[i % 4]).multiplyScalar(0.6 + 1.2 * (0.5 + 0.5 * Math.sin(t * 2.4 + i * 1.3)));
      m.setColorAt(i, col);
    }
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });

  const presents: [number, number, number, string][] = [
    [1.6, 0.2, 0.25, "#c81d3a"],
    [2.1, -0.6, 0.18, "#1f8a5b"],
    [1.1, -1.2, 0.22, "#d7a531"],
    [2.4, 0.9, 0.15, "#c81d3a"],
    [0.7, 1.4, 0.2, "#e9eef7"],
  ];

  return (
    <group>
      {/* snowy ground */}
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[220, 220]} />
        <meshStandardMaterial color="#232b3d" roughness={1} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[cx, -0.01, cz]} receiveShadow>
        <circleGeometry args={[Math.max(w, d) * 0.95, 48]} />
        <meshStandardMaterial color="#323c55" roughness={1} />
      </mesh>
      <instancedMesh ref={drifts} args={[undefined, undefined, all.length]} receiveShadow>
        <sphereGeometry args={[1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#dfe7f5" roughness={1} />
      </instancedMesh>
      <instancedMesh ref={cones} args={[undefined, undefined, all.length * 3]} castShadow>
        <coneGeometry args={[1, 1, 12]} />
        <meshStandardMaterial color="#0f3b2c" roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={stars} args={[undefined, undefined, all.length]}>
        <octahedronGeometry args={[1, 0]} />
        <meshBasicMaterial color={new THREE.Color("#ffd27a").multiplyScalar(2.2)} toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={orns} args={[undefined, undefined, ornPts.length]}>
        <sphereGeometry args={[0.06, 8, 8]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      {presents.map(([dx, dz, s, c], i) => (
        <group key={i} position={[big.x + dx, s / 2, big.z + dz]} rotation-y={i * 0.7}>
          <mesh castShadow>
            <boxGeometry args={[s * 2, s, s * 2]} />
            <meshStandardMaterial color={c} roughness={0.5} />
          </mesh>
          <mesh>
            <boxGeometry args={[s * 2.02, s * 1.02, s * 0.3]} />
            <meshStandardMaterial color="#f4d27a" metalness={0.6} roughness={0.3} />
          </mesh>
          <mesh>
            <boxGeometry args={[s * 0.3, s * 1.02, s * 2.02]} />
            <meshStandardMaterial color="#f4d27a" metalness={0.6} roughness={0.3} />
          </mesh>
        </group>
      ))}
      <pointLight position={[big.x, 3, big.z]} intensity={10} distance={10} color="#ffbf5a" />
      {/* moon */}
      <mesh position={[-55, 38, -80]}>
        <sphereGeometry args={[4, 32, 32]} />
        <meshBasicMaterial color={new THREE.Color("#fff3d6").multiplyScalar(1.6)} toneMapped={false} fog={false} />
      </mesh>
    </group>
  );
}

function Snow({ count = 900 }) {
  const ref = useRef<THREE.Points>(null);
  const { positions, speeds } = useMemo(() => {
    const rand = rngFrom("snow");
    const positions = new Float32Array(count * 3);
    const speeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (rand() - 0.5) * 60;
      positions[i * 3 + 1] = rand() * 22;
      positions[i * 3 + 2] = (rand() - 0.5) * 50;
      speeds[i] = 0.3 + rand() * 0.6;
    }
    return { positions, speeds };
  }, [count]);

  useFrame(({ clock }, dt) => {
    const g = ref.current?.geometry;
    if (!g) return;
    const p = g.attributes.position.array as Float32Array;
    const t = clock.elapsedTime;
    for (let i = 0; i < count; i++) {
      p[i * 3 + 1] -= speeds[i] * dt;
      p[i * 3] += Math.sin(t + i) * 0.003;
      if (p[i * 3 + 1] < 0) p[i * 3 + 1] = 22;
    }
    g.attributes.position.needsUpdate = true;
  });

  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.07} color="#eef2ff" transparent opacity={0.55} depthWrite={false} sizeAttenuation />
    </points>
  );
}

function BlastArcs({ layout }: { layout: Layout }) {
  const phase = useScenario((s) => s.phase);
  const grinch = useScenario((s) => s.grinch);
  const floor = useScenario((s) => s.floor);
  const blast = useScenario((s) => s.server.topology);
  const at = useGrinchAt();
  const lines = useRef<(THREE.Object3D | null)[]>([]);
  useFrame((_, dt) => {
    for (const l of lines.current) {
      const mat = (l as unknown as { material?: { dashOffset: number } })?.material;
      if (mat) mat.dashOffset -= dt * 1.5;
    }
  });
  if (layout.id !== "prague-1" || !grinch || phase !== "found" || floor === 1) return null;
  const by = new Map(layout.cabs.map((c) => [c.id, c]));
  const src = by.get(at.rack);
  if (!src) return null;
  // Racks of the server's blast radius (devices hit through the Grinch), minus the Grinch's own rack.
  const rackOf = new Map(blast?.devices.map((d) => [d.hostname, d.rack]) ?? []);
  const targets =
    blast && blast.phase === "found"
      ? [...new Set(blast.blastRadius.map((e) => rackOf.get(e.to)).filter((r): r is string => !!r && r !== at.rack && by.has(r)))]
      : ARC_FALLBACK;
  return (
    <group>
      {targets.map((id, i) => {
        const t = by.get(id)!;
        return (
          <QuadraticBezierLine
            key={id}
            ref={(el) => {
              lines.current[i] = el as unknown as THREE.Object3D;
            }}
            start={[src.x, src.h + 0.1, src.z]}
            end={[t.x, t.h + 0.1, t.z]}
            mid={[(src.x + t.x) / 2, src.h + 1.6 + i * 0.3, src.z - 0.4]}
            color="#ff3b5c"
            lineWidth={2}
            dashed
            dashScale={4}
            dashSize={0.6}
            gapSize={0.35}
          />
        );
      })}
    </group>
  );
}

function GrinchLabel({ layout }: { layout: Layout }) {
  const phase = useScenario((s) => s.phase);
  const grinch = useScenario((s) => s.grinch);
  const floor = useScenario((s) => s.floor);
  const g = useScenario((s) => s.server.topology?.grinch ?? s.server.incident?.state.grinch ?? null);
  const at = useGrinchAt();
  const cab = layout.cabs.find((c) => c.id === at.rack);
  if (layout.id !== "prague-1" || !cab || !grinch || phase !== "found" || floor === 1) return null;
  // "ACL line 40 flipped from permit to deny…" → "ACL line 40"
  const what = g ? g.summary.split(/ (?:flipped|changed|from|for) /)[0].slice(0, 28) : "ACL line 40";
  const when = g ? g.at.slice(11, 16) : "02:58";
  return (
    <Html position={[cab.x, cab.h + 2.75, cab.z]} center distanceFactor={13} zIndexRange={[20, 0]}>
      <div data-demo="grinch" className="pointer-events-none w-max -translate-y-6 rounded-md border border-grinch/60 bg-black/80 px-2.5 py-1.5 shadow-[0_0_24px_rgba(163,230,53,0.3)]">
        <div className="font-mono text-[9px] uppercase tracking-widest text-grinch/80">Grinch · rack {at.rack} · F1</div>
        <div className="text-[13px] font-medium text-grinch">
          {at.host} · {what} · {when}
        </div>
      </div>
    </Html>
  );
}

type Anim = { t0: number | null; done: boolean; from: THREE.Vector3; to: THREE.Vector3; fromT: THREE.Vector3; toT: THREE.Vector3; ms: number };
type Controls = {
  target: THREE.Vector3;
  update: () => void;
  minDistance: number;
  maxDistance: number;
  minAzimuthAngle: number;
  maxAzimuthAngle: number;
  addEventListener: (t: "start", fn: () => void) => void;
  removeEventListener: (t: "start", fn: () => void) => void;
};

/** The one camera angle everything is framed from: front-right, 3/4 from above. */
const VIEW_DIR = new THREE.Vector3(0.38, 0.62, 0.92).normalize();
const AZIMUTH = Math.atan2(VIEW_DIR.x, VIEW_DIR.z);
const SWING = 0.6; // ~35 degrees either way
/** Close-up framing (camera offset from a point just left of the rack), same angle as the original Grinch close-up. */
const FOCUS_OFFSET = new THREE.Vector3(6.5, 9.5, 13);
/** Idle sway: a few degrees back and forth, very slowly, only while nobody touches the map. */
const SWAY = 0.045;

function overview(layout: Layout, floor: Floor) {
  const { cx, cz, w, d } = layout.hall;
  const two = layout.floors.length > 1 && floor === "all";
  const r = Math.max(w, d * 1.3) * (two ? 1.35 : 1.15);
  const target = new THREE.Vector3(cx + r * 0.12, two ? FLOOR_H * 0.45 : 0, cz);
  const dist = r * 1.22;
  return { target, dist, pos: target.clone().addScaledVector(VIEW_DIR, dist) };
}

/** Fixed-angle camera: overview of the site/floor, or close-up of the selected rack. */
function CameraRig({ layout }: { layout: Layout }) {
  // Three objects are read from the store at call time (not as hook values) so mutating them is allowed.
  const get = useThree((s) => s.get);
  const ready = useThree((s) => !!s.controls);
  const floor = useScenario((s) => s.floor);
  const selected = useScenario((s) => s.selectedRack);
  const nonce = useScenario((s) => s.viewNonce);
  const anim = useRef<Anim | null>(null);
  const touched = useRef(0);
  const sway = useRef(0);
  const home = useMemo(() => overview(layout, floor), [layout, floor]);

  // Limits: swing a little around the fixed angle, zoom within the site's size.
  useEffect(() => {
    const controls = get().controls as unknown as Controls | null;
    if (!controls) return;
    controls.minAzimuthAngle = AZIMUTH - SWING;
    controls.maxAzimuthAngle = AZIMUTH + SWING;
    controls.minDistance = Math.max(4, home.dist * 0.2);
    controls.maxDistance = home.dist * 1.9;
    const stop = () => {
      if (anim.current) anim.current.done = true; // user grabbed the camera
      touched.current = performance.now();
    };
    controls.addEventListener("start", stop);
    return () => controls.removeEventListener("start", stop);
  }, [get, ready, home]);

  useEffect(() => {
    const { camera } = get();
    const controls = get().controls as unknown as Controls | null;
    const cab = selected ? layout.cabs.find((c) => c.id === selected && visible(c, floor)) : null;
    let to = home.pos;
    let toT = home.target;
    if (cab) {
      toT = new THREE.Vector3(cab.x - 1.5, yBase(cab, floor) + 1.5, cab.z);
      to = toT.clone().add(FOCUS_OFFSET);
    }
    const first = anim.current === null;
    anim.current = {
      t0: null,
      done: false,
      from: first ? new THREE.Vector3(home.target.x, home.dist * 1.8, home.target.z + 4) : camera.position.clone(),
      to,
      fromT: controls?.target.clone() ?? toT.clone(),
      toT,
      ms: first ? 2600 : 1100,
    };
  }, [layout, floor, selected, nonce, home, get, ready]);

  useFrame((state) => {
    const camera = state.camera;
    const controls = state.controls as unknown as Controls | null;
    const a = anim.current;
    if (a && !a.done) {
      a.t0 ??= performance.now();
      const k = Math.min(1, (performance.now() - a.t0) / a.ms);
      const e = 1 - Math.pow(1 - k, 3);
      camera.position.lerpVectors(a.from, a.to, e);
      if (controls) {
        controls.target.lerpVectors(a.fromT, a.toT, e);
        controls.update();
      } else camera.lookAt(a.toT);
      if (k >= 1) a.done = true;
      return;
    }
    if (!controls) return;
    // Gentle idle sway around the target (paused for 5 s after any drag or zoom).
    const ang = SWAY * Math.sin(state.clock.elapsedTime * 0.15);
    const delta = ang - sway.current;
    sway.current = ang;
    if (performance.now() - touched.current > 5000) {
      const off = camera.position.clone().sub(controls.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), delta);
      camera.position.copy(controls.target).add(off);
      controls.update();
    }
    // Keep panning inside the building so the site never drifts off screen.
    const { cx, cz, w, d } = layout.hall;
    const t = controls.target;
    const before = t.clone();
    t.x = THREE.MathUtils.clamp(t.x, cx - w / 2, cx + w / 2);
    t.z = THREE.MathUtils.clamp(t.z, cz - d / 2, cz + d / 2);
    t.y = THREE.MathUtils.clamp(t.y, 0, FLOOR_H * 1.2);
    if (!t.equals(before)) camera.position.add(t.clone().sub(before));
  });
  return null;
}

/** Name tags over racks so you can find things. Coloured by status, click to fly there. */
function RackLabels({ layout }: { layout: Layout }) {
  const phase = useScenario((s) => s.phase);
  const grinch = useScenario((s) => s.grinch);
  const floor = useScenario((s) => s.floor);
  const selected = useScenario((s) => s.selectedRack);
  const incidentSite = layout.id === "prague-1";
  const hotMap = useHot();
  const at = useGrinchAt();
  const cabs = layout.cabs.filter((c) => visible(c, floor));
  const many = cabs.length > 24;
  const tone = (c: Cab) => {
    if (incidentSite && grinch && phase === "found" && c.id === at.rack) return "grinch";
    if (incidentSite && (phase === "storm" || phase === "found") && c.floor === 0 && hotMap[c.id]) return hotMap[c.id];
    if (incidentSite && phase === "rolledBack" && c.floor === 0 && hotMap[c.id]) return "ok";
    if (c.tone === "warn") return "orange";
    if (c.tone === "core") return "core";
    return null;
  };
  return (
    <>
      {cabs.map((c) => {
        const t = tone(c);
        const sel = c.id === selected;
        if (many && !t && !sel) return null;
        if (t === "grinch") return null; // the Grinch callout already names this rack
        return (
          <Html key={`${layout.id}-${c.id}`} position={[c.x, yBase(c, floor) + c.h + 0.3, c.z]} center distanceFactor={12} zIndexRange={[10, 0]}>
            <button
              onClick={() => focusRack(layout, c)}
              className={[
                "w-max rounded border px-1.5 py-px font-mono text-[10px] leading-4 tracking-wide backdrop-blur transition",
                sel ? "border-white bg-white text-black" : "bg-black/65 hover:bg-black/90",
                !sel && t === "red" && "border-[#ff3b5c]/70 text-[#ff8fa3]",
                !sel && t === "orange" && "border-[#ff8a3d]/60 text-[#ffb27d]",
                !sel && t === "ok" && "border-[#2bd98a]/60 text-[#7ff0bd]",
                !sel && t === "core" && "border-[#6f86ff]/60 text-[#aab8ff]",
                !sel && !t && "border-white/15 text-white/60",
                selected && !sel && "opacity-40",
              ]
                .filter(Boolean)
                .join(" ")}
            >
              {c.id.length <= 4 ? c.id : c.label}
            </button>
          </Html>
        );
      })}
    </>
  );
}

export default function DcScene() {
  const site = useScenario((s) => s.site);
  const selectRack = useScenario((s) => s.selectRack);
  const layout = useMemo(() => layoutFor(site), [site]);
  return (
    <Canvas shadows dpr={[1, 2]} camera={{ position: [0, 40, 8], fov: 40, near: 0.1, far: 300 }} onPointerMissed={() => selectRack(null)}>
      <color attach="background" args={["#070a12"]} />
      <fog attach="fog" args={["#070a12", 30, 95]} />
      <ambientLight intensity={0.45} />
      <hemisphereLight args={["#a9b8ff", "#1a2030", 0.45]} />
      <directionalLight position={[-12, 20, -8]} intensity={0.9} color="#cdd8ff" castShadow shadow-mapSize={[1024, 1024]} />
      <Christmas layout={layout} />
      <Building layout={layout} />
      <Racks layout={layout} />
      <Cables layout={layout} />
      <BlastArcs layout={layout} />
      <GrinchLabel layout={layout} />
      <GrinchActor layout={layout} />
      <SponsorBanner layout={layout} />
      <Snow />
      <RackLabels layout={layout} />
      <CameraRig layout={layout} />
      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.12}
        enableRotate={false}
        screenSpacePanning={false}
        mouseButtons={{ LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }}
        touches={{ ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN }}
      />
      <EffectComposer>
        <Bloom intensity={1} luminanceThreshold={0.55} luminanceSmoothing={0.2} mipmapBlur />
        <Vignette offset={0.25} darkness={0.7} />
      </EffectComposer>
    </Canvas>
  );
}
