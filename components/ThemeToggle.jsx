"use client";
import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { EASE } from "@/lib/motion";
import { inkCoverSize, inkMask } from "@/lib/inkMask";

// The ink flood: the new theme spreads out of the toggle through an ink-blot
// mask on the View Transition's new snapshot (globals.css, html.ink-switch).
const INK_MS = 1400;
const INK_EASE = [0.5, 0.1, 0.3, 1]; // cubic-bezier of the flood's growth
const STEPS = 60; // keyframes sampled from INK_EASE (see floodFrames)
const EDGE_MS = 650; // how long the scanline / RGB-split edge shows
// The edge band, in mask-size px. The blot's body edge sits at ~0.2-0.45 of
// the mask's side, so these read as ~15-30 px and ~4-9 px on screen. Fixed
// widths, not a fraction of the blot, so the band is as clear near the
// toggle as across the page.
const BAND = 72; // the scanline band riding just inside the flood's edge
const SPLIT = 20; // the red copy runs this far ahead of the electric one
let latest = 0; // the newest transition's token
let current = null; // the live edge layer

// y of a CSS cubic-bezier at x (bisection on the curve's x).
function bezierAt([x1, y1, x2, y2], x) {
  if (x <= 0 || x >= 1) return x <= 0 ? 0 : 1;
  const at = (t, p1, p2) => 3 * (1 - t) * (1 - t) * t * p1 + 3 * (1 - t) * t * t * p2 + t * t * t;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i += 1) {
    const m = (lo + hi) / 2;
    if (at(m, x1, x2) < x) lo = m;
    else hi = m;
  }
  return at((lo + hi) / 2, y1, y2);
}

// The flood's mask side at each keyframe, sampled from INK_EASE and played
// linearly between samples, so the edge rings can sit a fixed number of px
// inside the flood's edge in every frame (one eased pair of sizes can't).
function floodFrames(size) {
  return Array.from({ length: STEPS + 1 }, (_, i) => ({ offset: i / STEPS, s: size * bezierAt(INK_EASE, i / STEPS) }));
}

// A blot mask of side s centred on (x, y): its CSS size and position.
const blot = (s, x, y) => [`${s}px ${s}px`, `${x - s / 2}px ${y - s / 2}px`];

// Parse the blot's SVG ahead of the first click, so the first flood
// doesn't pay for it on its opening frame.
let warmed = false;
function warmInk() {
  if (warmed || typeof document === "undefined" || !document.startViewTransition) return;
  warmed = true;
  const { url } = inkMask();
  document.documentElement.style.setProperty("--ink-mask", url);
  const img = new Image();
  img.src = url.slice(5, -2); // url("…") → …
  img.decode?.().catch(() => {});
}

// Run before the browser paints on the client (avoids a one-frame icon flash
// where dark-mode visitors briefly see the sun), but fall back to useEffect on
// the server to avoid the SSR useLayoutEffect warning.
const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

