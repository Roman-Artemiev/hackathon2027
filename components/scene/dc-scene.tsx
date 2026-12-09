"use client";

import { Grid, Html, OrbitControls, QuadraticBezierLine } from "@react-three/drei";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { rngFrom } from "@/lib/ipf/rng";
import { useScenario, type Phase } from "@/lib/store";

// Prague-1 hall. Row B holds the named racks R1–R10 from the scenario; other rows are filler.
// Rack LEDs double as a Christmas garland: gold when calm, red during the storm, green after rollback.

const ROWS = [-4.6, -1.6, 1.6, 4.6];
const COLS = 12;
const PITCH = 1.05;
const CAB = { w: 0.9, h: 2.2, d: 1.1 };
const UNITS = 12;

type Cab = { id: string; x: number; z: number; row: number; col: number; named: boolean; facing: 1 | -1 };

const CABS: Cab[] = ROWS.flatMap((z, row) =>
  Array.from({ length: COLS }, (_, col) => {
    const named = row === 1 && col >= 1 && col <= 10;
    return {
      id: named ? `R${col}` : `${"ABCD"[row]}${String(col + 1).padStart(2, "0")}`,
      x: (col - (COLS - 1) / 2) * PITCH,
      z,
      row,
      col,
      named,
      facing: row % 2 === 0 ? -1 : 1,
    } as Cab;
  }),
);
const byId = new Map(CABS.map((c) => [c.id, c]));

const HOT: Record<string, "red" | "orange"> = { R1: "red", R2: "red", R7: "red", R3: "orange", R5: "orange" };
const ARC_TARGETS = ["R1", "R2", "R3"];

const C = {
  gold: new THREE.Color("#ffbf5a").multiplyScalar(1.6),
  warm: new THREE.Color("#ffe2a8").multiplyScalar(1.2),
  red: new THREE.Color("#ff3b5c").multiplyScalar(2.2),
  orange: new THREE.Color("#ff8a3d").multiplyScalar(1.8),
  green: new THREE.Color("#2bd98a").multiplyScalar(2),
  grinch: new THREE.Color("#a3e635").multiplyScalar(2.6),
  dim: new THREE.Color("#2a3352"),
  blue: new THREE.Color("#8ea2ff").multiplyScalar(1.3),
};

function ledColor(cab: Cab, u: number, phase: Phase, t: number, grinch: string | null, out: THREE.Color) {
  const seed = (cab.row * 97 + cab.col * 31 + u * 7) % 13;
  const twinkle = 0.55 + 0.45 * Math.sin(t * 2.2 + seed * 1.7);
  if (phase === "rolledBack") {
    const wave = Math.max(0, 1 - Math.abs(((t * 6) % 22) - 11 - cab.x) / 2.5);
    return out.copy(C.green).lerp(C.gold, seed % 4 === 0 ? 0.6 : 0).multiplyScalar(0.55 + wave * 0.8);
  }
  if (phase === "calm") {
    const base = seed === 3 ? C.red : seed === 8 ? C.green : seed % 3 === 0 ? C.warm : C.gold;
    return out.copy(base).multiplyScalar(seed % 2 ? twinkle : 0.35 + twinkle * 0.3);
  }
  const hot = HOT[cab.id];
  if (grinch && cab.id === "R7" && u >= UNITS - 2) {
    return out.copy(C.grinch).multiplyScalar(0.7 + 0.6 * Math.abs(Math.sin(t * 4)));
  }
  if (hot === "red") return out.copy(C.red).multiplyScalar(seed % 3 ? 0.6 + 0.5 * Math.abs(Math.sin(t * 5 + seed)) : 0.3);
  if (hot === "orange") return out.copy(C.orange).multiplyScalar(seed % 2 ? 0.8 : 0.3);
  return out.copy(seed % 4 === 0 ? C.blue : C.dim).multiplyScalar(seed % 4 === 0 ? 0.5 : 1);
}

