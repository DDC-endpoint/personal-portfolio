// The hero's exit (round 2 spec § 1: minimise to the centre), scrubbed by
// the scroll. Pure: components/hero/useHeroExit.js applies it.
//
// As the page scrolls from the hero to About, the photo is held where it is
// on screen and shrinks, a pure shrink of its own 4:5, into a small card in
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
//   nameY  0 → 1 over 0.1–0.45     the name's lines sink behind their masks
//                                  (1 = one line height, and a bit);
//   move   0 → 1 over 0.15–1       the photo's way from the stage to the
//                                  card, eased in and out (MOVE_EASE);
//   card   0 → 1 over 0.15–0.5     the card's surface fades in behind it.
import { cubicBezier } from "./heroArrival.js";

export const EXIT = {
  hud: [0, 0.1],
  draw: [0, 0.15],
  nameY: [0.1, 0.45],
  move: [0.15, 1],
  card: [0.15, 0.5],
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
    nameY: span(EXIT.nameY, p),
    move: moveEase(span(EXIT.move, p)),
    card: span(EXIT.card, p),
    out: p > 0,
  };
}

// The scroll position as p, from `start` (the hero's top) to `end` (About's
// pin holding the card), both page px.
export const exitProgress = (scrollY, start, end) => (end > start ? clamp01((scrollY - start) / (end - start)) : 0);

// Has the card landed (the pin holds it) at scroll `scrollY`?
export const isLanded = (scrollY, end) => end > 0 && scrollY >= end - LAND_SLACK;

// The travelling layer at move `u` (0..1) and scroll `scrollY`: its transform
// (translate, then scale from its top left) and its clip's corner radius (in
// its own px, so the corner is CARD_RADIUS on screen at the end).
// `geo`: the stage's 4:5 box in page px ({ x, y, w }), the card's box on
// screen once it's held ({ x, y, w }: viewport px) and the exit's `start` and
// `end` scrolls. The layer goes from where the stage was on screen at the
// start to the card, so until it moves it is held on screen while the page
// scrolls; past `end` it stays at its landing place in the page.
export function layerAt({ stage, card, start, end }, u, scrollY) {
  if (u <= 0 && scrollY <= start) return { tx: 0, ty: 0, scale: 1, radius: 0 };
  const y = Math.min(scrollY, end);
  const scale = lerp(1, card.w / stage.w, u);
  return {
    tx: lerp(stage.x, card.x, u) - stage.x,
    ty: lerp(stage.y - start, card.y, u) - (stage.y - y),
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
