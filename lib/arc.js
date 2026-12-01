// The project shelf's arc layout (docs/v5/design.md, Task 17): pure numbers,
// no DOM and no three.js. Task 18 renders them in 3D.
//
// Coordinates are three.js's: Y is up, and the camera looks down -Z from +Z.
// The cards sit on a circle in the XZ plane. The card at the rotation sits at
// the front centre (x = 0, the largest z). A card at index i sits at the angle
// (i - rotation) * stepDeg from the front, so cards after the centre go right
// (+x) and cards before it go left (-x).
//
// rotY turns each card to face outward from the circle: a card at angle θ has
// rotY = θ, so its normal points along (sin θ, 0, cos θ), away from the
// circle's centre. The centre card has rotY 0 and faces the camera.
//
// rotZ is 0 here. A moving shelf bows its cards instead: bendFor(velocity)
// drives the vertex curve (uBend in components/work/arcMaterial.js).

// radius and stepDeg are tuned on the real shelf at 1440×900 (revisions R6):
// the centre card is about 58% of its earlier width (the camera frames it at
// 0.212 of the box, ArcScene's FRAMING), and the curve is wide enough that
// the centre card and one either side show, the next ones just past the edge.
// (Before R6: radius 5.5, stepDeg 22, sideScale 0.8, five cards in view.)
export const ARC = {
  radius: 13.5,
  stepDeg: 20,
  centreScale: 1.35,
  sideScale: 1.15,
  maxBend: 0.35,
  pinVhPerCard: 100,
};

// Bend per unit of velocity (cards per second). A velocity of
// maxBend / BEND_GAIN (about 2.3 cards/s) or more saturates at maxBend.
// Tuned on the real shelf (Task 18): a wheel scroll through the pinned
// track turns it at about 0.4 to 1.6 cards/s, so an easy scroll bends the
// cards a little (about 0.1) and a brisk one most of the way; a jump (the
// keyboard turning it, a dragged scrollbar) or a phone swipe saturates.
export const BEND_GAIN = 0.15;

// The stacked deck (deckPose): the cards sit at the centre, pushed a little
// by their distance from the middle card so the stack reads as a pile.
export const DECK = {
  yStep: 0.01,
  zStep: 0.004,
  rotZStep: 0.03,
};

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const radians = (deg) => (deg * Math.PI) / 180;
// Non-finite input (NaN, ±Infinity) counts as 0, so the outputs stay finite.
const finite = (v) => (Number.isFinite(v) ? v : 0);

// The pose of card `index` when the shelf is at `rotation` (in card units).
// Partial `opts` are merged over ARC.
//
// The arc is a full circle, but the shelf only shows the front of it. A card
// more than 90° round (|index - rotation| > 90 / stepDeg, about 4.1 cards at
// 22°) has z < 0, so it sits behind the origin. The renderer hides those cards.
export function arcPose(index, rotation, opts) {
  const o = { ...ARC, ...opts };
  const theta = radians((index - rotation) * o.stepDeg);
  // d is how many steps the card is from the front, clamped at one step.
  const d = clamp(Math.abs(index - rotation), 0, 1);
  return {
    x: o.radius * Math.sin(theta),
    y: 0,
    z: o.radius * Math.cos(theta),
    rotY: theta,
    rotZ: 0,
    scale: o.centreScale + (o.sideScale - o.centreScale) * d,
  };
}

// The stacked deck. Cards sit at the centre, offset by their distance from the
// middle card (so the stack is balanced about the centre), and the index is
// clamped to 0..count-1. `rotZ` is a small deterministic tilt, at most
// DECK.rotZStep in magnitude.
export function deckPose(index, count, opts) {
  const o = { ...ARC, ...opts };
  const hi = Math.max(0, finite(count) - 1);
  const i = clamp(finite(index), 0, hi);
  const k = i - hi / 2;
  return {
    x: 0,
    y: k * DECK.yStep,
    z: k * DECK.zStep,
    rotY: 0,
    rotZ: Math.sin(i * 2.3) * DECK.rotZStep,
    scale: o.centreScale,
  };
}

const POSE_KEYS = ["x", "y", "z", "rotY", "rotZ", "scale"];

// Linear interpolation between two poses, field by field, at t (0 is a, 1 is b).
// Written as a*(1-t) + b*t so both endpoints are exact.
export function mixPose(a, b, t) {
  const out = {};
  for (const k of POSE_KEYS) out[k] = a[k] * (1 - t) + b[k] * t;
  return out;
}

// Map p (clamped to 0..1) linearly onto the rotation range 0..count-1.
export function rotationForProgress(p, count) {
  return clamp(finite(p), 0, 1) * Math.max(0, finite(count) - 1);
}

// The index of the card at the front: the rotation rounded, clamped to the shelf.
export function centreIndex(rotation, count) {
  const hi = Math.max(0, finite(count) - 1);
  return clamp(Math.round(finite(rotation)), 0, hi);
}

// The pinned scroll's dwell: a rotation (cards) eased so the shelf lingers
// with a card square in the centre and turns more briskly between cards.
// x - strength * sin(2πx) / 2π: it keeps every whole and half card where it
// was (so centreIndex is unchanged) and stays monotonic for strength <= 1;
// its slope is 1 - strength at a whole card and 1 + strength halfway.
export const DWELL = 0.7;
export function dwell(rotation, strength = DWELL) {
  const r = finite(rotation);
  const k = clamp(finite(strength), 0, 1);
  return r - (k * Math.sin(2 * Math.PI * r)) / (2 * Math.PI);
}

// The track progress (0..1) whose dwelled rotation is `rotation`: the inverse
// of dwell(rotationForProgress(p, count)), by bisection (dwell is monotonic).
// Used to put the page's scroll back where a given rotation belongs.
export function progressForRotation(rotation, count, strength = DWELL) {
  const hi = Math.max(0, finite(count) - 1);
  if (hi === 0) return 0;
  const target = clamp(finite(rotation), 0, hi);
  let lo = 0;
  let up = hi;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + up) / 2;
    if (dwell(mid, strength) < target) lo = mid;
    else up = mid;
  }
  return (lo + up) / 2 / hi;
}

// The vertex bow (the shader's uBend) for a given shelf velocity:
// proportional, then clamped to ±maxBend. Partial `opts` are merged over ARC.
export function bendFor(velocity, opts) {
  const o = { ...ARC, ...opts };
  return clamp(finite(velocity) * BEND_GAIN, -o.maxBend, o.maxBend);
}
