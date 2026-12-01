import { TRAIL } from "./trail.js";

// The site-wide cursor mist (docs/v5/revisions-2026-12-01.md): the hero's
// trail, drawn flat in 2D at half the hero mist's strength. Same stamp sizes,
// spacing and fade as the hero's trail (lib/trail.js); only the strength is
// its own. Overlapping stamps saturate (as the hero's mask does), so the
// canvas is drawn at full alpha and CSS opacity sets the strength.
// Strength, measured (R5 review, a pointer sweep vs no sweep, peak per-channel
// delta in 8-bit screenshots, cursor hidden): the hero's 3D mist over its
// stage peaks at 17 levels light and 16 dark; this mist at 0.04 peaks at 9
// light and 8 dark, about half of the hero's.
export const MIST = { alpha: TRAIL.mistAlpha / 2, maxStamps: 160, dprCap: 1, z: 36 };

// Mist is for a fine hovering pointer, with motion and colours allowed.
export function mistWanted({ finePointer, reducedMotion, forcedColors }) {
  return Boolean(finePointer) && !reducedMotion && !forcedColors;
}

// The stamps still alive at `now` (ms): an age under `lifeS` seconds.
export function liveStamps(stamps, now, lifeS = TRAIL.lifeS) {
  return stamps.filter((s) => (now - s.t) / 1000 < lifeS);
}

// The hero's own 3D trail draws exactly when the pointer is over the stage,
// the headset has finished drawing (stage data-headset="drawn", which the
// trail's pointer handler also waits for) and the scroll's exit hasn't drawn
// the headset away (HeadsetScene: lit only while exit draw > 0, mirrored in
// the headset layer's opacity, "0" at draw 0). The mist stays out of its way
// only then, so there is neither a gap nor a stack.
export function mistSuppressed({ overDrawnStage, headsetLayerOpacity }) {
  return Boolean(overDrawnStage) && headsetLayerOpacity !== "0";
}
