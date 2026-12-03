"use client";
import { Component } from "react";
import { getLenis } from "@/lib/lenis";
import { hashTarget, targetTop } from "@/lib/scrollTarget";

// Keeps the page where the visitor is looking when the pinned sections first
// take their layout (V5 final review I1). The server HTML and the hydration
// render have Selected Work and the Lens in their short "static" layout; the
// layout tier (TierProvider → useLayoutTier) is decided after mount, and the
// arc, the Lens viewfinder (and, less, the phone deck) then add up to thousands of px
// of pinned track. By then the browser has already scrolled to the URL's
// #target or restored a reload's scroll, into the short page: without this,
// everything below #work would land screens off.
//
// Manual scroll anchoring for that one commit (the layout tier is set once
// per document; Home rendered again after a page change has the final
// layout in its first commit, so the page transition's Back lands right on
// its own). Just before React writes it to the DOM (getSnapshotBeforeUpdate)
// the anchor's place on screen is read; just after (componentDidUpdate:
// after the sections' own layout effects, before the frame is painted) the
// page is scrolled, through Lenis (resized first: it clamps to the page
// height it last measured), to:
//   - a reload, or Back/Forward into this document from elsewhere, that the
//     visitor hasn't scrolled since: where they left it. The browser restores
//     a scroll into the short page, by its own rules (Chrome on a desktop
//     keeps the element that was at the top there; a phone keeps the raw
//     offset), so the place is saved on pagehide instead (`SAVED`): the block
//     that was at the top of the screen and how far into it;
//   - a first load with a #target the visitor hasn't scrolled away from (no
//     wheel, touch or key yet): the target, below the nav
//     (lib/scrollTarget.js → targetTop), as a link to it from another page
//     lands it;
//   - otherwise: the block (a child of <main>, the footer) at the top of the
//     screen, kept where it was.
// When nothing above the screen changed, nothing scrolls.
const BLOCKS = "main > *, footer";
const INPUTS = ["wheel", "touchstart", "keydown"];
const SAVED = "ddc-scroll";

// The first block still on screen (its bottom below the top by more than a
// rounding error), its place in the page's blocks, and where its top is.
function topBlock() {
  const blocks = document.querySelectorAll(BLOCKS);
  for (let i = 0; i < blocks.length; i++) {
    const r = blocks[i].getBoundingClientRect();
    if (r.bottom > 1) return { el: blocks[i], index: i, top: r.top };
  }
  return null;
}

// Where this document's entry was left, if this load came back to it. Read
// once per document (a remount, React's dev double mount for one, gets the
// same answer).
let arrival;
function savedPlace() {
  if (arrival !== undefined) return arrival;
  arrival = null;
  let saved = null;
  try {
    saved = JSON.parse(sessionStorage.getItem(SAVED) ?? "null");
    sessionStorage.removeItem(SAVED);
  } catch {
    return null;
  }
  const type = performance.getEntriesByType?.("navigation")?.[0]?.type;
  if (saved && saved.href === window.location.href && (type === "reload" || type === "back_forward")) arrival = saved;
  return arrival;
}

function pickAnchor(untouched, saved) {
  if (untouched && saved) {
    const el = document.querySelectorAll(BLOCKS)[saved.index];
    if (el) return { el, top: el.getBoundingClientRect().top, into: saved.into };
  }
  const target = untouched && hashTarget(window.location.hash);
  if (target) return { el: target, top: target.getBoundingClientRect().top, hash: window.location.hash };
  return topBlock();
}

function scrollNow(y) {
  const lenis = getLenis();
  if (lenis) {
    lenis.resize();
    lenis.scrollTo(y, { immediate: true, force: true });
  } else window.scrollTo({ top: y, behavior: "instant" });
}

export default class LayoutAnchor extends Component {
  // Has the visitor moved the page themselves yet?
  touched = false;
  saved = null;
  touch = () => {
    this.touched = true;
    this.unlisten();
  };
  unlisten = () => {
    for (const t of INPUTS) window.removeEventListener(t, this.touch, { capture: true });
  };
  save = () => {
    const at = topBlock();
    if (!at) return;
    try {
      sessionStorage.setItem(SAVED, JSON.stringify({ href: window.location.href, index: at.index, into: -at.top }));
    } catch {
      // storage refused: a reload just keeps the browser's own restore
    }
  };

  componentDidMount() {
    this.saved = savedPlace();
    for (const t of INPUTS) window.addEventListener(t, this.touch, { capture: true, passive: true });
    window.addEventListener("pagehide", this.save);
  }

  componentWillUnmount() {
    this.unlisten();
    window.removeEventListener("pagehide", this.save);
  }

  getSnapshotBeforeUpdate(prev) {
    if (prev.layoutTier !== null || this.props.layoutTier === null) return null;
    const anchor = pickAnchor(!this.touched, this.saved);
    this.saved = null;
    return anchor;
  }

  componentDidUpdate(prev, state, anchor) {
    if (!anchor?.el.isConnected) return;
    const now = anchor.el.getBoundingClientRect().top;
    if (anchor.into !== undefined) return scrollNow(now + window.scrollY + anchor.into);
    const moved = now - anchor.top;
    if (Math.abs(moved) < 1) return;
    scrollNow(anchor.hash ? (targetTop(anchor.hash) ?? window.scrollY) : window.scrollY + moved);
  }

  render() {
    return this.props.children;
  }
}
