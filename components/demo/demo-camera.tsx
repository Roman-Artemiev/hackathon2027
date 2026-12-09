"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useScenario } from "@/lib/store";

// The guided demo's camera. While the demo runs, the whole app glides and zooms toward the part of
// the story on screen (the storm on the map, the question, each part of Rudolph's answer, the Grinch
// on the map, the Roll back button), then pulls back out for the fix: one slow eased move per beat,
// like a screen recording, never a cut. The demo's own overlay (cursor, highlight, step label) sits
// outside the camera, so it stays crisp, and its getBoundingClientRect maths keeps working because
// those rects already include the camera's transform.

type Shot = { target: string; zoom: number } | null;

let shot: Shot = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

/** How long one camera move takes. The demo waits about this long before acting on a new spot. */
export const CAMERA_MS = 1100;

export const camera = {
  /** Glide to the element marked data-demo={target} ("input" means the chat box) at `zoom`. */
  focus(target: string, zoom = 1.4) {
    shot = { target, zoom };
    emit();
  },
  /** Back to the whole app. */
  reset() {
    shot = null;
    emit();
  },
};

function findIn(root: HTMLElement, target: string): Element | null {
  if (target === "input") return root.querySelector('[data-demo="chat"] textarea, [data-demo="chat"] input');
  return root.querySelector(`[data-demo="${target}"]`);
}

type View = { x: number; y: number; s: number };
const WHOLE: View = { x: 0, y: 0, s: 1 };

export function DemoCamera({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>(WHOLE);
  const running = useScenario((s) => s.demo.running);

  useEffect(() => {
    const aim = () => {
      const el = ref.current;
      if (!el || !shot || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return setView(WHOLE);
      const node = findIn(el, shot.target);
      if (!node) return;
      // The node's rect in the camera's own space: undo the transform as it is right now (mid-move
      // included), so a new shot can start while the last one is still gliding.
      const live = getComputedStyle(el).transform;
      const undo = new DOMMatrixReadOnly(live === "none" ? undefined : live).inverse();
      const r = node.getBoundingClientRect();
      const a = undo.transformPoint(new DOMPoint(r.left, r.top));
      const b = undo.transformPoint(new DOMPoint(r.right, r.bottom));
      const W = el.clientWidth;
      const H = el.clientHeight;
      const s = shot.zoom;
      // Centre the node, then clamp so the zoomed app always covers the window (no empty edges).
      const clamp = (v: number, min: number) => Math.min(0, Math.max(min, v));
      setView({ s, x: clamp(W / 2 - ((a.x + b.x) / 2) * s, W - W * s), y: clamp(H / 2 - ((a.y + b.y) / 2) * s, H - H * s) });
    };
    subs.add(aim);
    return () => {
      subs.delete(aim);
    };
  }, []);

  // A demo that ends or is skipped always lands back on the whole app.
  useEffect(() => {
    if (!running) camera.reset();
  }, [running]);

  // Dev only: lets a test drive the camera without running the demo (which touches real services).
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    (window as unknown as { __demoCamera?: typeof camera }).__demoCamera = camera;
  }, []);

  const still = view.s === 1 && view.x === 0 && view.y === 0;
  return (
    <div
      ref={ref}
      className="h-full origin-top-left"
      style={{
        // `none` at rest, so nothing about the app changes outside the demo (a transform would make
        // this box the reference for every position: fixed element inside it).
        transform: still ? "none" : `translate(${view.x}px, ${view.y}px) scale(${view.s})`,
        transition: `transform ${CAMERA_MS}ms cubic-bezier(.45,0,.15,1)`,
      }}
    >
      {children}
    </div>
  );
}
