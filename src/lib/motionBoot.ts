/* Kept outside any "use client" module: a constant exported from a client module is not readable in a server layout. */
/**
 * Runs before first paint: marks the page as motion-driven (reveal classes hide content until it is in view), unless
 * reduced motion is asked for. A fallback reveals everything after 1.5 s, so nothing stays hidden if the app never boots or
 * the tab is in the background.
 */
export const MOTION_BOOT =
  "(function(){try{if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;var d=document.documentElement;d.classList.add('motion');setTimeout(function(){if(window.__qsMotion)return;document.querySelectorAll('[data-reveal]').forEach(function(e){e.classList.add('in')})},1500)}catch(e){}})();";
