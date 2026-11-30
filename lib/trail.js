// The hero's trail (docs/v5/design.md § 6.1 → "Hover (desktop): a fluid
// trail"): the pure numbers behind components/hero/useTrailMask.js. The mask
// is drawn in stage pixels (the hero stage's box, origin top left).

export const TRAIL = { lifeS: 0.5, minR: 28, maxR: 90, restR: 70, spacingPx: 8, idleS: 3, swoopS: 2, restS: 5, mistAlpha: 0.08 };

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

// The ghost's route over the stage, as fractions of its box: the left cup, the
// mic, the right cup, the band, then out over the top.
const GHOST_ROUTE = [
  [0.29, 0.33],
  [0.58, 0.375],
  [0.74, 0.31],
  [0.5, 0.1],
  [0.52, -0.2],
];

// The ghost cursor `t` seconds into its loop, in the same px frame as `box`
// ({x, y, w, h}); null while it rests. A cycle is swoopS of motion then restS.
export function ghostPoint(t, box) {
  const phase = ((t % (TRAIL.swoopS + TRAIL.restS)) + TRAIL.swoopS + TRAIL.restS) % (TRAIL.swoopS + TRAIL.restS);
  if (phase >= TRAIL.swoopS) return null;
  // Even pace along the route, eased at both ends.
  const u = phase / TRAIL.swoopS;
  const e = u * u * (3 - 2 * u) * 0.35 + u * 0.65;
  const lens = [];
  let total = 0;
  for (let i = 1; i < GHOST_ROUTE.length; i++) {
    const d = Math.hypot((GHOST_ROUTE[i][0] - GHOST_ROUTE[i - 1][0]) * box.w, (GHOST_ROUTE[i][1] - GHOST_ROUTE[i - 1][1]) * box.h);
    lens.push(d);
    total += d;
  }
  let at = e * total;
  for (let i = 0; i < lens.length; i++) {
    if (at <= lens[i] || i === lens.length - 1) {
      const k = lens[i] ? Math.min(1, at / lens[i]) : 1;
      const [ax, ay] = GHOST_ROUTE[i], [bx, by] = GHOST_ROUTE[i + 1];
      return { x: box.x + (ax + (bx - ax) * k) * box.w, y: box.y + (ay + (by - ay) * k) * box.h };
    }
    at -= lens[i];
  }
  return null;
}
