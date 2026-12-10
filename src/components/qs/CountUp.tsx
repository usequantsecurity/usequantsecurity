"use client";

import { useEffect, useRef, useState } from "react";

/* Rolls a real number up from 0 once, when it first scrolls into view (700 ms). Never used for a value that is not loaded. */
export function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  const [n, setN] = useState(value);
  const ref = useRef<HTMLSpanElement>(null);
  const done = useRef(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || done.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setN(0);
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting || done.current) return;
      done.current = true;
      io.disconnect();
      const t0 = performance.now();
      const tick = (t: number) => {
        const p = Math.min(1, (t - t0) / 700);
        setN(value * (1 - (1 - p) ** 3));
        if (p < 1) requestAnimationFrame(tick);
        else setN(value);
      };
      requestAnimationFrame(tick);
    });
    io.observe(el);
    const fallback = setTimeout(() => {
      if (!done.current) {
        done.current = true;
        setN(value);
      }
    }, 2500);
    return () => {
      io.disconnect();
      clearTimeout(fallback);
    };
  }, [value]);
  return <span ref={ref}>{format(n)}</span>;
}
