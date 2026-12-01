import { TRAIL } from "./trail.js";

// The site-wide cursor mist (docs/v5/revisions-2026-12-01.md): the hero's
// trail, drawn flat in 2D at half the hero mist's strength. Same stamp sizes,
// spacing and fade as the hero's trail (lib/trail.js); only the strength is
// its own. Overlapping stamps saturate (as the hero's mask does), so the
// canvas is drawn at full alpha and CSS opacity sets the strength.
export const MIST = { alpha: TRAIL.mistAlpha / 2, maxStamps: 160, dprCap: 1, z: 36 };

// Mist is for a fine hovering pointer, with motion and colours allowed.
export function mistWanted({ finePointer, reducedMotion, forcedColors }) {
  return Boolean(finePointer) && !reducedMotion && !forcedColors;
}

// The stamps still alive at `now` (ms): an age under `lifeS` seconds.
export function liveStamps(stamps, now, lifeS = TRAIL.lifeS) {
  return stamps.filter((s) => (now - s.t) / 1000 < lifeS);
}

// The hero's own 3D trail covers the stage while it is drawing; the mist
// stays out of its way then.
export function mistSuppressed({ heroOnScreen, heroHas3D }) {
  return Boolean(heroOnScreen && heroHas3D);
}
