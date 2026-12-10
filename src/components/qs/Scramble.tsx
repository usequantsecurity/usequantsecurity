"use client";

import { useEffect, useState } from "react";

/*
 * Resolves a real hex string from scrambled characters, left to right (~900 ms). Only ever called with a value that already
 * exists; under reduced motion it shows the value at once.
 */
export function Scramble({ value, ms = 900, className = "" }: { value: string; ms?: number; className?: string }) {
  const [shown, setShown] = useState(value);
  useEffect(() => {
    let raf = 0;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      raf = requestAnimationFrame(() => setShown(value));
      return () => cancelAnimationFrame(raf);
    }
    const hex = "0123456789abcdef";
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      const fixed = Math.floor(value.length * p);
      let s = value.slice(0, fixed);
      for (let i = fixed; i < value.length; i++) s += value[i] === "x" && i === 1 ? "x" : hex[(Math.random() * 16) | 0];
      setShown(s);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return <span className={className}>{shown}</span>;
}
