"use client";

import { useLayoutEffect, useRef } from "react";

/* A figure that counts up on arrival, for the ending's result row. */

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

const fmt = (n: number, decimals: number) => n.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

/* A number that counts from zero to `to` once, on mount, with thousands grouped ("4,537"). It renders
   the true value, so reduced motion (and anything that reads the page without running it) shows the
   real figure. */
export function Count({ to, decimals = 0, delay = 0, ms = 1100 }: { to: number; decimals?: number; delay?: number; ms?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const show = (n: number) => (el.textContent = fmt(n, decimals));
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
  return <span ref={ref}>{fmt(to, decimals)}</span>;
}
