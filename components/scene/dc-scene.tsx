"use client";

import { Grid, Html, OrbitControls, QuadraticBezierLine } from "@react-three/drei";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { rngFrom } from "@/lib/ipf/rng";
import { FLOOR_H, layoutFor, unitInfo, type Cab, type Layout } from "@/lib/site-layouts";
import { useHover, useScenario, type Floor, type Phase } from "@/lib/store";

// One building per site (data centres and HQ have two floors). Prague-1 carries the incident.
// Server-driven where /api/topology has data: rack LEDs follow racks[].status (down = red,
// slow = orange), the Grinch unit follows grinch.hostname/rack, blast arcs follow blastRadius[].to.
// The other ~20 filler racks, other sites and the campus are decorative. The static maps below are
// only the fallback until the first topology arrives.
// Rollback sends a green wave. Outside: a snowy campus with decorated trees.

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

/** Cabinets + per-unit "chunks". Hovering a chunk shows its device card. */
function Racks({ layout }: { layout: Layout }) {
  const phase = useScenario((s) => s.phase);
  const grinch = useScenario((s) => s.grinch);
  const floor = useScenario((s) => s.floor);
  const selected = useScenario((s) => s.selectedRack);
  const selectRack = useScenario((s) => s.selectRack);
  const setHover = useHover((s) => s.set);
  const hotMap = useHot();
  const at = useGrinchAt();
  const topo = useScenario((s) => s.server.topology);
  const incidentSite = layout.id === "prague-1";
  const cabs = useMemo(() => layout.cabs.filter((c) => visible(c, floor)), [layout, floor]);
  const chunkMap = useMemo(() => cabs.flatMap((c, ci) => Array.from({ length: c.units * 2 }, (_, k) => ({ ci, u: k % c.units }))), [cabs]);
  const [hovered, setHovered] = useState<{ ci: number; u: number } | null>(null);
  const chunks = useRef<THREE.InstancedMesh>(null);
  const bodies = useRef<THREE.InstancedMesh>(null);
  const col = useMemo(() => new THREE.Color(), []);

  useEffect(() => {
    const tmp = new THREE.Object3D();
    const m = chunks.current;
    const b = bodies.current;
    if (!m || !b) return;
    let i = 0;
    cabs.forEach((c, ci) => {
      const y0 = yBase(c, floor);
      tmp.position.set(c.x, y0 + c.h / 2, c.z);
      tmp.scale.set(c.w, c.h, c.d);
      tmp.updateMatrix();
      b.setMatrixAt(ci, tmp.matrix);
      const gap = (c.h - 0.16) / c.units;
      for (const side of [1, -1])
        for (let u = 0; u < c.units; u++) {
          tmp.position.set(c.x, y0 + 0.1 + gap * (u + 0.5), c.z + side * (c.d / 2 + 0.008));
          tmp.scale.set(c.w * 0.84, gap * 0.62, 0.02);
          tmp.updateMatrix();
          m.setMatrixAt(i++, tmp.matrix);
        }
    });
    m.instanceMatrix.needsUpdate = true;
    b.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
    b.computeBoundingSphere();
  }, [cabs, floor]);

  useEffect(() => {
    const b = bodies.current;
    if (!b) return;
    cabs.forEach((c, ci) => b.setColorAt(ci, col.set(c.id === selected ? "#3a4160" : c.tone === "core" ? "#26338a" : "#1d2231")));
    if (b.instanceColor) b.instanceColor.needsUpdate = true;
  }, [cabs, selected, col]);

  useFrame(({ clock }) => {
    const m = chunks.current;
    if (!m) return;
    const t = clock.elapsedTime;
    let i = 0;
    for (let side = 0; side < 2; side++)
      cabs.forEach((c, ci) => {
        for (let u = 0; u < c.units; u++) {
          if (hovered && hovered.ci === ci && hovered.u === u) m.setColorAt(i++, C.hover);
          else m.setColorAt(i++, ledColor(c, ci, u, incidentSite, phase, t, grinch, hotMap, at, col));
        }
      });
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });

  const onMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    const hit = e.instanceId !== undefined ? chunkMap[e.instanceId] : null;
    if (!hit) return;
    document.body.style.cursor = "pointer";
    if (!hovered || hovered.ci !== hit.ci || hovered.u !== hit.u) setHovered(hit);
    const alerts = topo && topo.phase === phase ? Object.fromEntries(topo.racks.map((r) => [r.rack, r.alertCount])) : undefined;
    setHover(unitInfo(layout, cabs[hit.ci], hit.u, phase, grinch, alerts), e.nativeEvent.clientX, e.nativeEvent.clientY);
  };
  const onOut = () => {
    document.body.style.cursor = "";
    setHovered(null);
    setHover(null);
  };
  const onClick = (e: ThreeEvent<MouseEvent>, fromChunk: boolean) => {
    e.stopPropagation();
    const ci = fromChunk ? (e.instanceId !== undefined ? chunkMap[e.instanceId]?.ci : undefined) : e.instanceId;
    const c = ci !== undefined ? cabs[ci] : null;
    if (c) selectRack(selected === c.id ? null : c.id);
  };

  return (
    <group>
      <instancedMesh key={`b-${layout.id}-${floor}`} ref={bodies} args={[undefined, undefined, cabs.length]} castShadow onClick={(e) => onClick(e, false)}>
        <boxGeometry />
        <meshStandardMaterial metalness={0.35} roughness={0.6} />
      </instancedMesh>
      <instancedMesh
        key={`c-${layout.id}-${floor}`}
        ref={chunks}
        args={[undefined, undefined, chunkMap.length]}
        onPointerMove={onMove}
        onPointerOut={onOut}
        onClick={(e) => onClick(e, true)}
      >
        <boxGeometry />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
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
    <Html position={[cab.x, cab.h + 0.5, cab.z]} center distanceFactor={13} zIndexRange={[20, 0]}>
      <div className="pointer-events-none w-max -translate-y-6 rounded-md border border-grinch/60 bg-black/80 px-2.5 py-1.5 shadow-[0_0_24px_rgba(163,230,53,0.3)]">
        <div className="font-mono text-[9px] uppercase tracking-widest text-grinch/80">Grinch · rack {at.rack} · F1</div>
        <div className="text-[13px] font-medium text-grinch">
          {at.host} · {what} · {when}
        </div>
      </div>
    </Html>
  );
}

