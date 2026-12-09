"use client";

import { useLayoutEffect, useRef, type CSSProperties } from "react";

/* Small pieces of the last slides: a figure that counts up on arrival, and the closing snow. */

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

/* A number that counts from zero to `to` once, on mount. It renders the true value, so reduced
   motion (and anything that reads the page without running it) shows the real figure. */
export function Count({ to, decimals = 0, delay = 0, ms = 1100 }: { to: number; decimals?: number; delay?: number; ms?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const show = (n: number) => (el.textContent = n.toFixed(decimals));
    show(0);
    const t0 = performance.now() + delay;
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - t0) / ms));
      show(easeOut(t) * to);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      show(to);
    };
  }, [to, decimals, delay, ms]);
  return <span ref={ref}>{to.toFixed(decimals)}</span>;
}

/* Deterministic 0..1 noise (no Math.random in render). */
const noise = (i: number, k: number) => {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

const FLAKES = Array.from({ length: 70 }, (_, i) => {
  const size = 2 + Math.round(noise(i, 1) * 4);
  const secs = 11 + noise(i, 2) * 10;
  return {
    left: `${(noise(i, 3) * 100).toFixed(2)}%`,
    size,
    opacity: (0.12 + 0.38 * noise(i, 4) * (size / 6)).toFixed(2),
    blur: size > 4 ? 0.6 : 0,
    secs: secs.toFixed(2),
    /* A negative delay starts each flake part way down, so the snow is already falling on arrival. */
    at: (-noise(i, 5) * secs).toFixed(2),
    drift: `${Math.round((noise(i, 6) - 0.5) * 80)}px`,
  };
});

export const SNOW_CSS = `
@keyframes closing-snow { from { transform: translate3d(0, -20px, 0) } to { transform: translate3d(var(--drift), 1110px, 0) } }
`;

/* Slow, sparse snow over the whole stage, behind the words. Place it inside a Slide: it reaches
   past the content box to the stage's edges. */
export function Snow() {
  return (
    <div aria-hidden className="pointer-events-none absolute -top-[128px] -right-[120px] -bottom-[104px] -left-[120px] overflow-hidden">
      {FLAKES.map((f, i) => (
        <span
          key={i}
          className="absolute -top-[10px] rounded-full bg-white"
          style={
            {
              left: f.left,
              width: f.size,
              height: f.size,
              opacity: f.opacity,
              filter: f.blur ? `blur(${f.blur}px)` : undefined,
              animation: `closing-snow ${f.secs}s linear ${f.at}s infinite`,
              "--drift": f.drift,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