function Racks() {
  const phase = useScenario((s) => s.phase);
  const grinch = useScenario((s) => s.grinch);
  const selected = useScenario((s) => s.selectedRack);
  const selectRack = useScenario((s) => s.selectRack);
  const leds = useRef<THREE.InstancedMesh>(null);
  const tmp = useMemo(() => new THREE.Object3D(), []);
  const col = useMemo(() => new THREE.Color(), []);

  useEffect(() => {
    const m = leds.current;
    if (!m) return;
    let i = 0;
    for (const side of [1, -1])
      for (const c of CABS)
        for (let u = 0; u < UNITS; u++) {
          tmp.position.set(c.x, 0.25 + u * 0.16, c.z + side * (CAB.d / 2 + 0.006));
          tmp.updateMatrix();
          m.setMatrixAt(i++, tmp.matrix);
        }
    m.instanceMatrix.needsUpdate = true;
  }, [tmp]);

  useFrame(({ clock }) => {
    const m = leds.current;
    if (!m) return;
    const t = clock.elapsedTime;
    let i = 0;
    for (let side = 0; side < 2; side++) for (const c of CABS) for (let u = 0; u < UNITS; u++) m.setColorAt(i++, ledColor(c, u, phase, t, grinch, col));
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });

  const onClick = (e: ThreeEvent<MouseEvent>, id: string) => {
    e.stopPropagation();
    selectRack(selected === id ? null : id);
  };

  return (
    <group>
      {CABS.map((c) => (
        <mesh
          key={c.id}
          position={[c.x, CAB.h / 2, c.z]}
          castShadow
          onClick={(e) => onClick(e, c.id)}
          onPointerOver={(e) => {
            e.stopPropagation();
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => (document.body.style.cursor = "")}
        >
          <boxGeometry args={[CAB.w, CAB.h, CAB.d]} />
          <meshStandardMaterial
            color={selected === c.id ? "#3a4160" : c.named ? "#222839" : "#1b202e"}
            metalness={0.4}
            roughness={0.55}
            emissive={grinch && c.id === "R7" ? "#a3e635" : "#000000"}
            emissiveIntensity={grinch && c.id === "R7" ? 0.12 : 0}
          />
        </mesh>
      ))}
      {CABS.map((c) => (
        <mesh key={`top-${c.id}`} position={[c.x, CAB.h + 0.012, c.z]}>
          <boxGeometry args={[CAB.w - 0.04, 0.02, CAB.d - 0.04]} />
          <meshStandardMaterial color={selected === c.id ? "#8ea2ff" : "#56607a"} roughness={0.7} />
        </mesh>
      ))}
      <instancedMesh ref={leds} args={[undefined, undefined, CABS.length * UNITS * 2]}>
        <boxGeometry args={[CAB.w * 0.78, 0.06, 0.02]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      {/* Core cabinet at the head of the hall */}
      <mesh position={[-(COLS / 2) * PITCH - 1.4, 1.3, 0]}>
        <boxGeometry args={[1.4, 2.6, 2.2]} />
        <meshStandardMaterial color="#2b3a8f" emissive="#3b4fd8" emissiveIntensity={0.35} metalness={0.3} roughness={0.4} />
      </mesh>
      <Html position={[-(COLS / 2) * PITCH - 1.4, 3, 0]} center distanceFactor={14}>
        <div className="pointer-events-none rounded border border-white/10 bg-black/60 px-1.5 py-0.5 font-mono text-[10px] text-white/70">CORE-1</div>
      </Html>
    </group>
  );
}

function Hall() {
  const W = COLS * PITCH + 5;
  const D = 13.5;
  return (
    <group>
      {/* hall floor */}
      <mesh rotation-x={-Math.PI / 2} position={[-0.9, 0.001, 0]} receiveShadow>
        <planeGeometry args={[W, D]} />
        <meshStandardMaterial color="#1a1e2a" metalness={0.2} roughness={0.8} />
      </mesh>
      <Grid
        position={[-0.9, 0.01, 0]}
        args={[W, D]}
        cellSize={0.6}
        cellThickness={0.6}
        cellColor="#2c3347"
        sectionSize={3}
        sectionThickness={0}
        fadeDistance={60}
      />
      {/* walls */}
      {[
        [-0.9, -D / 2, W, 0.25],
        [-0.9, D / 2, W, 0.25],
        [-0.9 - W / 2, 0, 0.25, D],
        [-0.9 + W / 2, 0, 0.25, D],
      ].map(([x, z, w, d], i) => (
        <mesh key={i} position={[x, 0.45, z]} castShadow>
          <boxGeometry args={[w, 0.9, d]} />
          <meshStandardMaterial color="#8b93a7" roughness={0.9} />
        </mesh>
      ))}
      <Garland w={W} d={D} />
    </group>
  );
}

/** Christmas lights along the hall walls. */
function Garland({ w, d }: { w: number; d: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const phase = useScenario((s) => s.phase);
  const pts = useMemo(() => {
    const out: [number, number, number][] = [];
    const step = 0.45;
    for (let x = -w / 2; x <= w / 2; x += step) out.push([x - 0.9, 0.95 + 0.06 * Math.sin(x * 3), -d / 2], [x - 0.9, 0.95 + 0.06 * Math.sin(x * 3), d / 2]);
    for (let z = -d / 2; z <= d / 2; z += step) out.push([-0.9 - w / 2, 0.95 + 0.06 * Math.sin(z * 3), z], [-0.9 + w / 2, 0.95 + 0.06 * Math.sin(z * 3), z]);
    return out;
  }, [w, d]);
  const tmp = useMemo(() => new THREE.Object3D(), []);
  const col = useMemo(() => new THREE.Color(), []);
  const palette = useMemo(() => [new THREE.Color("#ff3b5c"), new THREE.Color("#2bd98a"), new THREE.Color("#ffbf5a"), new THREE.Color("#fff4d6")], []);

  useEffect(() => {
    const m = ref.current;
    if (!m) return;
    pts.forEach((p, i) => {
      tmp.position.set(...p);
      tmp.updateMatrix();
      m.setMatrixAt(i, tmp.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  }, [pts, tmp]);

  useFrame(({ clock }) => {
    const m = ref.current;
    if (!m) return;
    const t = clock.elapsedTime;
    const storm = phase === "storm" || phase === "found" || phase === "verified";
    for (let i = 0; i < pts.length; i++) {
      const on = 0.5 + 0.5 * Math.sin(t * 3 + i * 0.9);
      if (storm) col.set("#ff3b5c").multiplyScalar(i % 3 === 0 ? 1.4 * on : 0.15);
      else if (phase === "rolledBack") col.set("#2bd98a").multiplyScalar(1 + on);
      else col.copy(palette[i % 4]).multiplyScalar(0.6 + on * 1.6);
      m.setColorAt(i, col);
    }
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, pts.length]}>
      <sphereGeometry args={[0.05, 8, 8]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}

/** Neighbouring halls with rooftop chillers, like an aerial campus view. */
function Campus() {
  const blocks = useMemo(
    () => [
      { x: -1, z: -14, w: 20, d: 7 },
      { x: -1, z: 14, w: 20, d: 7 },
      { x: 17, z: 0, w: 8, d: 22 },
      { x: -19, z: 0, w: 8, d: 22 },
    ],
    [],
  );
  const fans = useMemo(() => {
    const out: [number, number, number][] = [];
    for (const b of blocks)
      for (let x = b.x - b.w / 2 + 1.5; x < b.x + b.w / 2 - 1; x += 2.4)
        for (let z = b.z - b.d / 2 + 1.5; z < b.z + b.d / 2 - 1; z += 2.4) out.push([x, 1.62, z]);
    return out;
  }, [blocks]);
  const fanRef = useRef<THREE.InstancedMesh>(null);
  const unitRef = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const tmp = new THREE.Object3D();
    fans.forEach((p, i) => {
      tmp.position.set(p[0], 1.35, p[2]);
      tmp.rotation.set(0, 0, 0);
      tmp.updateMatrix();
      unitRef.current?.setMatrixAt(i, tmp.matrix);
      tmp.position.set(...p);
      tmp.rotation.set(-Math.PI / 2, 0, 0);
      tmp.updateMatrix();
      fanRef.current?.setMatrixAt(i, tmp.matrix);
    });
    if (fanRef.current) fanRef.current.instanceMatrix.needsUpdate = true;
    if (unitRef.current) unitRef.current.instanceMatrix.needsUpdate = true;
  }, [fans]);

  return (
    <group>
      {blocks.map((b, i) => (
        <mesh key={i} position={[b.x, 0.6, b.z]} receiveShadow castShadow>
          <boxGeometry args={[b.w, 1.2, b.d]} />
          <meshStandardMaterial color="#1c2230" roughness={0.9} />
        </mesh>
      ))}
      <instancedMesh ref={unitRef} args={[undefined, undefined, fans.length]} castShadow>
        <boxGeometry args={[2, 0.5, 2]} />
        <meshStandardMaterial color="#262d3d" roughness={0.7} metalness={0.2} />
      </instancedMesh>
      <instancedMesh ref={fanRef} args={[undefined, undefined, fans.length]}>
        <circleGeometry args={[0.55, 24]} />
        <meshStandardMaterial color="#1a1f2c" roughness={0.5} />
      </instancedMesh>
      {/* ground */}
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.01, 0]} receiveShadow>
        <planeGeometry args={[160, 160]} />
        <meshStandardMaterial color="#0d1018" roughness={1} />
      </mesh>
    </group>
  );
}

function Snow({ count = 1800 }) {
  const ref = useRef<THREE.Points>(null);
  const { positions, speeds } = useMemo(() => {
    const positions = new Float32Array(count * 3);
    const speeds = new Float32Array(count);
    const rand = rngFrom("snow");
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (rand() - 0.5) * 60;
      positions[i * 3 + 1] = rand() * 22;
      positions[i * 3 + 2] = (rand() - 0.5) * 50;
      speeds[i] = 0.4 + rand() * 0.9;
    }
    return { positions, speeds };
  }, [count]);

  useFrame((_, dt) => {
    const g = ref.current?.geometry;
    if (!g) return;
    const p = g.attributes.position.array as Float32Array;
    const t = performance.now() / 1000;
    for (let i = 0; i < count; i++) {
      p[i * 3 + 1] -= speeds[i] * dt;
      p[i * 3] += Math.sin(t + i) * 0.004;
      if (p[i * 3 + 1] < 0) p[i * 3 + 1] = 22;
    }
    g.attributes.position.needsUpdate = true;
  });

  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.08} color="#e8eeff" transparent opacity={0.75} depthWrite={false} sizeAttenuation />
    </points>
  );
}

