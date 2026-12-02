// The card → case-study zoom (docs/v5/design.md § 5.4, plan Task 25): its
// flight's geometry and timing, the arc's memory of the card it zoomed from,
// and which Back/Forward steps cross a zoom. Pure (sessionStorage aside,
// always behind try/catch). The runtime is components/transition/zoomFlight.js,
// ZoomLink.jsx and zoomState.js.
//
// The flight (since 2026-12-03; until then a view transition, whose start and
// end each restyled the whole document): a fixed overlay, an outer box that
// clips and an inner box that holds the shot. The box travels from the card's
// rectangle to the hero's (or back) and changes shape on the way; the shot
// fills it as the view transition's image pair did, cover-fitted and cropped
// from the top (object-fit: cover; object-position: top). Both boxes are laid
// out once, at `base` (the larger end), and moved by transform alone, so the
// compositor runs the whole flight. The box at progress p is the straight mix
// of the two rectangles (as the transition's group, whose width, height and
// translation it eased together).

// The view transition's group animation: 0.7 s on the site's ease-out.
export const ZOOM_MS = 700;
export const ZOOM_EASE = [0.22, 1, 0.36, 1];
// The sample grid of the inner box's keyframes (the outer box's transform is
// a straight mix too, but sampled on the same grid so the two stay in step).
const STEP_MS = 1000 / 120;

// A CSS cubic-bezier(x1, y1, x2, y2) as a function of time (0..1).
export function cubicBezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const x = (s) => ((ax * s + bx) * s + cx) * s;
  const y = (s) => ((ay * s + by) * s + cy) * s;
  const dx = (s) => (3 * ax * s + 2 * bx) * s + cx;
  return (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let s = t;
    for (let i = 0; i < 8; i++) {
      const e = x(s) - t;
      if (Math.abs(e) < 1e-7) return y(s);
      const d = dx(s);
      if (Math.abs(d) < 1e-6) break;
      s -= e / d;
    }
    // Newton stalled: bisect.
    let lo = 0, hi = 1;
    s = t;
    for (let i = 0; i < 40; i++) {
      const e = x(s) - t;
      if (Math.abs(e) < 1e-7) break;
      if (e > 0) hi = s;
      else lo = s;
      s = (lo + hi) / 2;
    }
    return y(s);
  };
}
export const easeZoom = cubicBezier(...ZOOM_EASE);

// Rectangles are { x, y, w, h } in client px.
export const mix = (a, b, p) => ({ x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p, w: a.w + (b.w - a.w) * p, h: a.h + (b.h - a.h) * p });

// The inner box at `base`: the shot (aspect r, width / height) cover-fitted
// into it, { w, h }.
export function coverBox(base, r) {
  const w = Math.max(base.w, base.h * r);
  return { w, h: w / r };
}

const n = (v) => Number(v.toFixed(4));
// The two transforms that draw the overlay over `box`, its outer box laid
// out at `base`'s size (transform-origin 0 0, at the viewport's 0, 0) and
// its inner box at `inner`'s: the outer moves and stretches to `box`; the
// inner undoes the stretch and scales the shot to cover `box`, centred
// across and from the top down.
export function placeAt(box, base, inner) {
  const sx = box.w / base.w;
  const sy = box.h / base.h;
  const s = Math.max(box.w / inner.w, box.h / inner.h);
  const x = (box.w - inner.w * s) / 2;
  return {
    outer: `translate(${n(box.x)}px, ${n(box.y)}px) scale(${n(sx)}, ${n(sy)})`,
    inner: `translate(${n(x / sx)}px, 0px) scale(${n(s / sx)}, ${n(s / sy)})`,
  };
}

// The flight's keyframes from rectangle `from` to `to`: { outer, inner },
// each a list of { offset, transform } on the sample grid, the easing worked
// into the offsets' values (play them with easing "linear").
export function flightFrames(from, to, base, inner, ms = ZOOM_MS) {
  const steps = Math.max(1, Math.round(ms / STEP_MS));
  const outer = [];
  const innerFrames = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const k = placeAt(mix(from, to, easeZoom(t)), base, inner);
    outer.push({ offset: t, transform: k.outer });
    innerFrames.push({ offset: t, transform: k.inner });
  }
  return { outer, inner: innerFrames };
}

// The arc card a zoom left from, so Back turns the shelf to it.
export const ARC_KEY = "ddc:arc";

export function rememberArc(slug) {
  try {
    sessionStorage.setItem(ARC_KEY, slug);
  } catch {
    // no storage (private mode, blocked): Back lands where the page was left
  }
}

export function recallArc() {
  try {
    return sessionStorage.getItem(ARC_KEY) || null;
  } catch {
    return null;
  }
}

export function forgetArc() {
  try {
    sessionStorage.removeItem(ARC_KEY);
  } catch {
    // nothing to forget
  }
}

// The zoom (an edge { from, to, slug, fromKey?, toKey? }) a Back or Forward
// step from page `a` to page `b` crosses, in either direction; the latest
// wins. null: the step isn't a zoom, so the curtain takes it.
//
// Where the Navigation API gives history entries keys, an edge carries the
// keys of the two entries it joined and `keys` ({ a, b }: the entries this
// step goes between) decides: the step must be between those very entries.
// A curtain step that merely lands on the same two URLs later (zoom, then
// the nav's Work link back to /portfolio) is not the zoom. An edge without
// keys, or a step without them (no Navigation API), is matched by URL pair.
export function findZoomEdge(edges, a, b, keys = null) {
  for (let i = edges.length - 1; i >= 0; i--) {
    const e = edges[i];
    if (e.fromKey && e.toKey && keys?.a && keys?.b) {
      if ((e.fromKey === keys.a && e.toKey === keys.b) || (e.fromKey === keys.b && e.toKey === keys.a)) return e;
      continue;
    }
    if ((e.from === a && e.to === b) || (e.from === b && e.to === a)) return e;
  }
  return null;
}
