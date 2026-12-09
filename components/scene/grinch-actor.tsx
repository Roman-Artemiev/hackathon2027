"use client";

import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import type { Layout } from "@/lib/site-layouts";
import { useScenario, type Phase } from "@/lib/store";

// The Grinch as a 3D character in the data centre, acting out the incident:
//   storm      -> a dark shape with glowing eyes sneaks along the front walkway (something is wrong, not yet what)
//   found      -> walks over, hops onto the rack row in front, then onto R7 (SW-14), caught in a spotlight
//   rolledBack -> hops back down and runs out of the building
// Original character (fuzzy green troublemaker in a Santa hat), built from simple shapes.

const WALK = 2.4; // units per second
const RUN = 5.5;
const HOP_S = 0.6;
const SCALE = 1.35;
/** Yaw that faces the fixed camera (see VIEW_DIR in dc-scene). */
const CAM_YAW = Math.atan2(0.38, 0.92);

type Step = { x: number; y: number; z: number; hop?: boolean; speed?: number };

const COL = {
  fur: new THREE.Color("#5fbf45"),
  belly: new THREE.Color("#9ad977"),
  ink: new THREE.Color("#22421b"),
  hat: new THREE.Color("#d22a3c"),
  trim: new THREE.Color("#f4f0e6"),
  eye: new THREE.Color("#f4e35b"),
  pupil: new THREE.Color("#14190f"),
  shadow: new THREE.Color("#0a0d0b"),
  glow: new THREE.Color("#ff3b5c"),
};

/** One Grinch on screen, so his materials live at module scope and are animated in place each frame. */
function makeMaterials() {
    const velvet = (c: THREE.Color, sheen: string) =>
      new THREE.MeshPhysicalMaterial({ color: c.clone(), roughness: 0.85, sheen: 1, sheenRoughness: 0.45, sheenColor: new THREE.Color(sheen), transparent: true });
    return {
      fur: velvet(COL.fur, "#c8f5a0"),
      belly: velvet(COL.belly, "#e4ffd0"),
      hat: velvet(COL.hat, "#ff9a9a"),
      trim: velvet(COL.trim, "#ffffff"),
      ink: new THREE.MeshStandardMaterial({ color: COL.ink.clone(), roughness: 0.6, transparent: true }),
      eye: new THREE.MeshStandardMaterial({ color: COL.eye.clone(), emissive: COL.eye.clone(), emissiveIntensity: 0.15, roughness: 0.25, transparent: true }),
      pupil: new THREE.MeshStandardMaterial({ color: COL.pupil.clone(), emissive: COL.glow.clone(), emissiveIntensity: 0, roughness: 0.2, transparent: true }),
    };
}
const m = makeMaterials();

