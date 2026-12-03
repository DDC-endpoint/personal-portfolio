// The hero's arrival (docs/v5/design.md § 6.1 → Arrival), after the curtain
// clears (lib/motion.js → onReveal). Pure: components/hero/useHeroArrival.js
// plays it, and the headset scene (plan Task 13) can read the same curve.
//
// Each part has a window, in seconds from the reveal:
//   1. brackets — the HUD's corner brackets draw in;
//   2. rise     — the photo rises from below the screen's bottom edge into
//                 place, on its own soft ease-out (RISE_EASE; revisions
//                 2026-12-01 § 3 → Arrival);
//   3. name     — the name rises behind its line masks;
//   4. draw     — the headset's edges draw on, once the photo has landed
//                 ("ddc:hero-drawn" fires here);
//   5. hud      — the P1 tag and the status decode, and the XP bar fills.
import { EASE } from "./motion.js";

export const ARRIVAL = { brackets: [0, 0.3], rise: [0, 1], name: [0.4, 1.4], draw: [1, 1.6], hud: [1.2, 1.8] };

// The HUD's text fades in over the first FADE_S seconds of ARRIVAL.hud (the
// decode and the XP fill take the whole window).
export const FADE_S = 0.25;

// The CSS cubic-bezier(x1, y1, x2, y2) as a function of x in 0..1: solve the
// curve's x(s) = x by Newton steps (bisection if they stall), return y(s).
export function cubicBezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const x = (s) => ((ax * s + bx) * s + cx) * s;
  const y = (s) => ((ay * s + by) * s + cy) * s;
  const dx = (s) => (3 * ax * s + 2 * bx) * s + cx;
  return (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let s = t;
    for (let i = 0; i < 8; i++) {
      const err = x(s) - t;
      if (Math.abs(err) < 1e-7) return y(s);
      const d = dx(s);
      if (Math.abs(d) < 1e-6) break;
      s -= err / d;
    }
    let lo = 0, hi = 1;
    s = t;
    for (let i = 0; i < 40; i++) {
      if (x(s) < t) lo = s;
      else hi = s;
      s = (lo + hi) / 2;
    }
    return y(s);
  };
}

// The site's ease (lib/motion.js → EASE), the curve every other part plays
// on, and the same curve for WAAPI and CSS.
export const ease = cubicBezier(...EASE);
export const EASE_CSS = `cubic-bezier(${EASE.join(", ")})`;

// The photo's rise: a softer ease-out than EASE (a quart, not an expo), so a
// rise most of a screen tall doesn't spend itself in the first frames and
// settles gently.
export const RISE_EASE = [0.25, 1, 0.5, 1];
export const riseEase = cubicBezier(...RISE_EASE);
export const RISE_EASE_CSS = `cubic-bezier(${RISE_EASE.join(", ")})`;

const curve = (k) => (k === "rise" ? riseEase : ease);
const progress = ([a, b], t, f) => f(Math.min(1, Math.max(0, (t - a) / (b - a))));

// Every part's eased progress, 0..1, at `t` seconds from the reveal.
export function arrivalAt(t) {
  const out = {};
  for (const [k, w] of Object.entries(ARRIVAL)) out[k] = progress(w, t, curve(k));
  return out;
}

// The rise's start: how far down (CSS px) the photo starts so its top sits
// on the screen's bottom edge, for a stage whose top is `stageTop` px from
// the viewport's top in a viewport `viewportH` px tall. A stage already below
// the screen gets 0: it is out of sight, so there is no rise to see.
export const riseFrom = (stageTop, viewportH) => Math.max(0, viewportH - stageTop);

// The name's lines rise one after another inside its window: each takes the
// window less the stagger, and the last ends with the window.
export const LINE_STAGGER = 0.15;
export function lineWindow(i, count, [a, b] = ARRIVAL.name) {
  const len = b - a - LINE_STAGGER * (count - 1);
  return [a + LINE_STAGGER * i, a + LINE_STAGGER * i + len];
}

// A window as WAAPI timing, in ms.
export const timing = ([a, b]) => ({ delay: Math.round(a * 1000), duration: Math.round((b - a) * 1000) });
