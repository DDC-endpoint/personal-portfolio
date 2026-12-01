// § 07 Lens, the strip on a curve (revisions R7, replacing the V5 depth
// fly-through): the photos in a row along a shallow curve, and the pinned
// scroll sliding them sideways along it. Nearest and largest at the centre,
// receding in depth toward either edge, and keeping the curve as they leave.
// Pure maths, shared by the 3D scene (components/lens/CollageScene.jsx) and
// the DOM over it (the frames' buttons and captions:
// components/lens/LensCollage.jsx), so both put a frame at the same spot.
//
// Units are scene units. The camera sits at (0, 0, cameraDistance(view)) and
// looks down -z, with a vertical field of view of COLLAGE.fov. The curve is
// the front of a vertical cylinder of COLLAGE.radius whose front touches
// z = 0: a frame `s` units along the strip from the centre (arc length;
// negative to the left) sits at curvePose(s), turned to lie along the curve.
// A frame is a 3:4 portrait plane (mat included) of width COLLAGE.w.

export const COLLAGE = {
  fov: 40, // degrees, vertical
  aspect: 4 / 3, // a frame's height over its width (the photos are 3:4)
  w: 1, // a frame's width
  mat: 0.04, // the ivory mat round the photo, as a share of the frame's width
  radius: 4.2, // the curve's radius: shallow, the next frames turned ~16° and ~33°
  pitch: 1.2, // frame centre to frame centre, along the curve
  maxTurn: (80 * Math.PI) / 180, // a guard: further round than this a frame is always hidden
  // A frame turning away from the camera (the edges of a wide screen) fades
  // out as the cosine of the angle it's seen at falls from fadeFrom to
  // fadeTo, and is hidden from there: it never shows edge-on or from behind.
  fadeFrom: 0.3,
  fadeTo: 0.12,
  near: 0.3, // a frame's corner closer than this to the camera hides it
  // The centre frame's share of the box's height, and at most this share of
  // its width (tall screens back the camera off).
  frameShare: { height: 0.54, width: 0.42 },
  pinVhPerStep: 50, // the pin's extra scroll per frame-to-frame step, in svh
  sharp: 1.4, // focusMix: sharp within this far along the strip…
  soft: 3.8, // …fully soft from this far
  developNear: 0.5, // the halftone develop: the photo from this far right of the centre…
  developFar: 2.6, // …the dots from this far
};

const clamp01 = (v) => (v > 1 ? 1 : v > 0 ? v : 0); // NaN → 0
const finite = (v) => (Number.isFinite(v) ? v : 0);
const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const tanHalf = () => Math.tan((COLLAGE.fov * Math.PI) / 360);

// The pose `s` units along the curve from its centre: { x, z, rotY }, with
// rotY three.js's rotation about y (a positive turn sends the frame's right
// edge away from the camera). Frames face outward from the curve, as on the
// outside of a cylinder: those on the right turn away from the middle, toward
// the right, and the further round, the more they're seen edge-on.
export function curvePose(s) {
  const R = COLLAGE.radius;
  const a = finite(s) / R;
  return { x: R * Math.sin(a), z: R * (Math.cos(a) - 1), rotY: a };
}

// Every frame's place with the strip slid `offset` units left (0: the first
// frame centred): { n, s, x, y, z, rotY, w }, in reading order.
export function curveLayout(frames, offset = 0) {
  const o = finite(offset);
  return frames.map((f, i) => {
    const s = i * COLLAGE.pitch - o;
    return { n: f.n, s, ...curvePose(s), y: 0, w: COLLAGE.w };
  });
}

// How far the strip has slid at progress 0..1 through the pin: from the
// first of `count` frames centred to the last.
export const stripOffset = (progress, count) => clamp01(progress) * Math.max(0, finite(count) - 1) * COLLAGE.pitch;

// The progress that centres frame `i` of `count`.
export const progressForFrame = (i, count) => (count > 1 ? clamp01(i / (count - 1)) : 0);

// How soft a frame `s` along the strip is: 0 (sharp) within COLLAGE.sharp of
// the centre, rising to 1 at COLLAGE.soft, either side. The scene blends a
// pre-blurred copy in by it.
export const focusMix = (s) => smoothstep(COLLAGE.sharp, COLLAGE.soft, Math.abs(finite(s)));

