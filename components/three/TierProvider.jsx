"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import LayoutAnchor from "./LayoutAnchor";
import { tierFromSignals, tierOverride } from "@/lib/deviceTier";
import { onReveal } from "@/lib/motion";
import { useReducedMotion } from "@/lib/useReducedMotion";

// The device tier for the whole site (lib/deviceTier.js has the rules).
// "pending" on the server and until the signals are read after mount, so
// the server HTML and the hydration render both show the scenes' fallbacks.
// Then: the device signals (memory, cores, reduced motion, WebGL) decide
// "full", "lite" or "none", on whatever page the visitor lands on. On "full"
// the Stage mounts once a page has a scene (wantStage) and times that
// scene's first frames (reportFrameMs), which may drop the tier to "lite";
// a stage that fails (a lost WebGL context, or an error inside the canvas:
// stageLost) drops it for good. A page with no scene never mounts the Stage,
// so nothing there is timed: the probe only ever times a scene running.
const TierContext = createContext("pending");
const LayoutContext = createContext(null);
const ReadyContext = createContext(false);
const ControlContext = createContext(null);

export const useTier = () => useContext(TierContext);

// The tier the pinned sections' layout follows (Selected Work's arc or deck,
// the Lens's curve or flat strip): the first "full" or "lite" decided in this
// document, null until then (and for a visitor whose first decision is
// "none"). It never changes after: a later drop (the frame probe, a lost
// context) switches the 3D off but keeps the layout, so the page never
// re-flows under a reader, and Home rendered again after a page change (Back
// to a place below #work) has the layout it was left with. Its first value
// moves the page below #work: LayoutAnchor keeps the visitor's place.
export const useLayoutTier = () => useContext(LayoutContext);

// True once the tier is "full", the first page has been revealed and a page
// has a scene: the 3D code (the Stage's and every scene's) loads only then,
// so it never competes with the first paint, and a page without 3D never
// loads it. Once true it stays (the Stage outlives page changes).
export const useStageReady = () => useContext(ReadyContext);

// The 3D side's channel back:
//   wantStage(): a SceneView is mounted (a page with 3D);
//   reportFrameMs(ms), stageLost(): the Stage's frame probe and failures;
//   trackScene(el) -> untrack: a live scene's box (it has drawn its first
//     frame), for the Stage to watch;
//   watchScenes({ add(el), delete(el) }) -> unwatch: the Stage's side of it.
export const useTierControl = () => useContext(ControlContext);

const REDUCED = "(prefers-reduced-motion: reduce)";

// Can this browser open the context the renderer needs? three asks for
// WebGL 2 only, so a WebGL 1 browser gets no 3D. The probe context is
// released at once: phones cap how many a page may hold.
function hasWebGL2() {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return false;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

export default function TierProvider({ children }) {
  const [tier, setTier] = useState("pending");
  const [layoutTier, setLayoutTier] = useState(null);
  const [revealed, setRevealed] = useState(false);
  const [wanted, setWanted] = useState(false);
  const probe = useRef({ frameMs: undefined, lost: false, override: undefined, webgl: undefined });
  const scenes = useRef({ els: new Set(), watchers: new Set() });
  // Re-decides if the visitor turns reduced motion on or off. Its value
  // is only a dependency: the hydration render reads `false`, so the
  // decision reads the media query itself.
  const reducedPref = useReducedMotion();

  const decide = useCallback(() => {
    const p = probe.current;
    const reduced = window.matchMedia(REDUCED).matches;
    if (!reduced && p.webgl === undefined) p.webgl = hasWebGL2();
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

  // The first "full" or "lite" is the layout's, for good.
  useEffect(() => {
    if (tier === "full" || tier === "lite") setLayoutTier((t) => t ?? tier);
  }, [tier]);

  // The first reveal only: the stage outlives page changes.
  useEffect(() => onReveal(() => setRevealed(true)), []);

  const control = useMemo(
    () => ({
      wantStage() {
        setWanted(true);
      },
      reportFrameMs(ms) {
        probe.current.frameMs = ms;
        // For tests and debugging: the probe ran, and what it timed.
        document.documentElement.dataset.frameProbe = ms.toFixed(1);
        setTier(decide());
      },
      stageLost() {
        probe.current.lost = true;
        setTier(decide());
      },
      trackScene(el) {
        const s = scenes.current;
        s.els.add(el);
        for (const w of s.watchers) w.add(el);
        return () => {
          s.els.delete(el);
          for (const w of s.watchers) w.delete(el);
        };
      },
      watchScenes(watcher) {
        const s = scenes.current;
        for (const el of s.els) watcher.add(el);
        s.watchers.add(watcher);
        return () => s.watchers.delete(watcher);
      },
    }),
    [decide]
  );

  return (
    <ControlContext.Provider value={control}>
      <TierContext.Provider value={tier}>
        <LayoutContext.Provider value={layoutTier}>
          <ReadyContext.Provider value={tier === "full" && revealed && wanted}>
            <LayoutAnchor layoutTier={layoutTier}>{children}</LayoutAnchor>
          </ReadyContext.Provider>
        </LayoutContext.Provider>
      </TierContext.Provider>
    </ControlContext.Provider>
  );
}
