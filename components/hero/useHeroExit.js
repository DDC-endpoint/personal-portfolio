"use client";
import { useEffect } from "react";
import { getLenis, onLenis } from "@/lib/lenis";
import { HANDOFF_EVENT, SINK, exitAt, exitProgress } from "@/lib/heroExit";

// The hero's exit, scrubbed by the scroll (lib/heroExit.js holds the curve and
// the windows): the HUD fades, the headset draws down, the name sinks behind
// its masks, the ivory cover grows over the photo from the left with the
// electric block riding its edge, and the block flies on to About's first
// line. Scrolling back up reverses all of it. Transforms and opacity only.
//
// - Scroll source: Lenis's "scroll" event when the page has Lenis (it reports
//   native scrolls too, and it's the event the 3D stage redraws on, so the
//   headset's draw value is in place before its frame); a passive native
//   scroll listener on a page without it (reduced motion). Values are written
//   straight to the DOM, never through React state, and only when they change.
// - Layout is measured on mount and when the hero or the target resizes, never
//   in the scroll path (the block's flight is a fixed vector in the page).
// - The arrival owns the hero's transforms until its data-arrival is "done"
//   (components/hero/useHeroArrival.js); then these take over. A hero that
//   is scrolled before then is brought in line when it finishes.
// - Reduced motion: no exit animation, the hero rests; no handoff is needed,
//   because About's wipe is already done (and the handoff doesn't fire then).
// - "ddc:handoff" (window) fires when p first reaches the handoff point, from
//   a scroll callback, or on the first animation frame after mount for a page
//   that lands already past it (a deep link, restored scroll), never
//   synchronously in the mount effect (a listener may not be attached yet).
//   It re-arms when p drops back below, and doesn't fire while About's wipe
//   has played (#about [data-wipe="done"]).
// - The block flies to #about [data-handoff-target], else About's first
//   heading (Task 16 adds the target).
//
// `exit` is a ref the headset scene reads each frame ({ draw }, 1 at rest) and
// multiplies its draw-on by.
const REST = "";
const lerp = (a, b, t) => a + (b - a) * t;
// An element's place in the page from its offsets, which (unlike its rect)
// ignore the transforms of its ancestors: About's blocks arrive by Reveal's
// rise, and the flight must land where they come to rest.
function pagePos(el) {
  let x = 0, y = 0;
  for (let n = el; n; n = n.offsetParent) {
    x += n.offsetLeft;
    y += n.offsetTop;
  }
  return { x, y };
}

// The block's landing: About's [data-handoff-target], else its first heading.
const findTarget = () => document.querySelector("#about [data-handoff-target]") ?? document.querySelector("#about :is(h1, h2, h3)");

// Where WipeLines puts its block on the target's first line, so the flight
// lands exactly there and the wipe takes over with no jump (components/
// WipeLines.jsx: 0.6em wide, 1cap tall (0.7em without the unit), its bottom
// on the line's baseline, its left edge on the line's start). Measured the
// way WipeLines does it, in a hidden copy of the target's font and leading:
// the baseline from an empty inline-block's bottom, the cap from a 1cap box.
function wipeBlock(target, cs) {
  const fs = parseFloat(cs.fontSize) || 16;
  const lh = parseFloat(cs.lineHeight) || fs * 1.2;
  const probe = document.createElement("div");
  probe.setAttribute("aria-hidden", "true");
  probe.style.cssText = `position:absolute;visibility:hidden;pointer-events:none;left:0;top:0;white-space:nowrap;font:${cs.font};letter-spacing:${cs.letterSpacing};line-height:${lh}px`;
  const base = document.createElement("span");
  base.style.display = "inline-block";
  const cap = document.createElement("span");
  cap.style.cssText = `display:block;height:${CSS.supports("height", "1cap") ? "1cap" : "0.7em"}`;
  probe.append(base, cap);
  (target.parentElement ?? document.body).append(probe);
  const box = probe.getBoundingClientRect();
  const baseline = base.getBoundingClientRect().bottom - box.top;
  const h = cap.getBoundingClientRect().height;
  probe.remove();
  return { w: fs * 0.6, h: h || fs * 0.7, baseline: baseline || lh / 2 + fs * 0.35 };
}

