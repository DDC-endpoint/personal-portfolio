"use client";
import { useSyncExternalStore } from "react";

// The zoom's state between the page transition (PageTransitions.jsx), the
// zoom links and targets (ZoomLink.jsx) and the arc's bridge
// (components/work/SelectedWork.jsx). Plan Task 25, docs/v5/design.md § 5.4.
//
// armed: the slug whose shared element may pair up in the next navigation,
// or null. A pair forms only between two elements whose share class isn't
// "none" (React's <ViewTransition>), so every zoom element shares as "zoom"
// only while its slug is armed. A zoom (or Back/Forward across one) arms its
// slug; anything the curtain takes disarms it, so no shot ever flies over the
// curtain. Subscribers re-render synchronously, before the navigation's own
// (transition) render commits.

let armed = null;
let subs = new Set();
const emit = () => {
  for (const fn of subs) fn();
};

export function arm(slug) {
  if (armed === slug) return;
  armed = slug;
  emit();
}
export function disarm() {
  arm(null);
}
export const armedSlug = () => armed;

const subscribe = (fn) => {
  subs.add(fn);
  return () => subs.delete(fn);
};
// The armed slug; null in the server HTML and while hydrating.
export const useArmed = () => useSyncExternalStore(subscribe, armedSlug, () => null);

// Where a Back or Forward across a zoom should land ({ path, top }), set by
// the controller at popstate and taken by ZoomLanding during the commit that
// brings the page in, before the transition's new snapshot.
let landing = null;
export function setLanding(next) {
  landing = next;
}
export const clearLanding = () => {
  landing = null;
};
export function takeLanding(path) {
  if (!landing || landing.path !== path) return null;
  const out = landing;
  landing = null;
  return out;
}

// The page transition's controller, while mounted: zoom(href, slug) records a
// zoom about to navigate and arms it (false: it can't now, a transition is
// running or the intro is up, and the link mustn't navigate); curtain(href)
// opens href through the curtain instead.
let nav = null;
export function registerNav(api) {
  nav = api;
  return () => {
    if (nav === api) nav = null;
  };
}
export const getNav = () => nav;

// Can this visit zoom? View transitions, with motion allowed (reduced motion
// and forced colours take the curtain's still path: an instant swap).
export const canZoom = () =>
  typeof document !== "undefined" &&
  typeof document.startViewTransition === "function" &&
  !window.matchMedia("(prefers-reduced-motion: reduce), (forced-colors: active)").matches;

// The browser's own scroll restoration. On a Back or Forward across a zoom the
// browser mustn't restore the page's scroll itself: it does so before the
// popstate event, moving the page on screen before the zoom's first snapshot
// (ZoomLanding puts the page where it was left instead). So a zoom holds it
// "manual" for the entries it touches (a pushed entry inherits the mode) and
// hands it back ("auto") as the document goes away (pagehide), which is when
// the entry's mode matters to the browser's own restore: a reload, or a
// return from another site, keeps its scroll.
let held = false;
export function scrollRestoration(mode) {
  try {
    window.history.scrollRestoration = mode;
  } catch {
    // read-only somewhere: the zoom still runs
  }
}
export function holdScroll() {
  held = true;
  scrollRestoration("manual");
}
export const isHeld = () => held;

// Runs `fn` once React's view transition (if one is running) has finished,
// and at the latest `max` ms on. A navigation's view transition is the
// document's active one; React runs the passive effects of a transition's
// commit (where this is called from) after it has finished, so there is
// usually none left and `fn` runs at once. Returns a function that calls it
// off.
export function afterViewTransition(fn, max = 2000) {
  let done = false;
  const once = () => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    fn();
  };
  const timer = setTimeout(once, max);
  const vt = document.activeViewTransition;
  if (vt?.finished) vt.finished.then(once, once);
  else queueMicrotask(once);
  return () => {
    done = true;
    clearTimeout(timer);
  };
}
