"use client";
import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useLayoutEffect, useState } from "react";
import { EASE } from "@/lib/motion";
import { THEME_SWITCH } from "@/lib/decode";

// The CRT channel flick (globals.css, html.crt-switch): the old theme
// collapses into a bright line, a frame of static, and the new theme springs
// open. It's all View Transition pseudo-elements and CSS keyframes, so the
// page gets no extra layers to clean up; only the class is ours.
let latest = 0; // the newest transition's token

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

  const toggle = () => {
    const root = document.documentElement;
    const next = !root.classList.contains("dark");
    // Any text decode in flight settles now, before the old page is
    // captured: no text animates through a switch.
    window.dispatchEvent(new Event(THEME_SWITCH));
    const apply = () => {
      root.classList.toggle("dark", next);
      try {
        localStorage.setItem("theme", next ? "dark" : "light");
      } catch {}
      setDark(next);
    };

    // Reduced motion: an instant cut. theme-cut freezes the colour
    // transitions until the new theme has been styled (two frames).
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      root.classList.add("theme-cut");
      apply();
      requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("theme-cut")));
      return;
    }
    // No View Transitions: the plain 0.45s cross-fade.
    if (!document.startViewTransition) {
      apply();
      return;
    }

    // A quick second click skips the first transition; only the latest
    // transition may clear crt-switch, so the first one's end can't strip
    // it from the second flick.
    const token = ++latest;
    // crt-switch freezes the colour transitions, so the new snapshot is
    // already the final theme, and hands the root pseudos to the flick.
    root.classList.add("crt-switch");
    const vt = document.startViewTransition(apply);
    vt.finished.finally(() => {
      if (token === latest) root.classList.remove("crt-switch");
    });
  };

  const showMoon = mounted && dark;

  return (
    <motion.button
      type="button"
      onClick={toggle}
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
