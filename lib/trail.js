// The hero's trail (docs/v5/design.md § 6.1 → "Hover (desktop): a fluid
// trail"): the pure numbers behind components/hero/useTrailMask.js. The mask
// is drawn in stage pixels (the hero stage's box, origin top left).

// loopS: one lap of the ghost round the headset (it never rests). mistAlpha
// is the site-wide 2D cursor mist's base strength (lib/mist.js); the hero
// itself draws no mist, its reveal stays on the headset.
export const TRAIL = { lifeS: 0.5, minR: 28, maxR: 90, restR: 70, spacingPx: 8, loopS: 4.5, mistAlpha: 0.08 };

// A gap between two samples longer than this (a hidden tab, a stalled
// frame) breaks the line: the next stamp starts afresh instead of drawing a
// ribbon across the stage.
export const STALE_MS = 100;

// A tap's burst: it blooms from r0 to r1 and fades over lifeS (longer than a
// stroke's, so a tap reads on a phone).
export const TAP = { lifeS: 0.9, r0: 40, r1: 130 };

// The pointer speed (px/s) at which the ribbon reaches its widest.
const FULL_SPEED = 2500;

// Points from `a` (exclusive) to `b` (inclusive), no more than `spacing` apart.
export function stampsBetween(a, b, spacing = TRAIL.spacingPx) {
  const dist = Math.hypot(b.x - a.x, b.y - a.y);
  const n = Math.max(1, Math.ceil(dist / spacing));
  const out = [];
  for (let i = 1; i <= n; i++) out.push({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n });
  out[n - 1] = { x: b.x, y: b.y };
  return out;
}

// The stamp radius for a pointer speed: minR at rest, maxR at FULL_SPEED and
// beyond, smooth in between.
export function radiusForSpeed(pxPerS) {
  const k = Math.min(1, Math.max(0, pxPerS / FULL_SPEED));
  return TRAIL.minR + (TRAIL.maxR - TRAIL.minR) * (1 - (1 - k) * (1 - k));
}

// A stamp's strength by age: 1 when new, 0 at `lifeS` and after (eased out).
export function fade(ageS, lifeS = TRAIL.lifeS) {
  const k = Math.min(1, Math.max(0, ageS / lifeS));
  return (1 - k) * (1 - k);
}

// The ghost's lap round the headset, as fractions of the headset's own box on
// screen (0, 0 its top left; HeadsetScene projects it): up the left cup, over
// the band, down the right cup, along the mic, back across the visor and down
// to the start. A closed loop, so a lap runs into the next with no seam.
const GHOST_ROUTE = [
  [0.14, 0.9],
  [0.12, 0.45],
  [0.25, 0.14],
  [0.5, 0.04],
  [0.75, 0.14],
  [0.88, 0.45],
  [0.87, 0.88],
  [0.66, 0.95],
  [0.8, 0.55],
  [0.2, 0.55],
];
const LEGS = GHOST_ROUTE.map((a, i) => [a, GHOST_ROUTE[(i + 1) % GHOST_ROUTE.length]]);

// The ghost cursor `t` seconds into its loop, at an even pace round the lap,
// in the same px frame as `box` ({x, y, w, h}: the headset's box). It never
// rests: every `t` has a point, and t and t + loopS share one.
export function ghostPoint(t, box) {
  const u = (((t / TRAIL.loopS) % 1) + 1) % 1;
  const lens = LEGS.map(([[ax, ay], [bx, by]]) => Math.hypot((bx - ax) * box.w, (by - ay) * box.h));
  const total = lens.reduce((a, b) => a + b, 0);
  let at = u * total;
  for (let i = 0; i < LEGS.length; i++) {
    if (at <= lens[i] || i === LEGS.length - 1) {
      const k = lens[i] ? Math.min(1, at / lens[i]) : 1;
      const [[ax, ay], [bx, by]] = LEGS[i];
      return { x: box.x + (ax + (bx - ax) * k) * box.w, y: box.y + (ay + (by - ay) * k) * box.h };
    }
    at -= lens[i];
  }
  return null;
}