export default function ThemeToggle() {
  // `mounted` guards against hydration mismatch: server + first client render
  // both show the sun, then we sync to the real theme set by the no-flash script.
  const [mounted, setMounted] = useState(false);
  const [dark, setDark] = useState(false);

  useIsoLayoutEffect(() => {
    setMounted(true);
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  const button = useRef(null);

  const toggle = () => {
    const root = document.documentElement;
    const next = !root.classList.contains("dark");
    const apply = () => {
      root.classList.toggle("dark", next);
      try {
        localStorage.setItem("theme", next ? "dark" : "light");
      } catch {}
      setDark(next);
    };

    // No View Transitions, or reduced motion: the plain 0.45s cross-fade.
    if (!document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      apply();
      return;
    }

    warmInk();
    const b = button.current.getBoundingClientRect();
    const x = b.left + b.width / 2;
    const y = b.top + b.height / 2;
    const reach = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    const frames = floodFrames(inkCoverSize(reach));

    // A quick second click skips the first transition; drop its leftovers so
    // the edge's view-transition name is never held twice, and only the latest
    // transition may clear ink-switch.
    current?.remove();
    const token = ++latest;

    // ink-switch: freezes the colour transitions so the new snapshot is
    // already the final theme, and hands the root pseudos to the mask.
    root.classList.add("ink-switch");
    let edge = null;
    let rings = [];
    const vt = document.startViewTransition(() => {
      apply();
      // The edge layer joins the new snapshot (see globals.css, .ink-edge).
      edge = current = document.createElement("div");
      edge.className = "ink-edge";
      rings = ["red", "blue"].map((c) => {
        const r = document.createElement("div");
        r.className = `ink-edge-ring ink-edge-${c}`;
        edge.appendChild(r);
        return r;
      });
      root.appendChild(edge);
    });
    vt.ready
      .then(() => {
        const opts = { duration: INK_MS, easing: "linear", fill: "forwards" };
        // The flood, and its edge from the same samples. Each ring is the
        // blot at the flood's size minus the blot BAND px smaller (mask
        // exclude), so it hugs the flood's edge all the way out. The red ring
        // runs SPLIT px ahead (growing in over the first ~200 px), so the
        // split is a red fringe leading the electric band on every side of
        // the wave, not only where the edge is upright.
        const ring = (lead) =>
          frames.map(({ offset, s }) => {
            const outer = s + lead * Math.min(1, s / 200);
            const [os, op] = blot(outer, x, y);
            const [is, ip] = blot(Math.max(0, outer - BAND), x, y);
            return { offset, maskSize: `${os}, ${is}`, maskPosition: `${op}, ${ip}` };
          });
        rings.forEach((r, i) => r.animate(ring(i === 0 ? SPLIT : 0), opts));
        // Full strength for the first half, gone by EDGE_MS; the layers are
        // removed when the fade ends.
        edge
          ?.animate([{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0 }], { duration: EDGE_MS, easing: "ease-in", fill: "forwards" })
          .finished.then(() => edge.remove())
          .catch(() => {});
        root.animate(
          frames.map(({ offset, s }) => {
            const [maskSize, maskPosition] = blot(s, x, y);
            return { offset, maskSize, maskPosition };
          }),
          { ...opts, pseudoElement: "::view-transition-new(root)" }
        );
      })
      .catch(() => {});
    vt.finished.finally(() => {
      edge?.remove();
      if (token === latest) root.classList.remove("ink-switch");
    });
  };

  const showMoon = mounted && dark;

  return (
    <motion.button
      ref={button}
      type="button"
      onClick={toggle}
      onPointerEnter={warmInk}
      onFocus={warmInk}
      whileTap={{ scale: 0.88 }}
      aria-label={showMoon ? "Switch to light mode" : "Switch to dark mode"}
      title={showMoon ? "Light mode" : "Dark mode"}
      className="relative grid place-items-center w-8 h-8 rounded-full border border-ink/25 text-ink transition-colors duration-300 hover:border-electric hover:text-electric"
    >
      <AnimatePresence mode="wait" initial={false}>
        {showMoon ? (
          <motion.svg
            key="moon"
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ rotate: -70, scale: 0, opacity: 0 }}
            animate={{ rotate: 0, scale: 1, opacity: 1 }}
            exit={{ rotate: 70, scale: 0, opacity: 0 }}
            transition={{ duration: 0.32, ease: EASE }}
          >
            <path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z" />
          </motion.svg>
        ) : (
          <motion.svg
            key="sun"
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ rotate: -70, scale: 0, opacity: 0 }}
            animate={{ rotate: 0, scale: 1, opacity: 1 }}
            exit={{ rotate: 70, scale: 0, opacity: 0 }}
            transition={{ duration: 0.32, ease: EASE }}
          >
            <circle cx="12" cy="12" r="4.2" />
            <path d="M12 2v2.2M12 19.8V22M4.22 4.22l1.56 1.56M18.22 18.22l1.56 1.56M2 12h2.2M19.8 12H22M4.22 19.78l1.56-1.56M18.22 5.78l1.56-1.56" />
          </motion.svg>
        )}
      </AnimatePresence>
    </motion.button>
  );
}
