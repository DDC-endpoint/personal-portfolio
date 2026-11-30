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
// rotZ is 0 here. Task 18 adds bendFor(velocity) to it, so a moving shelf
// leans its cards.

export const ARC = {
  radius: 9,
  stepDeg: 16,
  centreScale: 1.35,
  sideScale: 0.8,
  maxBend: 0.35,
  pinVhPerCard: 100,
};

// Bend per unit of velocity (cards per second, say). Tuned so a fast flick
// reaches maxBend and a slow drift barely leans.
export const BEND_GAIN = 0.08;

// The stacked deck (deckPose): every card sits at the centre, pushed a little
// by its index so the stack reads as a pile rather than one card.
export const DECK = {
  yStep: 0.01,
  zStep: 0.004,
  rotZStep: 0.03,
};

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const radians = (deg) => (deg * Math.PI) / 180;

export function arcPose(index, rotation, opts = ARC) {
  const theta = radians((index - rotation) * opts.stepDeg);
  // d is how many steps the card is from the front, clamped at one step.
  const d = clamp(Math.abs(index - rotation), 0, 1);
  return {
    x: opts.radius * Math.sin(theta),
    y: 0,
    z: opts.radius * Math.cos(theta),
    rotY: theta,
    rotZ: 0,
    scale: opts.centreScale + (opts.sideScale - opts.centreScale) * d,
  };
}

// `count` is kept for the caller's shape. The deck's offsets depend only on
// the index.
export function deckPose(index) {
  return {
    x: 0,
    y: index * DECK.yStep,
    z: index * DECK.zStep,
    rotY: 0,
    rotZ: Math.sin(index * 2.3) * DECK.rotZStep,
    scale: ARC.centreScale,
  };
}

const POSE_KEYS = ["x", "y", "z", "rotY", "rotZ", "scale"];

// Linear interpolation between two poses, field by field, at t (0 is a, 1 is b).
export function mixPose(a, b, t) {
  const out = {};
  for (const k of POSE_KEYS) out[k] = a[k] + (b[k] - a[k]) * t;
  return out;
}

// Map p (clamped to 0..1) linearly onto the rotation range 0..count-1.
export function rotationForProgress(p, count) {
  return clamp(p, 0, 1) * Math.max(0, count - 1);
}

// The index of the card at the front: the rotation rounded, clamped to the shelf.
export function centreIndex(rotation, count) {
  const hi = Math.max(0, count - 1);
  return clamp(Math.round(rotation), 0, hi);
}

// The rotZ lean for a given shelf velocity, clamped to ±maxBend.
export function bendFor(velocity, opts = ARC) {
  return clamp(velocity * BEND_GAIN, -opts.maxBend, opts.maxBend);
}
