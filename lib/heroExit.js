// The hero's exit (docs/v5/design.md § 6.1, the About handoff), scrubbed by
// the scroll. Pure: components/hero/useHeroExit.js applies it.
//
// `p` is the share of the hero scrolled past (scrollY over its height, 0..1).
// Each part has a window in p, and moves linearly through it, so scrolling
// back up reverses every value:
//   hud    1 → 0 over p 0–0.1        the HUD fades;
//   draw   1 → 0 over 0.05–0.3       the headset's drawn share (the scene
//                                    multiplies its draw-on by it);
//   nameY  0 → 1 over 0.1–0.45       the name's lines sink behind their
//                                    masks (1 = one line height, and a bit);
//   cover  0 → 1 over 0.3–0.8        the ivory cover grows over the photo
//                                    from the left, and the electric block
//                                    rides its edge (blockX === cover);
//   fly    0 → 1 over 0.8–0.95       the block flies on to About's first
//                                    line (eased, like the arrival);
//   fade   1 → 0 over 0.95–1         the block is gone as the hero leaves;
//   handoff  true from p 0.85        About's first wipe may start
//                                    ("ddc:handoff", dispatched by the hook).
// `bar` is how much of the block's bar has grown in (0 → 1 over the cover's
// first 12%), the arrival's own envelope.
import { ease } from "./heroArrival.js";

export const EXIT = {
  hud: [0, 0.1],
  draw: [0.05, 0.3],
  nameY: [0.1, 0.45],
  cover: [0.3, 0.8],
  fly: [0.8, 0.95],
  fade: [0.95, 1],
  handoff: 0.85,
};
export const HANDOFF_EVENT = "ddc:handoff";
// The name sinks this far below its line (a line height, with the arrival's
// 110% margin so the italic and the descender are gone too).
export const SINK = 1.1;

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const span = ([a, b], p) => clamp01((p - a) / (b - a));

export function exitAt(p) {
  const cover = span(EXIT.cover, p);
  return {
    hud: 1 - span(EXIT.hud, p),
    draw: 1 - span(EXIT.draw, p),
    nameY: span(EXIT.nameY, p),
    cover,
    blockX: cover,
    bar: Math.min(1, cover / 0.12),
    fly: ease(span(EXIT.fly, p)),
    fade: 1 - span(EXIT.fade, p),
    handoff: p >= EXIT.handoff,
  };
}

// The scroll position as p, for a hero `top` px from the page's top and
// `height` px tall.
export const exitProgress = (scrollY, top, height) => (height > 0 ? clamp01((scrollY - top) / height) : 0);
