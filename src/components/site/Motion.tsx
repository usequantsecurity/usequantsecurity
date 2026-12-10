"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

declare global {
  interface Window {
    __qsMotion?: boolean;
  }
}

/*
 * Reveal on scroll. Elements are hidden only under html.motion (set before paint by MOTION_BOOT) and shown here; a fallback
 * timer shows everything if an observer never fires (hidden tab). Grids stagger their children through --d.
 */
export function Motion() {
  const path = usePathname();
  useEffect(() => {
    window.__qsMotion = true;
    const root = document.documentElement;
    if (!root.classList.contains("motion")) return;
    const show = (el: Element) => el.classList.add("in");
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            show(e.target);
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: "0px 0px -6% 0px", threshold: 0.04 },
    );
    const watch = () =>
      document.querySelectorAll("[data-reveal]:not(.in)").forEach((el) => {
        const parent = el.parentElement;
        if (parent?.hasAttribute("data-stagger") && !(el as HTMLElement).style.getPropertyValue("--d")) {
          const i = Array.prototype.indexOf.call(parent.children, el);
          (el as HTMLElement).style.setProperty("--d", `${Math.min(i, 8) * 70}ms`);
        }
        io.observe(el);
      });
    watch();
    const mo = new MutationObserver(watch);
    mo.observe(document.body, { childList: true, subtree: true });
    const onHidden = () => {
      if (document.hidden) document.querySelectorAll("[data-reveal]").forEach(show);
    };
    document.addEventListener("visibilitychange", onHidden);
    const fallback = setTimeout(() => document.querySelectorAll("[data-reveal]").forEach(show), 3000);
    return () => {
      io.disconnect();
      mo.disconnect();
      clearTimeout(fallback);
      document.removeEventListener("visibilitychange", onHidden);
    };
  }, [path]);
  return null;
}
