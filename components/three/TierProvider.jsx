"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { tierFromSignals, tierOverride } from "@/lib/deviceTier";
import { useReducedMotion } from "@/lib/useReducedMotion";

// The device tier for the whole site (lib/deviceTier.js has the rules).
// "pending" on the server and until the signals are read after mount, so
// the server HTML and the hydration render both show the scenes' fallbacks.
// Then: the device signals decide "full", "lite" or "none"; on "full" the
// Stage mounts and times its first frames (reportFrameMs), which may drop
// the tier to "lite"; a lost WebGL context (contextLost) drops it for good.
const TierContext = createContext("pending");
const ControlContext = createContext(null);

export const useTier = () => useContext(TierContext);

// The Stage's channel back: { reportFrameMs(ms), contextLost() }.
export const useTierControl = () => useContext(ControlContext);

const REDUCED = "(prefers-reduced-motion: reduce)";

// Can this browser open a WebGL context at all? The probe context is
// released at once: phones cap how many a page may hold.
function hasWebGL() {
  try {
    const gl = document.createElement("canvas").getContext("webgl2") ?? document.createElement("canvas").getContext("webgl");
    if (!gl) return false;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

export default function TierProvider({ children }) {
  const [tier, setTier] = useState("pending");
  const probe = useRef({ frameMs: undefined, lost: false, override: undefined, webgl: undefined });
  // Re-decides if the visitor turns reduced motion on or off. Its value
  // is only a dependency: the hydration render reads `false`, so the
  // decision reads the media query itself.
  const reducedPref = useReducedMotion();

  const decide = useCallback(() => {
    const p = probe.current;
    const reduced = window.matchMedia(REDUCED).matches;
    if (!reduced && p.webgl === undefined) p.webgl = hasWebGL();
    const device = p.override
      ? {} // an override skips the device check, never reduced motion or WebGL
      : { memoryGb: navigator.deviceMemory, cores: navigator.hardwareConcurrency, frameMs: p.frameMs };
    const base = tierFromSignals({ ...device, reduced, webgl: !reduced && p.webgl });
    if (base === "none") return "none";
    if (p.lost) return "lite";
    return p.override ?? base;
  }, []);

  useEffect(() => {
    // Read once, on arrival: a later page change drops the query.
    if (probe.current.override === undefined) probe.current.override = tierOverride(window.location.search);
    setTier(decide());
  }, [decide, reducedPref]);

  const control = useMemo(
    () => ({
      reportFrameMs(ms) {
        probe.current.frameMs = ms;
        setTier(decide());
      },
      contextLost() {
        probe.current.lost = true;
        setTier(decide());
      },
    }),
    [decide]
  );

  return (
    <ControlContext.Provider value={control}>
      <TierContext.Provider value={tier}>{children}</TierContext.Provider>
    </ControlContext.Provider>
  );
}
