// The hero helmet easter egg's suit-up (docs/v5/helmet.md): pure timing, no
// three.js. components/hero/helmet.js poses the plates from it and
// components/hero/HeadsetScene.jsx steps it in the render loop. Only the
// helmet's lazy chunk (and the unit tests) import it.
//
// One timeline, p in 0..1, runs forwards to put the helmet on and backwards
// to take it off, so "off" is "on" in reverse: the eyes dim, the faceplate
// lifts, the side panels and the chin band let go, the crown lifts away and
// the headset settles back. Every pose is a function of p alone, so a press
// mid-way just turns p round from where it is.
//
// The windows, in seconds of the 1.2 s "on" run (p = t / SUIT.onS):
//   headset  0.00–0.40  drops away and fades (it accelerates: a fall);
//   crown    0.20–0.62  comes down from above and seats;
//   chin     0.42–0.84  rises from below;
//   sides    0.45–0.86  clamp in from the sides;
//   face     0.70–1.06  the faceplate swings down shut;
//   eyes     1.00–1.20  the slits ignite: a flicker, a dip, then on.
export const SUIT = { onS: 1.2, offS: 1.0, rampS: 0.08 };
export const SUIT_WINDOWS = {
  headset: [0, 0.4],
  crown: [0.2, 0.62],
  chin: [0.42, 0.84],
  sides: [0.45, 0.86],
  face: [0.7, 1.06],
  eyes: [1.0, 1.2],
};

const clamp01 = (x) => Math.min(1, Math.max(0, x));

// A window's own progress, 0..1 (linear), at timeline p.
export const local = (p, [a, b]) => clamp01((p * SUIT.onS - a) / (b - a));

export const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const easeInCubic = (k) => k * k * k;
export const easeOutCubic = (k) => 1 - (1 - k) ** 3;
// Overshoots by a few per cent, then settles: a plate seating with weight.
export const easeOutBack = (k, s = 1.2) => {
  if (k <= 0) return 0;
  if (k >= 1) return 1;
  const c = s + 1;
  return 1 + c * (k - 1) ** 3 + s * (k - 1) ** 2;
};

// The eye slits' brightness over their window: a first flicker, a dip, then
// on, with a small flash just past the dip. 0 at k = 0, exactly 1 at k = 1.
export function ignite(k) {
  if (k <= 0) return 0;
  if (k >= 1) return 1;
  if (k < 0.18) return (k / 0.18) * 0.9;
  if (k < 0.32) return 0.9 - ((k - 0.18) / 0.14) * 0.75;
  const on = 0.15 + 0.85 * easeOutCubic((k - 0.32) / 0.68);
  return on + 0.35 * Math.exp(-(((k - 0.55) / 0.12) ** 2)) * (1 - k);
}

// Every part's progress at timeline p: each window's eased share, 0 (off)
// to 1 (in place), and each plate's opacity.
export function suitAt(p) {
  const w = (k) => local(p, SUIT_WINDOWS[k]);
  const head = w("headset");
  const out = { headset: { drop: easeInCubic(head), fade: 1 - smoothstep(0.05, 0.95, head), gone: head >= 1 } };
  for (const k of ["crown", "chin", "sides", "face"]) {
    const t = w(k);
    out[k] = { k: t, seat: k === "face" ? easeOutBack(t, 0.6) : easeOutBack(t, 0.9), fade: smoothstep(0, 0.35, t) };
  }
  out.eyes = ignite(w("eyes"));
  return out;
}

// One frame of the timeline. `s` is { p, v } (v in p per second); target is
// 0 or 1. The speed eases in over rampS, so a press mid-way turns round
// smoothly instead of snapping. Returns true while it still moves.
export function stepSuit(s, target, dtS) {
  const dt = Math.min(Math.max(dtS, 0), 0.05);
  const want = target > s.p ? 1 / SUIT.onS : target < s.p ? -1 / SUIT.offS : 0;
  if (want === 0 && s.v === 0) return false;
  s.v += (want - s.v) * (1 - Math.exp(-dt / SUIT.rampS));
  s.p += s.v * dt;
  if ((target === 1 && s.p >= 1) || (target === 0 && s.p <= 0)) {
    s.p = target;
    s.v = 0;
    return false;
  }
  if (s.p > 1 || s.p < 0) {
    // Still turning round past an end it isn't going to: hold it there.
    s.p = clamp01(s.p);
  }
  return true;
}
