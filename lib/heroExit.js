// The hero's exit (round 2 spec § 1: minimise to the centre), scrubbed by
// the scroll. Pure: components/hero/useHeroExit.js applies it.
//
// As the page scrolls from the hero to About, the photo is held where it is
// on screen (position: fixed, layerFrame) and shrinks, a pure shrink of its own 4:5, into a small card in
// the centre of the screen: About's card ([data-about-card]), which a sticky
// pin then holds there while About's big lines pass behind it. Once the card
// has landed, the signature draws itself over it in about 1.2 s
// (strokeTimes), whatever the scroll does.
//
// `p` is how far the scroll has come from the hero's top to the scroll at
// which About's pin starts to hold the card (`end`: About under the nav,
// where a link to #about lands), 0..1. Each part has a window in p and moves
// through it, so scrolling back up reverses every value:
//   hud    1 → 0 over p 0–0.1      the HUD fades;
//   draw   1 → 0 over 0–0.15       the headset's drawn share (the scene
//                                  multiplies its draw-on by it; the still
//                                  fades by it), gone before the photo shrinks;
//   move   0 → 1 over 0.15–1       the photo's way from the stage to the
//                                  card, eased in and out (MOVE_EASE);
//   card   0 → 1 over 0.1–0.3      the card's surface fades in behind it,
//                                  whole before About's first text (its
//                                  label, on phones) can reach the photo, so
//                                  no text ever shows through the card.
// The name's lines sink at the scroll's own pace instead (nameSink): they
// hold still on screen and slide down behind their masks, so they never rise
// into the held photo, and the half-sunk cut passes in a line's height.
import { cubicBezier } from "./heroArrival.js";

export const EXIT = {
  hud: [0, 0.1],
  draw: [0, 0.15],
  move: [0.15, 1],
  card: [0.1, 0.3],
};
// The name sinks this far below its line (a line height, with the arrival's
// 110% margin so the italic and the descender are gone too).
export const SINK = 1.1;
// The card's corner radius on screen, px (rounded-md, as the site's other
// framed images).
export const CARD_RADIUS = 6;
// Slow off the stage, gentle onto the card.
export const MOVE_EASE = [0.5, 0, 0.25, 1];
const moveEase = cubicBezier(...MOVE_EASE);
// The signature's draw, ms in all, once the card has landed.
export const SIGN_MS = 1200;
// Back up the exit below this p, the signature clears (it draws again on the
// next landing). Not at p 1 itself, so a scroll that rocks across the
// landing doesn't restart the pen.
export const SIGN_CLEAR = 0.5;
// How many px short of `end` still counts as landed (Lenis's last ticks and
// rounding).
const LAND_SLACK = 1;

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const span = ([a, b], p) => clamp01((p - a) / (b - a));
const lerp = (a, b, u) => a + (b - a) * u;

export function exitAt(p) {
  return {
    hud: 1 - span(EXIT.hud, p),
    draw: 1 - span(EXIT.draw, p),
    move: moveEase(span(EXIT.move, p)),
    card: span(EXIT.card, p),
    out: p > 0,
  };
}

// The name's sink (0..1, 1 = SINK line heights down) after `scrolled` px
// from the hero's top, for lines `lineH` px tall: one px of sink per px of
// scroll, so the lines hold still on screen as they go.
export const nameSink = (scrolled, lineH) => (lineH > 0 ? clamp01(scrolled / (SINK * lineH)) : 0);

// The scroll position as p, from `start` (the hero's top) to `end` (About's
// pin holding the card), both page px.
export const exitProgress = (scrollY, start, end) => (end > start ? clamp01((scrollY - start) / (end - start)) : 0);

// Has the card landed (the pin holds it) at scroll `scrollY`?
export const isLanded = (scrollY, end) => end > 0 && scrollY >= end - LAND_SLACK;

// How far above About's runway the exit ends: the pin's sticky top, but never
// less than the fixed nav's offset, where an in-page link to #about lands
// (lib/scrollTarget.js). With a root font under 16px the pin's top (5rem) is
// under that offset, and a link would land short of the end, so the card
// would never land.
export const exitEndOffset = (stickyTop, navOffset) => Math.max(stickyTop, navOffset);

// Where the travelling layer is held on screen while the photo is out: the
// stage's box as it sat on screen at the exit's start (viewport px). The layer
// is position: fixed there (globals.css, through the hero's --exit-* custom
// properties), so the compositor keeps it in place on any scroll, touch
// momentum included, and the scroll only ever changes its shrink.
// `geo`: the stage's 4:5 box in page px ({ x, y, w, h }), the card's box on
// screen once it's held ({ x, y, w }: viewport px) and the exit's `start`.
export const layerFrame = ({ stage, start }) => ({ x: stage.x, y: stage.y - start, w: stage.w, h: stage.h });

// The held layer at move `u` (0..1): its transform from its frame (translate,
// then scale from its top left), all in screen space, so it never depends on
// the scroll, and its clip's corner radius (in its own px, so the corner is
// CARD_RADIUS on screen at the end).
export function layerAt(geo, u) {
  if (u <= 0) return { tx: 0, ty: 0, scale: 1, radius: 0 };
  const from = layerFrame(geo);
  const scale = lerp(1, geo.card.w / from.w, u);
  return {
    tx: lerp(0, geo.card.x - from.x, u),
    ty: lerp(0, geo.card.y - from.y, u),
    scale,
    radius: (CARD_RADIUS * u) / scale,
  };
}

// Each stroke's delay and duration (ms) for a draw of `total` ms: the strokes
// one after another, as a pen, each for its share of the whole length.
export function strokeTimes(lens, total = SIGN_MS) {
  const sum = lens.reduce((a, b) => a + b, 0) || 1;
  let at = 0;
  return lens.map((l) => {
    const delay = (at / sum) * total;
    at += l;
    return { delay, duration: (l / sum) * total };
  });
}
