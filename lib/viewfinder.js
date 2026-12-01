// § 07 Lens, the camera viewfinder (revisions round 2, Q5; replaces R7's
// strip on a curve): one photo at a time in a viewfinder HUD, the section
// pinned while the scroll steps through the frames. Pure maths and timings,
// shared by components/lens/Viewfinder.jsx and its tests.
//
// The pin is a tall track with a sticky frame (as the arc's). Its scroll is
// split into one equal share per frame: frame i shows while the progress
// through the pin is in [i / count, (i + 1) / count), so the last frame holds
// for a whole share before the pin releases.

export const VIEWFINDER = {
  stepSvh: 45, // the pin's scroll per frame, in svh
  photoShare: 0.56, // the photo's height, as a share of the viewport's (spec § 4 caps it at 0.6)
  // The shutter: the blades close, the next photo is put in, they open.
  blinkCloseMs: 90,
  blinkOpenMs: 150,
  // Then the photo develops from its halftone print (lib/halftone.js).
  developMs: 750,
  // The develop waits for the print at most this long (a slow photo still
  // develops, from a bare field).
  printWaitMs: 1500,
};

const clamp01 = (v) => (v > 1 ? 1 : v > 0 ? v : 0); // NaN → 0
const whole = (v) => (Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);

// The pin's extra scroll for `count` frames, in svh.
export const pinSvh = (count) => whole(count) * VIEWFINDER.stepSvh;

// The frame (0-based) shown at progress 0..1 through the pin.
export function frameAt(progress, count) {
  const n = whole(count);
  if (n < 1) return 0;
  return Math.min(n - 1, Math.floor(clamp01(progress) * n));
}

// The progress at the middle of frame i's share: where a step to it lands.
export function progressForFrame(i, count) {
  const n = whole(count);
  if (n < 1) return 0;
  return clamp01((Math.min(n - 1, whole(i)) + 0.5) / n);
}

// The counter, "01 / 10".
const pad = (v) => String(v).padStart(2, "0");
export const counterLabel = (i, count) => `${pad(whole(i) + 1)} / ${pad(whole(count))}`;