export function GrinchActor({ layout }: { layout: Layout }) {
  const phase = useScenario((s) => s.phase);
  const floor = useScenario((s) => s.floor);
  const r7 = layout.cabs.find((c) => c.id === "R7");
  const front = layout.cabs.find((c) => c.floor === 0 && r7 && Math.abs(c.x - r7.x) < 0.1 && c.z > r7.z + 0.5); // rack in front of R7
  const walkZ = layout.hall.cz + layout.hall.d / 2 - 0.95; // open walkway along the front wall, always in view
  const active = layout.id === "prague-1" && !!r7 && floor !== 1 && phase !== "calm";

  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const footL = useRef<THREE.Mesh>(null);
  const footR = useRef<THREE.Mesh>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const beam = useRef<THREE.Mesh>(null);
  const key = useRef<THREE.PointLight>(null);
  const st = useRef({
    pos: new THREE.Vector3(-8, 0, walkZ),
    queue: [] as Step[],
    hop: null as null | { from: THREE.Vector3; to: THREE.Vector3; k: number },
    yaw: CAM_YAW,
    opacity: 0,
    lurk: 0,
    phase: "calm" as Phase,
    gone: false,
  });

  // Plan the route whenever the story moves on.
  useEffect(() => {
    const s = st.current;
    s.phase = phase;
    s.hop = null;
    s.gone = false;
    if (!r7) return;
    const onR7 = s.pos.y > r7.h - 0.2 && Math.abs(s.pos.z - r7.z) < 0.3;
    const mid = front ? { x: r7.x, y: front.h, z: front.z, hop: true } : null;
    const down = [...(mid ? [mid] : []), { x: r7.x, y: 0, z: walkZ, hop: true }];
    if (phase === "calm") {
      s.pos.set(-8, 0, walkZ);
      s.queue = [];
      s.opacity = 0;
    } else if (phase === "storm") {
      s.queue = onR7 ? down : s.pos.y > 0.1 ? [{ x: s.pos.x, y: 0, z: walkZ, hop: true }] : [];
    } else if (phase === "found") {
      s.queue = onR7 ? [] : [{ x: r7.x, y: 0, z: walkZ }, ...(mid ? [mid] : []), { x: r7.x, y: r7.h, z: r7.z, hop: true }];
    } else if (phase === "rolledBack") {
      const out = layout.hall.cx - layout.hall.w / 2 - 3;
      s.queue = [...(onR7 ? down : []), { x: out, y: 0, z: walkZ, speed: RUN }];
    }
  }, [phase, r7, front, walkZ, layout.hall]);

  useFrame(({ clock }, dt) => {
    const s = st.current;
    const g = root.current;
    if (!g || !r7) return;
    const t = clock.elapsedTime;
    const prev = s.pos.clone();
    let moving = false;
    let airborne = false;

    if (s.hop) {
      s.hop.k = Math.min(1, s.hop.k + dt / HOP_S);
      s.pos.lerpVectors(s.hop.from, s.hop.to, s.hop.k);
      s.pos.y += Math.sin(Math.PI * s.hop.k) * (0.9 + Math.abs(s.hop.to.y - s.hop.from.y) * 0.35);
      moving = airborne = true;
      if (s.hop.k >= 1) s.hop = null;
    } else if (s.queue.length) {
      const next = s.queue[0];
      const to = new THREE.Vector3(next.x, next.y, next.z);
      if (next.hop) {
        s.hop = { from: s.pos.clone(), to, k: 0 };
        s.queue.shift();
      } else {
        const d = to.clone().sub(s.pos);
        const step = (next.speed ?? WALK) * dt;
        if (d.length() <= step) {
          s.pos.copy(to);
          s.queue.shift();
          if (s.phase === "rolledBack" && !s.queue.length) s.gone = true;
        } else s.pos.addScaledVector(d.normalize(), step);
        moving = true;
      }
    } else if (s.phase === "storm") {
      // Sneak up and down the walkway, pausing at the ends.
      const x = layout.hall.cx + Math.sin(t * 0.4) * (layout.hall.w / 2 - 2);
      s.pos.set(THREE.MathUtils.lerp(s.pos.x, x, Math.min(1, dt * 3)), 0, walkZ);
      moving = Math.abs(Math.cos(t * 0.4)) > 0.12;
    }

    // Face where he's going; face the camera when standing still.
    const v = s.pos.clone().sub(prev);
    const want = moving && Math.hypot(v.x, v.z) > 1e-4 ? Math.atan2(v.x, v.z) : CAM_YAW;
    let dy = want - s.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    s.yaw += dy * Math.min(1, dt * 8);
    g.position.copy(s.pos);
    g.rotation.y = s.yaw;

    // Fade in/out, and fade between "dark shape" (storm) and full colour.
    const show = !active || s.gone ? 0 : 1;
    s.opacity = THREE.MathUtils.lerp(s.opacity, show, Math.min(1, dt * (show ? 3 : 2)));
    s.lurk = THREE.MathUtils.lerp(s.lurk, s.phase === "storm" ? 1 : 0, Math.min(1, dt * 2.5));
    const k = s.lurk;
    m.fur.color.lerpColors(COL.fur, COL.shadow, k);
    m.belly.color.lerpColors(COL.belly, COL.shadow, k);
    m.hat.color.lerpColors(COL.hat, COL.shadow, k);
    m.trim.color.lerpColors(COL.trim, COL.shadow, k);
    m.ink.color.lerpColors(COL.ink, COL.shadow, k);
    for (const x of [m.fur, m.belly, m.hat, m.trim]) x.sheen = 1 - k;
    m.eye.emissiveIntensity = 0.15 + k * (2.2 + 0.6 * Math.sin(t * 3));
    m.pupil.color.lerpColors(COL.pupil, COL.glow, k);
    m.pupil.emissiveIntensity = k * 2.5;
    for (const x of Object.values(m)) {
      x.opacity = s.opacity;
      x.visible = s.opacity > 0.01;
    }

    // Body language: waddle while walking, tuck while hopping, cackle while caught.
    const caught = s.phase === "found" && !moving;
    const w = t * (s.phase === "rolledBack" ? 16 : 11);
    if (body.current) {
      body.current.position.y = moving && !airborne ? Math.abs(Math.sin(w)) * 0.06 : caught ? Math.abs(Math.sin(t * 9)) * 0.03 : 0;
      body.current.rotation.z = moving && !airborne ? Math.sin(w) * 0.12 : caught ? Math.sin(t * 9) * 0.05 : 0;
      body.current.rotation.x = airborne ? 0.25 : 0;
    }
    if (armL.current && armR.current) {
      if (caught) {
        // rubbing hands together, scheming
        armL.current.rotation.set(-1.15 + Math.sin(t * 9) * 0.12, 0, 0.55);
        armR.current.rotation.set(-1.15 - Math.sin(t * 9) * 0.12, 0, -0.55);
      } else if (airborne) {
        armL.current.rotation.set(0, 0, -1.6);
        armR.current.rotation.set(0, 0, 1.6);
      } else {
        const swing = moving ? Math.sin(w) * 0.7 : 0;
        armL.current.rotation.set(swing, 0, -0.3);
        armR.current.rotation.set(-swing, 0, 0.3);
      }
    }
    if (footL.current && footR.current) {
      const step = moving && !airborne ? Math.sin(w) * 0.09 : 0;
      footL.current.position.z = 0.04 + step;
      footR.current.position.z = 0.04 - step;
    }

    if (key.current) key.current.intensity = 5 * s.opacity * (1 - k);
    if (bubble.current) bubble.current.style.opacity = String(s.opacity);
    if (beam.current) {
      const on = s.phase === "found" && !s.queue.length && !s.hop ? 1 : 0;
      const bm = beam.current.material as THREE.MeshBasicMaterial;
      bm.opacity = THREE.MathUtils.lerp(bm.opacity, on * (0.08 + 0.03 * Math.sin(t * 4)), Math.min(1, dt * 4));
      beam.current.visible = bm.opacity > 0.005;
    }
  });

  if (!r7) return null;
  return (
    <>
      {/* spotlight on the culprit */}
      <mesh ref={beam} position={[r7.x, r7.h + 2.4, r7.z]} visible={false}>
        <coneGeometry args={[0.95, 4.8, 32, 1, true]} />
        <meshBasicMaterial color={new THREE.Color("#a3e635").multiplyScalar(1.6)} transparent opacity={0} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>

      <group ref={root} scale={SCALE}>
        {/* soft key light that travels with him, so his face isn't lost in the scene's back light */}
        <pointLight ref={key} position={[0.6, 1.7, 1.4]} intensity={0} distance={4} decay={1.6} color="#fff3dc" />
        <group ref={body}>
          {/* feet */}
          <mesh ref={footL} position={[-0.13, 0.055, 0.04]} scale={[1, 0.55, 1.4]} material={m.ink} castShadow>
            <sphereGeometry args={[0.1, 20, 12]} />
          </mesh>
          <mesh ref={footR} position={[0.13, 0.055, 0.04]} scale={[1, 0.55, 1.4]} material={m.ink} castShadow>
            <sphereGeometry args={[0.1, 20, 12]} />
          </mesh>

          {/* body + belly */}
          <mesh position={[0, 0.5, 0]} scale={[0.95, 1.1, 0.85]} material={m.fur} castShadow>
            <sphereGeometry args={[0.3, 40, 28]} />
          </mesh>
          <mesh position={[0, 0.45, 0.16]} scale={[0.85, 1, 0.45]} material={m.belly}>
            <sphereGeometry args={[0.2, 32, 20]} />
          </mesh>

          {/* arms (pivot at the shoulder) */}
          <group ref={armL} position={[-0.26, 0.66, 0]}>
            <mesh position={[0, -0.13, 0]} material={m.fur} castShadow>
              <capsuleGeometry args={[0.055, 0.18, 6, 12]} />
            </mesh>
            <mesh position={[0, -0.27, 0]} material={m.fur}>
              <sphereGeometry args={[0.068, 16, 12]} />
            </mesh>
          </group>
          <group ref={armR} position={[0.26, 0.66, 0]}>
            <mesh position={[0, -0.13, 0]} material={m.fur} castShadow>
              <capsuleGeometry args={[0.055, 0.18, 6, 12]} />
            </mesh>
            <mesh position={[0, -0.27, 0]} material={m.fur}>
              <sphereGeometry args={[0.068, 16, 12]} />
            </mesh>
          </group>

          {/* head */}
          <group position={[0, 0.98, 0]}>
            <mesh scale={[1.05, 0.95, 1]} material={m.fur} castShadow>
              <sphereGeometry args={[0.25, 40, 28]} />
            </mesh>
            {/* eyes: yellow, half-lidded, glancing sideways */}
            {[-1, 1].map((sx) => (
              <group key={sx} position={[sx * 0.09, 0.02, 0.2]}>
                <mesh scale={[1, 0.85, 0.5]} material={m.eye}>
                  <sphereGeometry args={[0.085, 24, 16]} />
                </mesh>
                <mesh position={[0.02, -0.01, 0.036]} material={m.pupil}>
                  <sphereGeometry args={[0.033, 16, 12]} />
                </mesh>
                {/* heavy upper lid gives the sly look */}
                <mesh position={[0, 0.05, 0.014]} rotation={[0, 0, sx * -0.28]} scale={[1.1, 0.32, 0.62]} material={m.fur}>
                  <sphereGeometry args={[0.07, 24, 12]} />
                </mesh>
                {/* brow */}
                <mesh position={[sx * 0.005, 0.09, 0.024]} rotation={[0, 0, sx * -0.38 + Math.PI / 2]} material={m.ink}>
                  <capsuleGeometry args={[0.014, 0.09, 4, 8]} />
                </mesh>
              </group>
            ))}
            {/* lopsided smirk */}
            <mesh position={[0.025, -0.03, 0.215]} rotation={[0.25, 0, -Math.PI * 0.875 + 0.28]} material={m.ink}>
              <torusGeometry args={[0.085, 0.013, 8, 28, Math.PI * 0.72]} />
            </mesh>

            {/* Santa hat: band, drooping cone, pompom */}
            <mesh position={[0, 0.14, 0]} rotation={[Math.PI / 2, 0, 0]} material={m.trim} castShadow>
              <torusGeometry args={[0.205, 0.048, 14, 36]} />
            </mesh>
            <group position={[0, 0.16, -0.01]} rotation={[-0.15, 0, -0.5]}>
              <mesh position={[0, 0.2, 0]} material={m.hat} castShadow>
                <coneGeometry args={[0.19, 0.42, 32]} />
              </mesh>
              <mesh position={[0, 0.42, 0]} material={m.trim}>
                <sphereGeometry args={[0.06, 20, 14]} />
              </mesh>
            </group>
          </group>
        </group>

        <Html position={[0, 1.95, 0]} center zIndexRange={[15, 0]} style={{ pointerEvents: "none" }}>
          <div ref={bubble} style={{ opacity: 0 }}>
            {phase === "storm" && <Bubble tone="dim">?!</Bubble>}
            {phase === "rolledBack" && <Bubble tone="ok">Foiled!</Bubble>}
          </div>
        </Html>
      </group>
    </>
  );
}

function Bubble({ tone, children }: { tone: "dim" | "ok"; children: React.ReactNode }) {
  return (
    <div
      className={
        tone === "ok"
          ? "w-max rounded-full border border-ok/50 bg-black/80 px-2 py-0.5 font-mono text-[11px] font-semibold text-ok"
          : "w-max rounded-full border border-white/15 bg-black/70 px-2 py-0.5 font-mono text-[12px] font-semibold text-white/70"
      }
    >
      {children}
    </div>
  );
}