type Anim = { t0: number | null; done: boolean; from: THREE.Vector3; to: THREE.Vector3; fromT: THREE.Vector3; toT: THREE.Vector3; ms: number };

/** Fly to each site/floor framing; move towards the Grinch when found. */
function CameraRig({ layout }: { layout: Layout }) {
  const { camera } = useThree();
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3; update: () => void } | null;
  const grinch = useScenario((s) => s.grinch);
  const floor = useScenario((s) => s.floor);
  const grinchRack = useGrinchAt().rack;
  const anim = useRef<Anim | null>(null);

  useEffect(() => {
    const { cx, cz, w, d } = layout.hall;
    const two = layout.floors.length > 1 && floor === "all";
    const r = Math.max(w, d * 1.3) * (two ? 1.35 : 1.15);
    const ty = two ? FLOOR_H * 0.45 : 0;
    let to = new THREE.Vector3(cx + r * 0.5, ty + r * 0.62, cz + r * 0.92);
    let toT = new THREE.Vector3(cx + r * 0.12, ty, cz);
    if (grinch && layout.id === "prague-1" && floor !== 1) {
      const gc = layout.cabs.find((c) => c.id === grinchRack) ?? layout.cabs.find((c) => c.id === "R7")!;
      toT = new THREE.Vector3(gc.x - 1.5, 1.5, gc.z);
      to = new THREE.Vector3(gc.x + 5, 11, gc.z + 13);
    }
    const first = anim.current === null;
    anim.current = {
      t0: null,
      done: false,
      from: first ? new THREE.Vector3(cx, r * 2.2, cz + 4) : camera.position.clone(),
      to,
      fromT: controls?.target.clone() ?? toT.clone(),
      toT,
      ms: first ? 2600 : 1300,
    };
  }, [layout, grinch, grinchRack, floor, camera, controls]);

  useFrame(() => {
    const a = anim.current;
    if (!a || a.done) return;
    a.t0 ??= performance.now();
    const k = Math.min(1, (performance.now() - a.t0) / a.ms);
    const e = 1 - Math.pow(1 - k, 3);
    camera.position.lerpVectors(a.from, a.to, e);
    if (controls) {
      controls.target.lerpVectors(a.fromT, a.toT, e);
      controls.update();
    } else camera.lookAt(a.toT);
    if (k >= 1) a.done = true;
  });
  return null;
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
      <BlastArcs layout={layout} />
      <GrinchLabel layout={layout} />
      <Snow />
      <CameraRig layout={layout} />
      <OrbitControls makeDefault enableDamping maxPolarAngle={Math.PI / 2.3} minDistance={5} maxDistance={80} />
      <EffectComposer>
        <Bloom intensity={1} luminanceThreshold={0.55} luminanceSmoothing={0.2} mipmapBlur />
        <Vignette offset={0.25} darkness={0.7} />
      </EffectComposer>
    </Canvas>
  );
}