// How far a frame `s` along the strip has developed from the halftone dots
// into the photo (0 → 1; lib/halftone.js → developMix takes it from there):
// frames coming in from the right develop as they near the centre, and a
// frame that has passed it stays developed (as the DOM strip's tiles do once
// past the middle). Tied straight to the scroll, so scrolling back turns them
// back.
export const developAt = (s) =>
  Number.isFinite(s) ? clamp01((COLLAGE.developFar - s) / (COLLAGE.developFar - COLLAGE.developNear)) : 0;

// The camera's distance from the curve's front for a view box ({ width,
// height } px): the centre frame takes frameShare.height of the height, or
// less on a tall screen, where it keeps to frameShare.width of the width.
export function cameraDistance(view) {
  const t = tanHalf();
  const aspect = view.width > 0 && view.height > 0 ? view.width / view.height : 1;
  const h = COLLAGE.w * COLLAGE.aspect;
  return Math.max(h / (2 * t * COLLAGE.frameShare.height), COLLAGE.w / (2 * t * aspect * COLLAGE.frameShare.width));
}

// How squarely a frame turned `rotY` round the curve faces a camera `D` in
// front of the curve's front: the cosine of the angle between the frame's
// normal and its line to the camera. 0 or less is edge-on or facing away
// (where (D + R)·cos(rotY) ≤ R): the plane's back, which the scene doesn't
// draw.
export function viewCos(rotY, D) {
  const R = COLLAGE.radius;
  const a = finite(rotY);
  const toCam = Math.hypot(R * Math.sin(a), D + R - R * Math.cos(a));
  return toCam > 0 ? ((D + R) * Math.cos(a) - R) / toCam : 1;
}

// A frame's opacity for how squarely it faces the camera (viewCos): 1 down
// to COLLAGE.fadeFrom, 0 at COLLAGE.fadeTo and below, where it's hidden. The
// one rule for the scene's frames and the DOM's buttons and captions.
export function turnFade(rotY, D) {
  if (Math.abs(finite(rotY)) > COLLAGE.maxTurn) return 0;
  return smoothstep(COLLAGE.fadeTo, COLLAGE.fadeFrom, viewCos(rotY, D));
}

// Where `frame` (a curveLayout entry) lands on screen, in px of a view box
// `view` ({ width, height }): the box round its four projected corners,
// { left, top, width, height, distance, fade, visible }, `fade` its
// turnFade. Not visible when it's turned away far enough to be hidden
// (turnFade 0), when a corner is within COLLAGE.near of the camera, when it's
// wholly off the view, or when the view is empty.
export function projectFrame(frame, view) {
  const W = view.width, H = view.height;
  const D = cameraDistance(view);
  const distance = D - frame.z;
  const fade = turnFade(frame.rotY, D);
  const hidden = { left: 0, top: 0, width: 0, height: 0, distance, fade: 0, visible: false };
  if (!(W > 0 && H > 0) || fade <= 0) return hidden;
  const t = tanHalf();
  const aspect = W / H;
  const hw = frame.w / 2;
  const hh = (frame.w * COLLAGE.aspect) / 2;
  const c = Math.cos(frame.rotY), sn = Math.sin(frame.rotY);
  let l = Infinity, r = -Infinity, tp = Infinity, b = -Infinity;
  for (const sx of [-1, 1]) {
    // A corner's x and depth (three's rotation about y: local x → (cos, -sin)).
    const x = frame.x + sx * hw * c;
    const d = D - (frame.z - sx * hw * sn);
    if (!(d > COLLAGE.near)) return hidden;
    const px = (x / (d * t * aspect) + 1) * (W / 2);
    for (const sy of [-1, 1]) {
      const py = (1 - (frame.y + sy * hh) / (d * t)) * (H / 2);
      l = Math.min(l, px);
      r = Math.max(r, px);
      tp = Math.min(tp, py);
      b = Math.max(b, py);
    }
  }
  const visible = l < W && r > 0 && tp < H && b > 0;
  return { left: l, top: tp, width: r - l, height: b - tp, distance, fade, visible };
}