/** Red blast-radius arcs from the Grinch to the racks that went down. */
function BlastArcs() {
  const phase = useScenario((s) => s.phase);
  const grinch = useScenario((s) => s.grinch);
  const lines = useRef<(THREE.Object3D | null)[]>([]);
  useFrame((_, dt) => {
    for (const l of lines.current) {
      const mat = (l as unknown as { material?: { dashOffset: number } })?.material;
      if (mat) mat.dashOffset -= dt * 1.5;
    }
  });
  if (!grinch || (phase !== "found" && phase !== "verified")) return null;
  const src = byId.get("R7")!;
  const color = phase === "verified" ? "#2bd98a" : "#ff3b5c";
  return (
    <group>
      {ARC_TARGETS.map((id, i) => {
        const t = byId.get(id)!;
        return (
          <QuadraticBezierLine
            key={id}
            ref={(el) => {
              lines.current[i] = el as unknown as THREE.Object3D;
            }}
            start={[src.x, CAB.h + 0.1, src.z]}
            end={[t.x, CAB.h + 0.1, t.z]}
            mid={[(src.x + t.x) / 2, CAB.h + 2.6 + i * 0.4, src.z - 0.6]}
            color={color}
            lineWidth={2.2}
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

function Labels() {
  const phase = useScenario((s) => s.phase);
  const grinch = useScenario((s) => s.grinch);
  const selected = useScenario((s) => s.selectedRack);
  const r7 = byId.get("R7")!;
  const r1 = byId.get("R1")!;
  const sel = selected ? byId.get(selected) : null;
  return (
    <>
      {grinch && (phase === "found" || phase === "verified") && (
        <Html position={[r7.x, CAB.h + 0.6, r7.z]} center distanceFactor={12} zIndexRange={[20, 0]}>
          <div className="pointer-events-none w-max -translate-y-6 rounded-md border border-grinch/60 bg-black/75 px-2.5 py-1.5 shadow-[0_0_24px_rgba(163,230,53,0.35)] backdrop-blur">
            <div className="font-mono text-[9px] uppercase tracking-widest text-grinch/80">Grinch here · rack R7</div>
            <div className="text-[13px] font-medium text-grinch">SW-14 · ACL line 40 changed 02:58</div>
          </div>
        </Html>
      )}
      {phase === "calm" && (
        <Html position={[r1.x, CAB.h + 0.4, r1.z]} center distanceFactor={22}>
          <div className="pointer-events-none w-max rounded-md border border-white/10 bg-black/60 px-2 py-1 backdrop-blur">
            <div className="font-mono text-[9px] uppercase tracking-widest text-white/50">Row B · R1–R10</div>
            <div className="text-[12px] text-amber-200">22.4°C · all nominal</div>
          </div>
        </Html>
      )}
      {(phase === "storm" || phase === "found") && (
        <Html position={[r1.x, CAB.h + 0.4, r1.z]} center distanceFactor={12}>
          <div className="pointer-events-none w-max rounded-md border border-alert/40 bg-black/70 px-2 py-1 backdrop-blur">
            <div className="font-mono text-[9px] uppercase tracking-widest text-white/50">Rack R1 · web-01</div>
            <div className="text-[12px] text-alert">180 alerts · db timeout</div>
          </div>
        </Html>
      )}
      {sel && sel.id !== "R7" && (
        <Html position={[sel.x, CAB.h + 0.4, sel.z]} center distanceFactor={12}>
          <div className="pointer-events-none w-max rounded-md border border-primary/40 bg-black/70 px-2 py-1 backdrop-blur">
            <div className="font-mono text-[9px] uppercase tracking-widest text-white/50">Rack {sel.id}</div>
            <div className="text-[12px] text-primary">{sel.named ? "2× N9K-C93180YC-FX · 18 servers" : "filler · 42U"}</div>
          </div>
        </Html>
      )}
    </>
  );
}

const FLY_FROM = new THREE.Vector3(2, 48, 10);
const FLY_TO = new THREE.Vector3(10.5, 9.5, 13);

/** Fly in from above, then hand over to OrbitControls. Re-focus on the Grinch when found. */
function CameraRig() {
  const { camera } = useThree();
  const grinch = useScenario((s) => s.grinch);
  const start = useRef<number | null>(null);
  const focus = useRef<number | null>(null);
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3; update: () => void } | null;
  useEffect(() => {
    if (grinch) focus.current = performance.now();
  }, [grinch]);
  useFrame(() => {
    start.current ??= performance.now();
    const t = (performance.now() - start.current) / 2800;
    if (t < 1) {
      const e = 1 - Math.pow(1 - t, 3);
      camera.position.lerpVectors(FLY_FROM, FLY_TO, e);
      if (controls) {
        controls.target.set(1.5, 0, 0);
        controls.update();
      } else camera.lookAt(1.5, 0, 0);
    }
    if (focus.current && controls) {
      const f = (performance.now() - focus.current) / 1800;
      if (f < 1) {
        const r7 = byId.get("R7")!;
        controls.target.lerp(new THREE.Vector3(r7.x, 1, r7.z), 0.06);
        camera.position.lerp(new THREE.Vector3(r7.x + 6, 12, r7.z + 14), 0.04);
        controls.update();
      }
    }
  });
  return null;
}

export default function DcScene() {
  const selectRack = useScenario((s) => s.selectRack);
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: [2, 48, 10], fov: 40, near: 0.1, far: 200 }}
      gl={{ antialias: true }}
      onPointerMissed={() => selectRack(null)}
    >
      <color attach="background" args={["#07080d"]} />
      <fog attach="fog" args={["#07080d", 30, 75]} />
      <ambientLight intensity={0.35} />
      <hemisphereLight args={["#9fb0ff", "#0b0c14", 0.35]} />
      <directionalLight position={[10, 18, 6]} intensity={1.1} castShadow shadow-mapSize={[2048, 2048]} />
      <pointLight position={[-4, 4, 0]} intensity={8} color="#ffbf5a" distance={14} />
      <Hall />
      <Racks />
      <Campus />
      <BlastArcs />
      <Labels />
      <Snow />
      <CameraRig />
      <OrbitControls
        makeDefault
        enableDamping
        target={[1.5, 0, 0]}
        maxPolarAngle={Math.PI / 2.35}
        minDistance={8}
        maxDistance={60}
      />
      <EffectComposer>
        <Bloom intensity={1.15} luminanceThreshold={0.55} luminanceSmoothing={0.2} mipmapBlur />
        <Vignette offset={0.25} darkness={0.75} />
      </EffectComposer>
    </Canvas>
  );
}
