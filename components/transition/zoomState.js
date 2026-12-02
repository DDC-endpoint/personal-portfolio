"use client";

// The zoom's state between the page transition (PageTransitions.jsx), the
// zoom links and targets (ZoomLink.jsx), the flight (zoomFlight.js) and the
// arc's bridge (components/work/SelectedWork.jsx). Plan Task 25,
// docs/v5/design.md § 5.4.
//
// armed: the slug a zoom (or Back/Forward across one) is bringing in, or
// null. The page it brings in reads it once, as it mounts: the case study's
// hero is simply there (no mask wipe), and the card a zoom Back lands on is
// in place at once. Anything the curtain takes disarms it.

let armed = null;

export function arm(slug) {
  armed = slug;
}
export function disarm() {
  armed = null;
}
// The armed slug. Read in a component's first render only (a useState
// initialiser): it's null in the server HTML and while hydrating (the first
// load never has a zoom armed), so the two always agree.
export const armedSlug = () => armed;

// Where a page brought in by a zoom should land ({ path, top }), set by the
// controller (a zoom link, or Back/Forward across a zoom) and taken by
// ZoomLanding during the commit that brings the page in, before it paints.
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

// The page transition's controller, while mounted: zoom(href, slug, source)
// records a zoom about to navigate, arms it and launches its flight from
// `source` (false: it can't now, a transition is running or the intro is up,
// and the link mustn't navigate); curtain(href) opens href through the
// curtain instead.
let nav = null;
export function registerNav(api) {
  nav = api;
  return () => {
    if (nav === api) nav = null;
  };
}
export const getNav = () => nav;

// Can this visit zoom? Motion allowed, and the Web Animations API (the
// flight's). Reduced motion and forced colours take the curtain's still path:
// an instant swap.
export const canZoom = () =>
  typeof document !== "undefined" &&
  typeof Element.prototype.animate === "function" &&
  !window.matchMedia("(prefers-reduced-motion: reduce), (forced-colors: active)").matches;

// The browser's own scroll restoration. On a Back or Forward across a zoom the
// browser mustn't restore the page's scroll itself: it does so before the
// popstate event, moving the page on screen under the zoom's source before
// the flight has measured it (ZoomLanding puts the page where it was left
// instead). So a zoom holds it "manual" for the entries it touches (a pushed
// entry inherits the mode) and hands it back ("auto") as the document goes
// away (pagehide), which is when the entry's mode matters to the browser's
// own restore: a reload, or a return from another site, keeps its scroll.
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