export function useHeroExit(ref, exit) {
  useEffect(() => {
    const hero = ref.current;
    if (!hero) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const one = (sel) => hero.querySelector(sel);
    const el = {
      hud: one("[data-hud]"),
      lines: [...hero.querySelectorAll("[data-hero-line]")],
      cover: one("[data-hero-cover]"),
      block: one("[data-hero-block]"),
      bar: one("[data-hero-bar]"),
      stage: one("[data-hero-stage]"),
    };

    // Layout: the hero's place, the stage's size, and the block's flight
    // vector and landing size (page coordinates, so scrolling doesn't change it).
    let m = { top: 0, height: 0, stageW: 0, stageH: 0, dx: 0, dy: 0, tw: 0, th: 0 };
    const measure = () => {
      const y = window.scrollY, x = window.scrollX;
      const h = hero.getBoundingClientRect();
      m.top = h.top + y;
      m.height = h.height;
      if (!el.stage) return;
      const s = el.stage.getBoundingClientRect();
      m.stageW = s.width;
      m.stageH = s.height;
      const target = findTarget();
      if (!target) return;
      const t = pagePos(target);
      // WipeLines' block on the target's first line.
      const b = wipeBlock(target, getComputedStyle(target));
      m.tw = b.w;
      m.th = b.h;
      // From the block's rest at the stage's right edge, mid-height, to the
      // wipe block's pose: its left edge on the line's start, its bottom on
      // the baseline.
      m.dx = t.x + m.tw / 2 - (s.left + x + s.width);
      m.dy = t.y + b.baseline - m.th / 2 - (s.top + y + s.height / 2);
    };

    const written = new Map();
    const put = (node, prop, value) => {
      if (!node) return;
      let seen = written.get(node);
      if (!seen) written.set(node, (seen = {}));
      if (seen[prop] === value) return;
      seen[prop] = value;
      node.style[prop] = value;
    };

    const apply = (e) => {
      put(el.hud, "opacity", e.hud < 1 ? String(e.hud) : REST);
      const sink = e.nameY > 0 ? `translateY(${e.nameY * SINK * 100}%)` : REST;
      for (const line of el.lines) put(line, "transform", sink);
      const on = e.cover > 0;
      put(el.cover, "transform", on ? `scaleX(${e.cover})` : REST);
      put(el.cover, "transformOrigin", on ? "left" : REST);
      const x = e.blockX * m.stageW + e.fly * m.dx, y = e.fly * m.dy;
      put(el.block, "transform", on ? `translate(${x}px, ${y}px)` : REST);
      const sx = e.bar * lerp(1, m.tw / (m.stageW * 0.06) || 1, e.fly);
      const sy = lerp(1, m.th / m.stageH || 1, e.fly);
      put(el.bar, "transform", on ? `scale(${sx}, ${sy})` : REST);
      put(el.bar, "opacity", on && e.fade < 1 ? String(e.fade) : REST);
      // The flight leaves the hero's box (and the wipe's): let it show.
      if (e.fly > 0) hero.dataset.exit = "fly";
      else delete hero.dataset.exit;
    };

    let was = false;
    let raf = 0;
    const played = () => Boolean(document.querySelector('#about [data-wipe="done"]'));
    const fire = () => window.dispatchEvent(new CustomEvent(HANDOFF_EVENT));

    // True while a Lenis drives the scroll (its event is what the Stage
    // redraws on); without one nothing else asks the stage for a frame.
    let hasLenis = false;
    const update = (mount = false) => {
      const e = exitAt(exitProgress(window.scrollY, m.top, m.height));
      if (!reduced) {
        if (exit.current.draw !== e.draw) {
          exit.current.draw = e.draw;
          if (!hasLenis) exit.current.invalidate?.();
        }
        if (hero.dataset.arrival === "done") apply(e);
      }
      if (e.handoff === was) return;
      was = e.handoff;
      if (!e.handoff || played()) return;
      // On mount, a frame later (a listener may not be attached yet), and
      // only if it still holds by then.
      if (mount)
        raf = requestAnimationFrame(() => {
          raf = 0;
          if (exitAt(exitProgress(window.scrollY, m.top, m.height)).handoff && !played()) fire();
        });
      else fire();
    };
    const onScroll = () => update();

    measure();
    update(true);

    // The scroll source follows the page's Lenis (if it has one).
    let offScroll;
    const follow = (lenis) => {
      offScroll?.();
      hasLenis = Boolean(lenis);
      if (lenis) offScroll = lenis.on("scroll", onScroll);
      else {
        window.addEventListener("scroll", onScroll, { passive: true });
        offScroll = () => window.removeEventListener("scroll", onScroll);
      }
    };
    const offLenis = onLenis(follow);
    follow(getLenis());

    // Re-measure when the hero or the target changes size, then redo the frame.
    // (The observer covers window resizes: the hero's box follows them.)
    let observed = null;
    const watchTarget = () => {
      const t = findTarget();
      if (t === observed) return;
      if (observed) ro.unobserve(observed);
      if ((observed = t)) ro.observe(t);
    };
    const remeasure = () => {
      watchTarget();
      measure();
      update();
    };
    const ro = new ResizeObserver(remeasure);
    ro.observe(hero);
    // About's section too, in case the target moves without the hero resizing.
    const about = document.getElementById("about");
    if (about) ro.observe(about);
    watchTarget();
    // The arrival finishing hands the transforms over.
    const mo = new MutationObserver(() => update());
    mo.observe(hero, { attributes: true, attributeFilter: ["data-arrival"] });

    return () => {
      offLenis();
      offScroll?.();
      ro.disconnect();
      mo.disconnect();
      cancelAnimationFrame(raf);
      // Leave the hero on its plain styles.
      delete hero.dataset.exit;
      for (const [node, props] of written) for (const prop of Object.keys(props)) node.style[prop] = REST;
      exit.current.draw = 1;
    };
  }, [ref, exit]);
}
