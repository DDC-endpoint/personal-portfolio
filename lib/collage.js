// § 07 Lens, the drifting collage (docs/v5/design.md § 6.6): the photos as
// planes at different depths in a pinned stretch, and the camera flying
// forward through them as the page scrolls. Pure maths, shared by the 3D
// scene (components/lens/CollageScene.jsx) and the DOM over it (captions,
// the frames' buttons, the fallback collage: components/Lens.jsx), so both
// place a frame at the same spot on screen.
//
// Units are scene units. The camera looks down -z from (0, 0, cameraZ), with
// a vertical field of view of COLLAGE.fov. A frame is a 3:4 portrait plane
// (mat included) of width w, centred at (x, y, z), facing the camera.

export const COLLAGE = {
  fov: 40, // degrees, vertical
  aspect: 4 / 3, // a frame's height over its width (the photos are 3:4)
  mat: 0.04, // the ivory mat round the photo, as a share of the frame's width (the grid tiles' 8 px on ~210)
  near: 0.3, // closer than this, a frame is hidden (it would fill the screen)
  pastFar: 0.6, // how far past the farthest frame the camera ends
  travelEnd: 0.86, // the share of the stretch the flight takes; the rest holds for the note card
  viewDistance: 3.4, // where a frame sits from the camera when brought to it (keyboard focus)
  pinVhPerFrame: 45, // the stretch's extra scroll, per frame, in svh
  sharp: 2, // focusMix: sharp within this distance…
  soft: 8, // …fully soft from this one
  developFar: 6, // the halftone develop: dots from this distance…
  developNear: 2.2, // …the photo from this one
};

// The six frames the phone collage shows (design § 6.6: 6 of the 10).
export const PHONE_PICKS = ["01", "04", "05", "07", "09", "10"];

const WIDTH = { desktop: { hero: 1, single: 0.62 }, mobile: { hero: 0.72, single: 0.6 } };

// Each slot's centre, nearest first. Desktop: alternately left and right of a
// clear corridor, so every frame drifts out at the side before it would fill
// the screen. Phones: alternately above and below, so they drift out at the
// top and bottom.
const SLOTS = {
  desktop: [
    [-1.05, 0.05, -2.4],
    [0.95, 0.45, -3.3],
    [-0.85, -0.5, -4.3],
    [1.15, -0.25, -5.3],
    [-1.1, 0.5, -6.3],
    [0.8, -0.55, -7.3],
    [-1.2, -0.15, -8.3],
    [1.05, 0.5, -9.4],
    [-0.8, -0.45, -10.6],
    [0.9, 0.1, -11.8],
  ],
  mobile: [
    [-0.1, 0.8, -2.6],
    [0.12, -0.85, -4.2],
    [-0.12, 0.78, -5.8],
    [0.1, -0.8, -7.4],
    [-0.1, 0.82, -9.0],
    [0.1, -0.78, -10.6],
  ],
};

const clamp01 = (v) => (v > 1 ? 1 : v > 0 ? v : 0); // NaN → 0
const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// The frames' places: all ten on desktop, the phone picks on mobile, in
// reading order, nearest first. Fixed tables, so every call is the same.
export function collageLayout(frames, { mobile }) {
  const kind = mobile ? "mobile" : "desktop";
  const picked = mobile ? frames.filter((f) => PHONE_PICKS.includes(f.n)) : frames;
  return picked.slice(0, SLOTS[kind].length).map((f, i) => {
    const [x, y, z] = SLOTS[kind][i];
    return { n: f.n, x, y, z, w: f.hero ? WIDTH[kind].hero : WIDTH[kind].single };
  });
}

const farZ = (layout) => layout.reduce((m, f) => Math.min(m, f.z), 0);
const endZ = (layout) => farZ(layout) - COLLAGE.pastFar;

// The camera's z at progress 0..1 through the stretch: from 0 to just past
// the farthest frame over the first travelEnd of it, then holding there
// while the note card closes the stretch.
export function cameraZ(progress, layout) {
  const t = clamp01(progress / COLLAGE.travelEnd);
  return t === 0 ? 0 : t * endZ(layout);
}

// The progress that brings the camera to viewDistance in front of `frame`
// (0 if it's already that close at the start).
export function progressForFrame(frame, layout) {
  const z = frame.z + COLLAGE.viewDistance;
  return clamp01((z / endZ(layout)) * COLLAGE.travelEnd);
}

// How soft a frame at `distance` is: 0 (sharp) within COLLAGE.sharp, rising
// to 1 at COLLAGE.soft. The scene blends a pre-blurred copy in by it.
export const focusMix = (distance) => smoothstep(COLLAGE.sharp, COLLAGE.soft, distance);

// How far a frame at `distance` has developed from the halftone dots into
// the photo (0 → 1, lib/halftone.js → developMix takes it from there): tied
// straight to the flight, so scrolling back turns it back into dots.
export const developAt = (distance) =>
  clamp01((COLLAGE.developFar - distance) / (COLLAGE.developFar - COLLAGE.developNear));

// Where `frame` lands on screen with the camera at `camZ`, in px of a view
// box `view` ({ width, height }): { left, top, width, height, distance,
// visible }. Not visible once the camera is within COLLAGE.near of it (or
// past it), when it's wholly off the view, or when the view is empty.
export function projectFrame(frame, camZ, view, fov = COLLAGE.fov) {
  const distance = camZ - frame.z;
  const W = view.width, H = view.height;
  const halfH = distance * Math.tan((fov * Math.PI) / 360);
  if (!(W > 0 && H > 0 && distance > COLLAGE.near && halfH > 0)) {
    return { left: 0, top: 0, width: 0, height: 0, distance, visible: false };
  }
  const halfW = halfH * (W / H);
  const width = (frame.w / (2 * halfW)) * W;
  const height = ((frame.w * COLLAGE.aspect) / (2 * halfH)) * H;
  const cx = ((frame.x / halfW + 1) / 2) * W;
  const cy = ((1 - frame.y / halfH) / 2) * H;
  const left = cx - width / 2;
  const top = cy - height / 2;
  const visible = left < W && left + width > 0 && top < H && top + height > 0;
  return { left, top, width, height, distance, visible };
}
