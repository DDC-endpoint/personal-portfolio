"use client";
import { useEffect } from "react";
import { getLenis, onLenis } from "@/lib/lenis";
import { useReducedMotion } from "@/lib/useReducedMotion";
import { NAV_OFFSET } from "@/lib/scrollTarget";
import { SIGN_CLEAR, SINK, exitAt, exitEndOffset, exitProgress, isLanded, layerAt, layerFrame, nameSink, strokeTimes } from "@/lib/heroExit";

// The hero's exit, scrubbed by the scroll (lib/heroExit.js holds the windows
// and the geometry; round 2 spec § 1): the HUD fades, the headset draws down
// and fades, the name sinks behind its masks at the scroll's pace (holding
// still on screen), and the photo, held on screen,
// shrinks (its own 4:5) onto About's small card in the centre of the screen
// ([data-about-card], held there by About's sticky pin) while the card's
// surface fades in behind it. Scrolling back up reverses all of it.
//
// - What travels is the stage's [data-hero-exit] layer (the photo, the glow,
//   the headset and the card's surface). While the photo is out it is
//   position: fixed on the stage's box as it sat on screen at the start
//   (lib/heroExit.js → layerFrame; the hero's --exit-* properties, set at
//   layout time), so the compositor holds it on any scroll, touch momentum
//   included, and the scroll only writes its screen-space shrink: one
//   transform (translate, then scale from its top left) and one clip (the
//   card's rounded corners).
// - Landing: once the scroll reaches About's pin (the card held in the
//   centre), the hero's layer hides and About's card shows, in the same
//   frame (the hero's data-exit="landed", the card's data-landed): the pin
//   then holds the card while About's lines pass behind it and lets it go,
//   all in CSS, with nothing to do on the scroll.
// - The signature: a landing starts its draw, a time-based WAAPI dash per
//   stroke in pen order (strokeTimes: about 1.2 s in all), whatever the
//   scroll does next; the card's data-sign is "drawing", then "done" (the
//   CSS holds it whole). Back up the exit (below SIGN_CLEAR) it clears, so it
//   draws again on the next landing. A landing from a jump (a deep link, a
//   reload, Back, the layout anchor) lands on it done, with no draw.
// - p runs from the hero's top to the scroll where the pin starts to hold
//   the card (About under the nav, where a link to #about lands).
// - Scroll source: Lenis's "scroll" event when the page has Lenis (it reports
//   native scrolls too, and it's the event the 3D stage redraws on, so the
//   headset's draw value is in place before its frame); a passive native
//   scroll listener on a page without it. Values are written straight to
//   the DOM, never through React state, and only when they change.
// - Layout is measured on mount, when the hero, About or the card resizes and
//   once the fonts are in, never in the scroll path.
// - The arrival (components/hero/useHeroArrival.js) animates the HUD, the
//   name's lines and [data-hero-rise] inside the layer. The HUD and the lines
//   are its until data-arrival is "done" (its fill would override these
//   anyway), or until the first scroll during it (data-handoff: the arrival
//   lets those go), then the exit takes them over. Everything else follows
//   the scroll from mount; the rise's translate composes inside the layer's
//   transform.
// - Reduced motion: no exit, the hero rests, and About's card shows itself
//   whole (globals.css). The preference is followed live: a change tears the
//   exit down or builds it again, in step with About's card.
//
// `exit` is a ref the headset scene reads each frame ({ draw }, 1 at rest) and
// multiplies its draw-on by.
const REST = "";
const px = (v) => `${Math.round(v * 100) / 100}px`;
// A stroke's pen: a little slower at its ends.
const PEN = "cubic-bezier(0.3, 0, 0.7, 1)";

