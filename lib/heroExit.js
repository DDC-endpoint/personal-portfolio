// The hero's exit (revisions 2026-12-01 § 3 → Exit), scrubbed by the scroll.
// Pure: components/hero/useHeroExit.js applies it.
//
// As the page scrolls from the hero to About, the photo eases back into a
// square card beside About's text, and a signature draws over it in electric
// blue. Nothing flies off on its own: the photo (with its card) is the one
// thing that travels.
//
// `p` is how far the scroll has come from the hero's top to the scroll that
// puts About under the nav (where a link to #about lands), 0..1. Each part
// has a window in p and moves through it, so scrolling back up reverses
// every value:
//   hud    1 → 0 over p 0–0.1      the HUD fades;
//   draw   1 → 0 over 0–0.15       the headset's drawn share (the scene
//                                  multiplies its draw-on by it; the still
//                                  fades by it), gone before the photo moves;
//   nameY  0 → 1 over 0.1–0.45     the name's lines sink behind their masks
//                                  (1 = one line height, and a bit);
//   move   0 → 1 over 0.15–0.96    the photo's way from the stage to the
//                                  card, eased in and out (MOVE_EASE);
//   card   0 → 1 over 0.15–0.5     the card's surface fades in behind it;
//   sign   0 → 1 over 0.5–0.94     the signature's drawn share, linear in the
//                                  scroll, so it reads as a pen.
// Everything has landed a little before p 1, so a scroll that stops a pixel
// short of #about still shows the whole signature.
import { cubicBezier } from "./heroArrival.js";

export const EXIT = {
  hud: [0, 0.1],
  draw: [0, 0.15],
  nameY: [0.1, 0.45],
  move: [0.15, 0.96],
  card: [0.15, 0.5],
  sign: [0.5, 0.94],
};
// The name sinks this far below its line (a line height, with the arrival's
// 110% margin so the italic and the descender are gone too).
export const SINK = 1.1;
// The square's window on the 4:5 photo, as shares of its height: a little
// off the top (headroom) and the bottom (the chest's fade). Together a fifth,
// so what's left is as tall as the photo is wide.
export const CARD_CROP = { top: 0.17, bottom: 0.03 };
// The card's corner radius on screen, px (rounded-md, as the site's other
// framed images).
export const CARD_RADIUS = 6;
// Slow off the stage, gentle onto the card.
export const MOVE_EASE = [0.5, 0, 0.25, 1];
const moveEase = cubicBezier(...MOVE_EASE);

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const span = ([a, b], p) => clamp01((p - a) / (b - a));

export function exitAt(p) {
  const move = moveEase(span(EXIT.move, p));
  return {
    hud: 1 - span(EXIT.hud, p),
    draw: 1 - span(EXIT.draw, p),
    nameY: span(EXIT.nameY, p),
    move,
    card: span(EXIT.card, p),
    sign: span(EXIT.sign, p),
    out: move > 0,
  };
}

// The scroll position as p, from `start` (the hero's top) to `end` (About
// under the nav), both page px.
export const exitProgress = (scrollY, start, end) => (end > start ? clamp01((scrollY - start) / (end - start)) : 0);

// The flight, from the stage's 4:5 box (`stage`: x, y, w, h) to About's square
// card (`card`: x, y, w), page px: the stage box scaled to the card's width
// (`s`) and moved (dx, dy) so that the photo's crop window lands on the card.
export function cardPose(stage, card) {
  const s = card.w / stage.w;
  return { s, dx: card.x - stage.x, dy: card.y - CARD_CROP.top * stage.h * s - stage.y };
}

// The travelling layer at move `u` (0..1) for a stage `stageH` px tall: its
// transform (translate, then scale from its top left) and its clip, an inset
// in its own px from the top and bottom with a rounded corner (so the corner
// is `radius` px on screen at the end).
export function layerAt(pose, u, stageH, radius = CARD_RADIUS) {
  if (u <= 0) return { tx: 0, ty: 0, scale: 1, clipTop: 0, clipBottom: 0, radius: 0 };
  const scale = 1 + (pose.s - 1) * u;
  return {
    tx: pose.dx * u,
    ty: pose.dy * u,
    scale,
    clipTop: CARD_CROP.top * stageH * u,
    clipBottom: CARD_CROP.bottom * stageH * u,
    radius: (radius * u) / scale,
  };
}

// Each stroke's drawn share (0..1) when `t` of the signature is drawn: the
// strokes one after another, each for its share of the whole length.
export function strokeDraw(lens, t) {
  const total = lens.reduce((a, b) => a + b, 0) || 1;
  let at = 0;
  return lens.map((l) => {
    const from = at / total;
    at += l;
    const to = at / total;
    return to > from ? clamp01((t - from) / (to - from)) : t >= to ? 1 : 0;
  });
}
