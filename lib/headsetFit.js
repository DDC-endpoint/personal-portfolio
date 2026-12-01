// The hero headset's pure numbers (docs/v5/design.md § 6.1 → "The headset
// (3D)"); components/hero/HeadsetScene.jsx draws it.
//
// The scene's frame: the camera sees the photo stage (4:5) as exactly 1 unit
// tall at z = 0, centred on the origin, so x runs -0.4..0.4 and y -0.5..0.5
// at any stage size. The photo fills the stage (object-contain, same 4:5), so
// a fit in these units holds the headset on the head whatever the stage's
// pixel size. The model (public/models/headset.glb) is in metres, head-centred.
import { ARRIVAL, timing } from "./heroArrival.js";

// Tuned by eye on the photo, at 1440 × 900 and 390 × 844: the band on the
// hair, the cups over the ears, the mic towards the mouth. The photo's ears
// sit lower against the eyes than the model's, so the headset pitches back
// a little (rotation x < 0) to bring the visor up over the eyes. In stage
// units the same fit sits right at both sizes; the two stay separate so
// either can be nudged on its own.
//
// The photo is framed head and shoulders, 1.4× closer than V5's first cut
// (scripts/process-hoodie.mjs → FRAME: 800 × 1000 of the 1120 × 1400 base,
// from x 173 and 120 px above its top), so the fit is that first one
// (position [0.011, 0.191], scale 1.55, in the base's frame) carried into the
// new frame: the head is 1.4× bigger on the same stage, and so is the headset.
export const FIRST_CUT_SCALE = 1.55;
export const HEADSET_FIT = {
  desktop: { position: [0.002, -0.052, 0], scale: 2.17, rotation: [-0.15, 0, 0] },
  phone: { position: [0.002, -0.052, 0], scale: 2.17, rotation: [-0.15, 0, 0] },
};

// The visor, 20% bigger than the model's own (revisions 2026-12-01 § 3):
// scaled about the point on the head's centre line at its eye-line height
// (model metres, scripts/build-headset.mjs → VISOR.y), so it grows round the
// eyes, its ends tucking into the cups' front shells
// (components/hero/headsetMaterials.js applies it to every layer).
export const VISOR_FIT = { scale: 1.2, about: [0, 0.012, 0] };

// The still (public/hero/headset-still.webp) waits hidden on the full tier
// while the live headset loads. If the scene isn't live by the end of the
// arrival's draw plus this grace, the still fades in (components/hero/
// useHeadsetStill.js).
export const STILL_GRACE_S = 1;

// That failsafe, in ms from the reveal.
export const stillFailsafeMs = () => {
  const { delay, duration } = timing(ARRIVAL.draw);
  return delay + duration + STILL_GRACE_S * 1000;
};

// The layout's own phone/tablet line (md, 48rem).
export const PHONE_BELOW_PX = 768;

// The fit for a window `widthPx` wide (CSS px).
export const fitFor = (widthPx) => (widthPx < PHONE_BELOW_PX ? HEADSET_FIT.phone : HEADSET_FIT.desktop);

// The idle scan: an electric band passes down the headset (dome → cups →
// fade) once per period, taking sweepS of it; the rest of the period it's
// gone, so the scene has nothing to redraw.
export const SCAN = { periodS: 3, sweepS: 1.5 };

// The band's place, 0 (top) → 1 (bottom), `t` seconds after the first scan
// starts; null while it rests (and before it starts).
export function scanAt(t) {
  if (t < 0) return null;
  const phase = t % SCAN.periodS;
  return phase <= SCAN.sweepS ? phase / SCAN.sweepS : null;
}

// The uStage uniform: a DOMRect (CSS px, viewport frame) as [x, y, width,
// height] in the canvas's drawing-buffer pixels, origin bottom left, which is
// gl_FragCoord's frame. The stage canvas is fixed over the whole viewport, so
// its frame is the viewport's.
export const stageRect = (rect, canvasHeightCss, dpr) => [
  rect.left * dpr,
  (canvasHeightCss - rect.bottom) * dpr,
  rect.width * dpr,
  rect.height * dpr,
];

// Dev-only switches, read from the page's query (`dev`: not a production
// build; production ignores both):
//   ?still=1  the capture mode of scripts/render-headset-still.mjs: the
//             photo and the HUD hide, the headset is drawn whole at once,
//             with no scan and an empty trail;
//   ?trail=1  the trail mask held full, to see the in-game layer everywhere
//             (until plan Task 14 builds the real trail);
//   ?ghost=0  no ghost lap: only the pointer and taps paint the trail (e2e
//             uses it to measure the pointer on its own).
export function sceneFlags(search, dev) {
  const q = new URLSearchParams(search);
  const still = dev && q.get("still") === "1";
  return { still, trail: dev && !still && q.get("trail") === "1", ghost: !(dev && q.get("ghost") === "0") };
}