export function useHeroExit(ref, exit) {
  const reduced = useReducedMotion();
  useEffect(() => {
    const hero = ref.current;
    if (!hero || reduced) return;
    const one = (sel) => hero.querySelector(sel);
    const el = {
      hud: one("[data-hud]"),
      lines: [...hero.querySelectorAll("[data-hero-line]")],
      stage: one("[data-hero-stage]"),
      layer: one("[data-hero-exit]"),
      card: one("[data-hero-card]"),
      headset: one("[data-hero-headset]"),
    };
    const about = document.getElementById("about");
    const runway = about?.querySelector("[data-about-runway]");
    const pin = about?.querySelector("[data-about-pin]");
    const target = about?.querySelector("[data-about-card]");
    // The card's signature: ink and halo, stroke by stroke, in pen order.
    const ink = [...(target?.querySelectorAll("[data-sign-ink] path") ?? [])];
    const halo = [...(target?.querySelectorAll("[data-sign-halo] path") ?? [])];
    const times = strokeTimes(ink.map((p) => Number(p.dataset.len) || 1));

    // Layout: where p starts and ends (page px), the stage's box (page px)
    // and the card's box on screen while the pin holds it (viewport px).
    const m = { geo: null, start: 0, end: 0, lineH: 0 };
    const measure = () => {
      const x = window.scrollX, y = window.scrollY;
      const h = hero.getBoundingClientRect();
      m.start = h.top + y;
      m.end = m.start + h.height;
      m.lineH = el.lines[0]?.offsetHeight ?? 0;
      m.geo = null;
      if (!el.stage || !runway || !pin || !target) return;
      const stickyTop = parseFloat(getComputedStyle(pin).top) || 0;
      m.end = runway.getBoundingClientRect().top + y - exitEndOffset(stickyTop, NAV_OFFSET);
      const s = el.stage.getBoundingClientRect();
      const c = target.getBoundingClientRect();
      const p = pin.getBoundingClientRect();
      m.geo = {
        stage: { x: s.left + x, y: s.top + y, w: s.width, h: s.height },
        // The card's place in the pin, with the pin at its sticky top.
        card: { x: c.left, y: c.top - p.top + stickyTop, w: c.width },
        start: m.start,
        end: m.end,
      };
      // The held layer's fixed frame (globals.css reads these while the
      // photo is out). Layout-time only: never written on the scroll.
      const f = layerFrame(m.geo);
      for (const [k, v] of [["x", f.x], ["y", f.y], ["w", f.w], ["h", f.h]]) hero.style.setProperty(`--exit-${k}`, px(v));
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
    const flag = (node, key, value) => {
      if (!node) return;
      if (value === undefined) delete node.dataset[key];
      else if (node.dataset[key] !== value) node.dataset[key] = value;
    };

    // The signature's draw.
    let anims = [];
    const stopDraw = () => {
      for (const a of anims) a.cancel();
      anims = [];
    };
    const clearSign = () => {
      stopDraw();
      flag(target, "sign", undefined);
    };
    const finishSign = () => {
      stopDraw();
      flag(target, "sign", "done");
    };
    const draw = () => {
      stopDraw();
      flag(target, "sign", "drawing");
      times.forEach(({ delay, duration }, i) => {
        for (const path of [halo[i], ink[i]]) {
          if (!path) continue;
          anims.push(
            path.animate([{ strokeDashoffset: "1.01" }, { strokeDashoffset: "0" }], { delay, duration, easing: PEN, fill: "both" })
          );
        }
      });
      const all = anims;
      Promise.all(all.map((a) => a.finished)).then(
        () => all === anims && finishSign(),
        () => {} // cancelled: cleared or torn down
      );
    };

    let landedNow = false;
    let lastP = null;
    const apply = (p, y) => {
      const e = exitAt(p);
      const nameY = nameSink(y - m.start, m.lineH);
      // The HUD and the name's lines, once the arrival has let them go.
      if (hero.dataset.arrival === "done" || hero.dataset.handoff !== undefined) {
        put(el.hud, "opacity", e.hud < 1 ? String(e.hud) : REST);
        const sink = nameY > 0 ? `translateY(${Math.round(nameY * SINK * 1e4) / 100}%)` : REST;
        for (const line of el.lines) put(line, "transform", sink);
      }
      put(el.headset, "opacity", e.draw < 1 ? String(e.draw) : REST);
      // The photo's way to the card (none if there's no card to land on).
      const out = e.out && m.geo !== null;
      const l = out ? layerAt(m.geo, e.move) : null;
      put(el.layer, "transform", out ? `translate(${px(l.tx)}, ${px(l.ty)}) scale(${Math.round(l.scale * 1e4) / 1e4})` : REST);
      put(el.layer, "clipPath", out && l.radius > 0 ? `inset(0px round ${px(l.radius)})` : REST);
      put(el.card, "opacity", out && e.card > 0 ? String(e.card) : REST);
      // Landing: the card in About takes over from the hero's layer.
      const landed = out && isLanded(y, m.end);
      flag(hero, "exit", landed ? "landed" : out ? "out" : undefined);
      flag(target, "landed", landed ? "" : undefined);
      if (landed && !landedNow) {
        // A jump onto it (from the hero's first half, or the first frame)
        // lands on the finished signature; a scroll onto it draws it. With
        // no Lenis (the native fallback), one coarse scroll from p < 0.5
        // past the end (a long fling, a scrollbar drag) also counts as a
        // jump, and lands on the finished signature with no draw.
        if (target?.dataset.sign === undefined) {
          if (lastP === null || lastP < SIGN_CLEAR) finishSign();
          else draw();
        }
      } else if (!landed && p < SIGN_CLEAR && target?.dataset.sign !== undefined) clearSign();
      landedNow = landed;
      lastP = p;
    };

    // True while a Lenis drives the scroll (its event is what the Stage
    // redraws on); without one nothing else asks the stage for a frame.
    let hasLenis = false;
    const update = () => {
      const y = window.scrollY;
      const p = exitProgress(y, m.start, m.end);
      const e = exitAt(p);
      if (exit.current.draw !== e.draw) {
        exit.current.draw = e.draw;
        if (!hasLenis) exit.current.invalidate?.();
      }
      apply(p, y);
    };

    measure();
    update();

    // The scroll source follows the page's Lenis (if it has one).
    let offScroll;
    const follow = (lenis) => {
      offScroll?.();
      hasLenis = Boolean(lenis);
      if (lenis) offScroll = lenis.on("scroll", update);
      else {
        window.addEventListener("scroll", update, { passive: true });
        offScroll = () => window.removeEventListener("scroll", update);
      }
    };
    const offLenis = onLenis(follow);
    follow(getLenis());

    // Re-measure when the hero, About or the card changes size (the observer
    // covers window resizes: the hero's box follows them), and once the
    // fonts are in, then redo the frame.
    let live = true;
    const remeasure = () => {
      if (!live) return;
      measure();
      update();
    };
    const ro = new ResizeObserver(remeasure);
    ro.observe(hero);
    if (about) ro.observe(about);
    if (target) ro.observe(target);
    document.fonts?.ready.then(remeasure);
    // The arrival finishing hands the HUD and the lines over.
    const mo = new MutationObserver(update);
    mo.observe(hero, { attributes: true, attributeFilter: ["data-arrival", "data-handoff"] });

    return () => {
      live = false;
      offLenis();
      offScroll?.();
      ro.disconnect();
      mo.disconnect();
      stopDraw();
      // Leave the hero and the card on their plain styles.
      delete hero.dataset.exit;
      delete hero.dataset.handoff;
      for (const k of ["x", "y", "w", "h"]) hero.style.removeProperty(`--exit-${k}`);
      if (target) {
        delete target.dataset.landed;
        delete target.dataset.sign;
      }
      for (const [node, props] of written) for (const prop of Object.keys(props)) node.style[prop] = REST;
      exit.current.draw = 1;
    };
  }, [ref, exit, reduced]);
}
