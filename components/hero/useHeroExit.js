"use client";
import { useEffect } from "react";
import { getLenis, onLenis } from "@/lib/lenis";
import { useReducedMotion } from "@/lib/useReducedMotion";
import { SINK, cardPose, exitAt, exitProgress, layerAt, strokeDraw } from "@/lib/heroExit";
import { NAV_OFFSET } from "@/lib/scrollTarget";

// The hero's exit, scrubbed by the scroll (lib/heroExit.js holds the windows
// and the geometry; revisions 2026-12-01 § 3 → Exit): the HUD fades, the
// headset draws down and fades, the name sinks behind its masks, and the
// photo eases into About's square card ([data-about-card]) while the card's
// surface fades in behind it and the signature draws over it. Scrolling back
// up reverses all of it: the signature undraws and the photo grows back.
//
// - What travels is the stage's [data-hero-exit] layer (the photo, the glow,
//   the headset, the card's surface and the hero's copy of the signature):
//   one transform (translate, then scale from its top left) and one clip
//   (the square, with the card's rounded corners). The flight is a fixed
//   vector in the page, from the stage's box to the card's, so the scroll
//   alone carries the rest: nothing is measured while scrolling.
// - The card in About holds the landing place, invisible while JS and motion
//   are on (About.jsx); the layer stays on it for as long as the page is
//   past the end, so there is only ever one photo on screen.
// - p runs from the hero's top to About under the nav (where a link to
//   #about lands), so a deep link, a reload or Back onto About shows the
//   landed card with its whole signature.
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
//   lets those go), then the exit takes them over. Everything else (the layer, the
//   card's surface, the signature, the headset's fade) follows the scroll
//   from mount, so a visitor scrolling during the rise, or a reload that
//   lands mid-exit, never sees it freeze and jump; the rise's translate
//   composes inside the layer's transform.
// - Reduced motion: no exit, the hero rests, and About's card shows itself
//   whole (globals.css and the js:motion-safe variant). The preference is
//   followed live: a change tears the exit down or builds it again, in step
//   with About's card.
//
// `exit` is a ref the headset scene reads each frame ({ draw }, 1 at rest) and
// multiplies its draw-on by.
const REST = "";
const px = (v) => `${Math.round(v * 100) / 100}px`;

export function useHeroExit(ref, exit) {
  const reduced = useReducedMotion();
  useEffect(() => {
    const hero = ref.current;
    if (!hero || reduced) return;
    const one = (sel) => hero.querySelector(sel);
    const sign = one("[data-hero-sign]");
    const strokes = (layer) => [...(sign?.querySelectorAll(`[data-sign-${layer}] path`) ?? [])];
    const el = {
      hud: one("[data-hud]"),
      lines: [...hero.querySelectorAll("[data-hero-line]")],
      stage: one("[data-hero-stage]"),
      layer: one("[data-hero-exit]"),
      card: one("[data-hero-card]"),
      headset: one("[data-hero-headset]"),
      ink: strokes("ink"),
      halo: strokes("halo"),
    };
    const lens = el.ink.map((p) => Number(p.dataset.len) || 1);
    const target = () => document.querySelector("#about [data-about-card]");

    // Layout, in page px: where p starts and ends, the stage's height and the
    // flight from the stage's box to the card's.
    const m = { start: 0, end: 0, stageH: 0, pose: null };
    const measure = () => {
      const x = window.scrollX, y = window.scrollY;
      const h = hero.getBoundingClientRect();
      m.start = h.top + y;
      const about = document.getElementById("about");
      m.end = about ? about.getBoundingClientRect().top + y - NAV_OFFSET : m.start + h.height;
      const card = target();
      if (!el.stage || !card) return (m.pose = null);
      const s = el.stage.getBoundingClientRect();
      const c = card.getBoundingClientRect();
      m.stageH = s.height;
      m.pose = cardPose({ x: s.left + x, y: s.top + y, w: s.width, h: s.height }, { x: c.left + x, y: c.top + y, w: c.width });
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

    let outNow = false;
    const apply = (e) => {
      // The HUD and the name's lines, once the arrival has let them go.
      if (hero.dataset.arrival === "done" || hero.dataset.handoff !== undefined) {
        put(el.hud, "opacity", e.hud < 1 ? String(e.hud) : REST);
        const sink = e.nameY > 0 ? `translateY(${e.nameY * SINK * 100}%)` : REST;
        for (const line of el.lines) put(line, "transform", sink);
      }
      put(el.headset, "opacity", e.draw < 1 ? String(e.draw) : REST);
      // The photo's way to the card (none if there's no card to land on).
      const out = e.out && m.pose !== null;
      const l = out ? layerAt(m.pose, e.move, m.stageH) : null;
      put(el.layer, "transform", out ? `translate(${px(l.tx)}, ${px(l.ty)}) scale(${Math.round(l.scale * 1e4) / 1e4})` : REST);
      put(el.layer, "clipPath", out ? `inset(${px(l.clipTop)} 0px ${px(l.clipBottom)} 0px round ${px(l.radius)})` : REST);
      put(el.card, "opacity", out && e.card > 0 ? String(e.card) : REST);
      const drawn = strokeDraw(lens, out ? e.sign : 0);
      drawn.forEach((d, i) => {
        for (const path of [el.ink[i], el.halo[i]]) {
          put(path, "strokeDashoffset", d > 0 ? String(Math.round((1 - d) * 1e4) / 1e4) : REST);
          put(path, "visibility", d > 0 ? "visible" : REST);
        }
      });
      // While the photo is out, the hero lets it show below its box.
      if (out !== outNow) {
        outNow = out;
        if (out) hero.dataset.exit = "out";
        else delete hero.dataset.exit;
      }
    };

    // True while a Lenis drives the scroll (its event is what the Stage
    // redraws on); without one nothing else asks the stage for a frame.
    let hasLenis = false;
    const update = () => {
      const e = exitAt(exitProgress(window.scrollY, m.start, m.end));
      if (exit.current.draw !== e.draw) {
        exit.current.draw = e.draw;
        if (!hasLenis) exit.current.invalidate?.();
      }
      apply(e);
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
    // fonts are in (About's label and manifesto may move the card), then
    // redo the frame.
    let live = true;
    const remeasure = () => {
      if (!live) return;
      measure();
      update();
    };
    const ro = new ResizeObserver(remeasure);
    ro.observe(hero);
    const about = document.getElementById("about");
    if (about) ro.observe(about);
    const card = target();
    if (card) ro.observe(card);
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
      // Leave the hero on its plain styles.
      delete hero.dataset.exit;
      delete hero.dataset.handoff;
      for (const [node, props] of written) for (const prop of Object.keys(props)) node.style[prop] = REST;
      exit.current.draw = 1;
    };
  }, [ref, exit, reduced]);
}
