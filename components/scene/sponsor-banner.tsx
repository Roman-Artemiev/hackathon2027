"use client";

import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import type { Layout } from "@/lib/site-layouts";

// A lit billboard standing among the trees behind the building: "Grok Build Prague" + sponsor logos.
// The logos are SVGs drawn onto a canvas at high resolution, so they stay sharp as a texture.

const W = 2048;
const H = 384; // wide and flat, so the logos can be big
const LOGOS = [
  { src: "/sponsors/mergit.svg", h: 112, ratio: 1045 / 350 },
  { src: "/sponsors/xai.svg", h: 150, ratio: 450 / 492 },
  { src: "/sponsors/ipfabric.svg", h: 98, ratio: 151 / 27 },
  { src: "/sponsors/betterstack.svg", h: 82, ratio: 154 / 21 },
];
const GAP = 72;
/** Faces the fixed camera (VIEW_DIR in dc-scene). */
const CAM_YAW = Math.atan2(0.38, 0.92);

const load = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });

function useBannerTexture() {
  const [tex, setTex] = useState<THREE.CanvasTexture | null>(null);
  useEffect(() => {
    let alive = true;
    let made: THREE.CanvasTexture | null = null;
    Promise.all(LOGOS.map((l) => load(l.src)))
      .then((imgs) => {
        if (!alive) return;
        const c = document.createElement("canvas");
        c.width = W;
        c.height = H;
        const g = c.getContext("2d")!;
        const bg = g.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, "#141b2e");
        bg.addColorStop(1, "#0a0e19");
        g.fillStyle = bg;
        g.fillRect(0, 0, W, H);
        g.strokeStyle = "rgba(255,255,255,0.14)";
        g.lineWidth = 6;
        g.strokeRect(14, 14, W - 28, H - 28);

        g.fillStyle = "rgba(255,255,255,0.5)";
        g.font = "600 30px ui-monospace, SFMono-Regular, Menlo, monospace";
        g.textAlign = "center";
        g.letterSpacing = "8px";
        g.fillText("GROK BUILD PRAGUE  ·  POWERED BY", W / 2, 64);

        const widths = LOGOS.map((l) => l.h * l.ratio);
        let x = (W - (widths.reduce((a, b) => a + b, 0) + GAP * (LOGOS.length - 1))) / 2;
        const mid = 222;
        imgs.forEach((img, i) => {
          const l = LOGOS[i];
          g.drawImage(img, x, mid - l.h / 2, widths[i], l.h);
          x += widths[i] + GAP;
          if (i === 0) {
            // divider between the organiser and the sponsors
            g.fillStyle = "rgba(255,255,255,0.25)";
            g.fillRect(x - GAP / 2 - 2, mid - 60, 4, 120);
          }
        });

        made = new THREE.CanvasTexture(c);
        made.colorSpace = THREE.SRGBColorSpace;
        made.anisotropy = 8;
        setTex(made);
      })
      .catch(() => {});
    return () => {
      alive = false;
      made?.dispose();
    };
  }, []);
  return tex;
}

export function SponsorBanner({ layout }: { layout: Layout }) {
  const tex = useBannerTexture();
  const { cx, cz, d } = layout.hall;
  const bw = 13;
  const bh = bw * (H / W);
  const lift = 4.4; // bottom edge of the panel, high enough to clear the two-floor building
  const bulbs = useMemo(() => {
    const cols = ["#ff3b5c", "#ffbf5a", "#2bd98a", "#fff4d6"];
    return Array.from({ length: 28 }, (_, i) => ({ x: -bw / 2 + 0.25 + (i * (bw - 0.5)) / 27, c: new THREE.Color(cols[i % 4]).multiplyScalar(1.8) }));
  }, [bw]);
  if (!tex) return null;
  return (
    <group position={[cx - 3.6, 0, cz - d / 2 - 5]} rotation={[0, CAM_YAW, 0]}>
      {/* posts */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (bw / 2 - 1.2), lift / 2, -0.12]} castShadow>
          <cylinderGeometry args={[0.09, 0.11, lift, 12]} />
          <meshStandardMaterial color="#3a4256" roughness={0.7} metalness={0.3} />
        </mesh>
      ))}
      {/* frame + panel */}
      <mesh position={[0, lift + bh / 2, -0.09]} castShadow>
        <boxGeometry args={[bw + 0.24, bh + 0.24, 0.14]} />
        <meshStandardMaterial color="#1b2234" roughness={0.6} metalness={0.4} />
      </mesh>
      <mesh position={[0, lift + bh / 2, 0]}>
        <planeGeometry args={[bw, bh]} />
        <meshBasicMaterial map={tex} toneMapped={false} color={new THREE.Color(0.82, 0.82, 0.82)} />
      </mesh>
      {/* snow on top */}
      <mesh position={[0, lift + bh + 0.17, -0.09]}>
        <boxGeometry args={[bw + 0.34, 0.1, 0.26]} />
        <meshStandardMaterial color="#e6edf8" roughness={1} />
      </mesh>
      {/* string of lights along the top */}
      {bulbs.map((b, i) => (
        <mesh key={i} position={[b.x, lift + bh + 0.05 - (i % 2) * 0.05, 0.06]}>
          <sphereGeometry args={[0.05, 10, 8]} />
          <meshBasicMaterial color={b.c} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}
