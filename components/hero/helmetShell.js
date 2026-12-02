import { BufferGeometry, Float32BufferAttribute, LatheGeometry, Quaternion, Vector2, Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// The hero helmet's shell (docs/v5/helmet.md, "Revision 2"): an original
// armoured helmet, sculpted from profile curves rather than primitives.
// Pure geometry (three.js buffers only, no materials), so components/hero/
// helmet.js dresses it and a render harness can look at it on its own.
//
// Frame: the headset's (scripts/build-headset.mjs): head-centred metres, +Y
// up, facing +Z, the wearer's left on +X.
//
// How the shell is made
// ---------------------
// It is a loft of horizontal cross-sections, one per height y, between the
// chin (y = Y_BOT) and the crown's top (Y_TOP), driven by profile curves:
//   W(y)    the front view: the half-width over the ears, narrowing to the
//           jaw and the chin;
//   Zf(y),  the side view: how far the face stands forward of z0(y) (with
//   Zb(y)   a ridge across the mid-face at Y_RIDGE and the chin's corner),
//           and the back of the head behind it (z0 leans the crown back);
//   Zs(y)   the face's depth with no ridge, which the face's corners and
//           the sides follow, so the ridge stays on the faceplate;
//   a*, b*  the top plan: where each crease line sits in the section, as a
//           fraction of W, Zf and Zb.
// The section at y is a closed curve through ten vertices: the front centre
// (V0), the cheek crease (V1), the face's corner (V2), the widest point over
// the ear (V3), the back corner (V4) and the back centre (V5), mirrored to
// the wearer's right. Between vertices it's a cubic Hermite curve. At a
// smooth vertex the tangent runs on through it (Catmull-Rom); at a crease
// vertex each side leaves along its own chord, bowed out a few degrees, so
// the faces between creases are flat-ish facets that meet at a crisp edge.
// How sharp each crease is varies with height (s0..s2): hard down the face,
// softening over the crown, where the cheek creases run on as a top plate
// either side of the spine.
// Above Y_CAP each silhouette rounds over into an elliptical cap, matched in
// value and slope, so the crown closes in a dome with no point.
//
// Coordinates on the shell: (w, y), w the place round the section: 0 the
// front centre, ±1 the cheek creases, ±2 the face's corners, ±3 over the
// ears, ±4 the back corners, ±5 the back centre (+ the wearer's left).
// Integer w are the crease columns; every grid below puts a column exactly
// on each one it crosses and splits its normals there, so the metal's
// highlights break cleanly at the creases.
//
// The plates are regions of (w, y) cut along designed seam lines, each
// HALF_GAP clear of its seam, so a 2.5 mm gap shows the dark undersuit:
//   crown  the top and back, down to the rim behind the ears; its front edge
//          is the brow, a forward-swept chevron; a raised spine runs along
//          its centre line;
//   face   brow to chin band, between the face's side seams (just past the
//          corner creases): a central crease, angular cheek facets, the
//          mid-face ridge, the eye slits and one vent cluster;
//   sides  two panels from the face seam back over the ears, the top edge
//          sweeping back over a stepped ear disc and down to the rim behind;
//   chin   a squared band under the faceplate, round the jaw.
// Each plate is a shell THICK deep: its outer surface, a bevel round its
// edge, a wall down to an inner surface. Each also carries its wireframe:
// its outline, its creases and its silhouette from the hero's camera.

const DEG = Math.PI / 180;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth01 = (x) => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};

export const Y_TOP = 0.147;
const Y_CAP = 0.1;
const Y_BOT = -0.106;
// The chin's lower corner: a crease row round the chin band.
const Y_CHIN_CORNER = -0.099;
// The mid-face ridge: a crease row across the faceplate at the nose, where
// the eye band above leans back and the lower face below falls away.
const Y_RIDGE = -0.012;
const HALF_GAP = 0.00125;
const THICK = 0.003;
const BEVEL = { w: 0.0008, d: 0.0008 };
// Wireframe lines stand this far proud of their surface.
const LIFT = 0.0004;
// Each plate's height over the shell, so the layers stack cleanly: the crown
// highest (its front edge overhangs the faceplate as the brow).
// The head inside it, as an ellipsoid's radii: the helmet's depth-only
// stand-in (components/hero/helmet.js). Smaller than the headset's
// (scripts/build-headset.mjs → HEAD) so it stays inside the shell's steep
// cheek facets, where it would punch holes in the faceplate.
export const HEAD_STANDIN = [0.065, 0.099, 0.083];
export const OUT = { face: 0, chin: 0.0012, side: 0.0016, crown: 0.0018, under: -0.0055, inlay: 0.00035 };
// How far a crease's facets bow out from flat.
const BOW = 3.5 * DEG;

// ---- Profiles -----------------------------------------------------------------

// A smooth curve through knots [y, value, sharp?] (cubic Hermite, Catmull-
// Rom slopes; a sharp knot keeps each side's own slope: a crease).
function spline(knots) {
  const n = knots.length;
  const ys = knots.map((k) => k[0]), vs = knots.map((k) => k[1]);
  const slope = (i) => (vs[i + 1] - vs[i]) / (ys[i + 1] - ys[i]);
  const mIn = [], mOut = [];
  for (let i = 0; i < n; i++) {
    const l = i > 0 ? slope(i - 1) : null, r = i < n - 1 ? slope(i) : null;
    if (l === null) mIn[i] = mOut[i] = r;
    else if (r === null) mIn[i] = mOut[i] = l;
    else if (knots[i][2]) [mIn[i], mOut[i]] = [l, r];
    else mIn[i] = mOut[i] = (l + r) / 2;
  }
  return (y) => {
    if (y <= ys[0]) return vs[0] + mOut[0] * (y - ys[0]);
    if (y >= ys[n - 1]) return vs[n - 1] + mIn[n - 1] * (y - ys[n - 1]);
    let i = 0;
    while (y > ys[i + 1]) i++;
    const h = ys[i + 1] - ys[i], t = (y - ys[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * vs[i] + (t3 - 2 * t2 + t) * h * mOut[i] + (-2 * t3 + 3 * t2) * vs[i + 1] + (t3 - t2) * h * mIn[i + 1];
  };
}

// A silhouette that closes over the top: the spline up to Y_CAP, then a
// quarter ellipse matched to its value and slope there, reaching 0 at Y_TOP
// with an upright tangent (a dome, not a point).
function capped(knots) {
  const f = spline(knots);
  const v = f(Y_CAP), s = (f(Y_CAP) - f(Y_CAP - 1e-5)) / 1e-5;
  const d = Y_TOP - Y_CAP;
  const k = Math.min(0.45, (-s * d) / v);
  const r = (1 - 2 * k) / (1 - k), H = d / r, q = 1 - r, A = v / Math.sqrt(1 - q * q), ye = Y_TOP - H;
  return (y) => (y <= Y_CAP ? f(y) : A * Math.sqrt(Math.max(0, 1 - ((y - ye) / H) ** 2)));
}

const P = {
  // Front view: the half-width (V3, over the ears).
  W: capped([[Y_BOT, 0.0405], [Y_CHIN_CORNER, 0.0435], [-0.08, 0.051], [-0.05, 0.067], [-0.02, 0.0825], [0.01, 0.0885], [0.04, 0.089], [0.07, 0.0862], [Y_CAP, 0.0785]]),
  // Side view: the face forward of z0 (V0) and the back behind it (V5).
  Zf: capped([[Y_BOT, 0.0765], [Y_CHIN_CORNER, 0.081, true], [-0.08, 0.089], [-0.05, 0.1], [Y_RIDGE, 0.112, true], [0.012, 0.106], [0.04, 0.104], [0.065, 0.098], [0.085, 0.088], [Y_CAP, 0.078]]),
  // The same with no ridge: the face's corners and the sides follow it.
  Zs: capped([[Y_BOT, 0.0765], [Y_CHIN_CORNER, 0.081], [-0.07, 0.093], [-0.03, 0.104], [0.01, 0.106], [0.04, 0.104], [0.065, 0.098], [0.085, 0.088], [Y_CAP, 0.078]]),
  Zb: capped([[Y_BOT, 0.072], [-0.08, 0.087], [-0.04, 0.099], [0.01, 0.105], [0.05, 0.103], [0.08, 0.093], [Y_CAP, 0.084]]),
  z0: spline([[Y_BOT, 0.008], [0, 0.004], [Y_TOP, -0.015]]),
  // Top plan: each crease vertex as a fraction of the half-width (a) and of
  // the face's or the back's depth (b).
  a1: spline([[Y_BOT, 0.24], [-0.07, 0.25], [-0.02, 0.29], [0.03, 0.31], [Y_TOP, 0.32]]),
  b1: spline([[Y_BOT, 0.9], [-0.02, 0.925], [0.06, 0.93], [Y_TOP, 0.9]]),
  a2: spline([[Y_BOT, 0.64], [-0.07, 0.68], [-0.02, 0.78], [0.03, 0.82], [Y_TOP, 0.84]]),
  b2: spline([[Y_BOT, 0.6], [-0.07, 0.5], [-0.02, 0.44], [0.03, 0.48], [Y_TOP, 0.6]]),
  b3: spline([[Y_BOT, 0.2], [-0.07, 0.14], [0, 0.08], [Y_TOP, 0.06]]),
  a4: spline([[Y_BOT, 0.82], [Y_TOP, 0.82]]),
  b4: spline([[Y_BOT, 0.64], [Y_TOP, 0.64]]),
  // How sharp each crease is: the centre line, the cheeks, the face's
  // corners. Hard down the face, gone over the crown.
  s0: spline([[Y_BOT, 1], [0.03, 1], [0.075, 0]]),
  s1: spline([[Y_BOT, 1], [0.035, 1], [0.09, 0.6], [Y_TOP, 0.6]]),
  s2: spline([[Y_BOT, 1], [0.03, 1], [0.09, 0.3], [Y_TOP, 0.3]]),
};

// ---- The section and the surface -------------------------------------------------

// The section at y: its six vertices (V0..V5, [x, z]) and their in and out
// tangents.
function section(y) {
  y = Math.min(y, Y_TOP);
  const W = P.W(y), F = P.Zf(y), Fs = P.Zs(y), B = P.Zb(y), z0 = P.z0(y);
  const V = [
    [0, z0 + F],
    [P.a1(y) * W, z0 + P.b1(y) * F],
    [P.a2(y) * W, z0 + P.b2(y) * Fs],
    [W, z0 + P.b3(y) * Fs],
    [P.a4(y) * W, z0 - P.b4(y) * B],
    [0, z0 - B],
  ];
  const sharp = [clamp01(P.s0(y)), clamp01(P.s1(y)), clamp01(P.s2(y)), 0, 0, 0];
  const at = (k) => (k < 0 ? [-V[-k][0], V[-k][1]] : k > 5 ? [-V[10 - k][0], V[10 - k][1]] : V[k]);
  const cz = z0 + (F - B) / 2;
  // A chord's outward normal (away from the section's middle).
  const outward = (a, b) => {
    const cx = b[0] - a[0], czd = b[1] - a[1];
    let nx = czd, nz = -cx;
    const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2 - cz;
    if (nx * mx + nz * mz < 0) [nx, nz] = [-nx, -nz];
    return [nx, nz];
  };
  const cb = Math.cos(BOW), sb = Math.sin(BOW);
  const Tin = [], Tout = [];
  for (let k = 0; k <= 5; k++) {
    const p = at(k - 1), c = V[k], n = at(k + 1);
    const tc = [(n[0] - p[0]) / 2, (n[1] - p[1]) / 2];
    const co = [n[0] - c[0], n[1] - c[1]], no = outward(c, n);
    const ci = [c[0] - p[0], c[1] - p[1]], ni = outward(p, c);
    const to = [co[0] * cb + no[0] * sb, co[1] * cb + no[1] * sb];
    const ti = [ci[0] * cb - ni[0] * sb, ci[1] * cb - ni[1] * sb];
    const s = sharp[k];
    Tout[k] = [lerp(tc[0], to[0], s), lerp(tc[1], to[1], s)];
    Tin[k] = [lerp(tc[0], ti[0], s), lerp(tc[1], ti[1], s)];
  }
  return { V, Tin, Tout, sharp };
}

// The section's last one, kept: grids walk along rows of the same y.
let memo = { y: NaN, s: null };
const sectionAt = (y) => (y === memo.y ? memo.s : (memo = { y, s: section(y) }).s);

// The shell's point at (w, y).
export function S(w, y, v = new Vector3()) {
  const { V, Tin, Tout } = sectionAt(y);
  const a = Math.min(5, Math.abs(w));
  const k = Math.min(4, Math.floor(a)), t = a - k;
  const t2 = t * t, t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
  const x = h00 * V[k][0] + h10 * Tout[k][0] + h01 * V[k + 1][0] + h11 * Tin[k + 1][0];
  const z = h00 * V[k][1] + h10 * Tout[k][1] + h01 * V[k + 1][1] + h11 * Tin[k + 1][1];
  return v.set(w < 0 ? -x : x, Math.min(y, Y_TOP), z);
}

const _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), _d = new Vector3();
const centre = (y) => new Vector3(0, Math.min(y, 0.02), P.z0(y));

// The shell's normal at (w, y), its differences kept inside [wlo, whi] ×
// [ylo, yhi], so on a crease each side gets its own (split normals). With
// no bounds it straddles: the mean of both sides (for offsets).
function normalAt(w, y, b = null, out = new Vector3()) {
  const ew = b ? 1e-3 : 4e-3, ey = b ? 1e-4 : 4e-4;
  y = Math.min(y, Y_TOP - 2e-4);
  let w0 = w - ew, w1 = w + ew, y0 = y - ey, y1 = y + ey;
  if (b) {
    w0 = Math.max(b[0], w0); w1 = Math.min(b[1], w1);
    y0 = Math.max(b[2], y0); y1 = Math.min(b[3], y1);
    if (w1 - w0 < 1e-6) [w0, w1] = [w - ew, w + ew];
    if (y1 - y0 < 1e-7) [y0, y1] = [y - ey, y + ey];
  }
  S(w1, y, _a).sub(S(w0, y, _b));
  S(w, y1, _c).sub(S(w, y0, _d));
  out.crossVectors(_a, _c);
  if (out.lengthSq() < 1e-18) out.set(0, 1, 0);
  out.normalize();
  if (out.dot(S(w, y, _b).sub(centre(y))) < 0) out.negate();
  return out;
}

const speedW = (w, y) => S(w + 1e-4, y, _a).distanceTo(S(w - 1e-4, y, _b)) / 2e-4;
const speedY = (w, y) => S(w, y + 1e-5, _a).distanceTo(S(w, y - 1e-5, _b)) / 2e-5;

// A function tabulated on [lo, hi] (n steps) and read back linearly: the
// plates' edges are asked for thousands of times while their grids solve.
function table(fn, lo, hi, n = 400) {
  const v = Array.from({ length: n + 1 }, (_, i) => fn(lerp(lo, hi, i / n)));
  return (x) => {
    const f = clamp01((x - lo) / (hi - lo)) * n, i = Math.min(n - 1, Math.floor(f));
    return lerp(v[i], v[i + 1], f - i);
  };
}

// ---- The seams -------------------------------------------------------------------

// The face's side seams: w = ±WF, just past the corner creases.
const WF = 2.3;
// The brow (crown over faceplate): a shallow chevron, lowest in the middle,
// sweeping up and back towards the temples.
const yBrow = (w) => 0.06 + 0.024 * (Math.abs(w) / WF) ** 1.4;
// The chin band's top: across under the vents, rising towards the jaw.
const yChin = (w) => -0.075 + 0.014 * (Math.abs(w) / WF) ** 2;
// The crown's edge behind the faceplate: the side panel's top, from the
// brow's end up over the ear disc, then down behind the ear to the rim.
const sideTop = spline([[WF, yBrow(WF)], [2.8, 0.064], [3.3, 0.057], [3.75, 0.033], [4.05, -0.02], [4.25, -0.085], [4.4, -0.15]]);
// The rim: low under the chin, rising along the jaw, level round the back.
const rim = spline([[0, Y_BOT], [2.35, Y_BOT], [2.75, -0.104], [3.2, -0.099], [3.7, -0.094], [4.3, -0.096], [5, -0.099]]);
const sideRim = (w) => rim(Math.abs(w));

// The line HALF_GAP to one side of a seam. A seam y = g(w): the y of the
// line `sign` (+1 above) of it, measured square to the seam on the shell.
function offY(g, w, sign) {
  const y = g(w), sw = speedW(w, y), sy = speedY(w, y);
  const m = ((g(w + 1e-4) - g(w - 1e-4)) / 2e-4) * (sy / sw);
  return y + (sign * HALF_GAP * Math.sqrt(1 + m * m)) / sy;
}
// A seam w = c (a column): the w `sign` of it at height y.
const offW = (c, y, sign) => c + (sign * HALF_GAP) / speedW(c, y);

// ---- Grids -----------------------------------------------------------------------

const geom = (positions, index, normals, uvs) => {
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(positions, 3));
  if (normals) g.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  if (uvs) g.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  if (index) g.setIndex(index);
  return g;
};
const lines = (segs) => geom(segs, null);
const degenerate = (A, B, C) => _a.subVectors(B, A).cross(_b.subVectors(C, A)).lengthSq() < 1e-16;

// Splits [lo, hi] at the crease values strictly inside it, into runs of
// cells about `cell` metres long (`len(a, b)` measures one), at least `min`.
function runs(edges, len, cell, min) {
  const out = [];
  for (let s = 0; s < edges.length - 1; s++) out.push(Math.max(min, Math.ceil(len(edges[s], edges[s + 1]) / cell)));
  return out;
}

// A grid over a region of the shell. `wl(y)`/`wr(y)` its sides, `yb(w)`/
// `yt(w)` its bottom and top; columns land on every integer w inside it and
// rows on every `yCreases` value. Returns its vertices' (w, y), the column
// and row breaks (crease lines), and each cell's bounds.
function region({ wl, wr, yb, yt, yCreases = [], cell = 0.006, cellY = cell, minC = 2, wrap = false }) {
  // The crease columns, found at the region's middle row.
  const ym = (yb(0) + yt(0)) / 2;
  const w0 = wl(ym), w1 = wr(ym);
  const ints = [];
  for (let k = Math.floor(w0) + 1; k < w1; k++) if (k > w0 + 1e-6 && k < w1 - 1e-6) ints.push(k);
  const wEdges = (y) => [wl(y), ...ints, wr(y)];
  const yEdges = (w) => {
    const lo = yb(w), hi = yt(w);
    return [lo, ...yCreases.filter((c) => c > lo + 1e-5 && c < hi - 1e-5), hi];
  };
  const lenW = (a, b) => {
    let L = 0;
    for (let i = 0; i < 8; i++) L += S(lerp(a, b, i / 8), ym, _c).distanceTo(S(lerp(a, b, (i + 1) / 8), ym, _d));
    return L;
  };
  const cols = runs(wEdges(ym), lenW, cell, minC);
  const wm = (w0 + w1) / 2;
  const ye = yEdges(wm);
  // Rows: as many as the region's tallest column needs.
  const lenY = (w, a, b) => {
    let L = 0;
    for (let i = 0; i < 8; i++) L += S(w, lerp(a, b, i / 8), _c).distanceTo(S(w, lerp(a, b, (i + 1) / 8), _d));
    return L;
  };
  const rows = ye.slice(0, -1).map((_, s) => {
    let n = 2;
    for (let k = 0; k <= 8; k++) {
      const w = lerp(w0, w1, 0.04 + 0.92 * (k / 8)), yy = yEdges(w);
      if (yy.length !== ye.length) continue;
      n = Math.max(n, Math.ceil(lenY(w, yy[s], yy[s + 1]) / cellY));
    }
    return n;
  });
  const cIdx = [], rIdx = [];
  cols.forEach((n, s) => { for (let f = s === 0 ? 0 : 1; f <= n; f++) cIdx.push([s, f / n]); });
  rows.forEach((n, s) => { for (let f = s === 0 ? 0 : 1; f <= n; f++) rIdx.push([s, f / n]); });
  const colBreaks = [0], rowBreaks = [0];
  cols.reduce((a, n) => (colBreaks.push(a + n), a + n), 0);
  rows.reduce((a, n) => (rowBreaks.push(a + n), a + n), 0);
  const nc = cIdx.length - 1, nr = rIdx.length - 1;
  const G = [];
  for (let i = 0; i <= nr; i++) {
    const row = [];
    for (let j = 0; j <= nc; j++) {
      const [cs, cf] = cIdx[j], [rs, rf] = rIdx[i];
      let y = ym, w = 0;
      for (let it = 0; it < 6; it++) {
        const we = wEdges(y);
        w = lerp(we[cs], we[cs + 1], cf);
        const yy = yEdges(w);
        y = lerp(yy[Math.min(rs, yy.length - 2)], yy[Math.min(rs + 1, yy.length - 1)], rf);
      }
      const we = wEdges(y), yy = yEdges(w);
      row.push({ w, y, cs, rs, bounds: [we[cs], we[cs + 1], yy[Math.min(rs, yy.length - 2)], yy[Math.min(rs + 1, yy.length - 1)]] });
    }
    G.push(row);
  }
  return { G, nc, nr, colBreaks, rowBreaks, wrap };
}

// The grid's vertex (i, j), `out` metres proud: its place and the offset
// direction (the smooth normal).
function lift(v, out) {
  if (!v.p) {
    v.p = S(v.w, v.y);
    v.d = normalAt(v.w, v.y);
  }
  return v.p.clone().addScaledVector(v.d, out);
}

// The outer surface: one block per crease-bounded run of cells, each with
// its own normals (so they split on the creases). Also its triangles with
// the smooth normals, for the silhouette (unbroken across the creases).
function outerSurface(R, out) {
  const { G, colBreaks, rowBreaks } = R;
  const parts = [];
  const tris = [];
  for (let a = 0; a < colBreaks.length - 1; a++) {
    for (let b = 0; b < rowBreaks.length - 1; b++) {
      const j0 = colBreaks[a], j1 = colBreaks[a + 1], i0 = rowBreaks[b], i1 = rowBreaks[b + 1];
      const pos = [], nor = [], idx = [], P3 = [], D3 = [];
      const nj = j1 - j0 + 1;
      for (let i = i0; i <= i1; i++) {
        for (let j = j0; j <= j1; j++) {
          const v = G[i][j];
          const bd = [G[i][j0].w, G[i][j1].w, G[i0][j].y, G[i1][j].y];
          const p = lift(v, out), n = normalAt(v.w, v.y, [Math.min(bd[0], bd[1]), Math.max(bd[0], bd[1]), Math.min(bd[2], bd[3]), Math.max(bd[2], bd[3])]);
          pos.push(p.x, p.y, p.z);
          nor.push(n.x, n.y, n.z);
          P3.push(p);
          D3.push(v.d);
        }
      }
      const id = (i, j) => (i - i0) * nj + (j - j0);
      for (let i = i0; i < i1; i++) {
        for (let j = j0; j < j1; j++) {
          const q = [id(i, j), id(i, j + 1), id(i + 1, j + 1), id(i + 1, j)];
          for (const [x, y, z] of [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]) {
            if (degenerate(P3[x], P3[y], P3[z])) continue;
            idx.push(x, y, z);
            tris.push([P3[x], P3[y], P3[z], D3[x], D3[y], D3[z]]);
          }
        }
      }
      parts.push(geom(pos, idx, nor));
    }
  }
  return { geo: mergeGeometries(parts), tris };
}

// The inner surface, THICK under the outer, at half the resolution (it only
// shows inside a plate in flight), facing in.
function innerSurface(R, out) {
  const { G, nc, nr } = R;
  const pick = (n) => {
    const s = [];
    for (let k = 0; k < n; k += 2) s.push(k);
    s.push(n);
    return s;
  };
  const I = pick(nr), J = pick(nc);
  const pos = [], idx = [];
  for (const i of I) for (const j of J) pos.push(...lift(G[i][j], out - THICK).toArray());
  const nj = J.length;
  for (let a = 0; a < I.length - 1; a++) {
    for (let b = 0; b < nj - 1; b++) {
      const q = [a * nj + b, a * nj + b + 1, (a + 1) * nj + b + 1, (a + 1) * nj + b];
      idx.push(q[0], q[2], q[1], q[0], q[3], q[2]);
    }
  }
  const g = geom(pos, idx);
  g.computeVertexNormals();
  return g;
}

// The region's edge as one loop of grid vertices (or, wrapped round with a
// pole at the top, its bottom row alone), each with the grid neighbour
// towards the inside.
function edgeLoop(R) {
  const { G, nc, nr, wrap } = R;
  const L = [];
  if (wrap) {
    for (let j = 0; j < nc; j++) L.push([G[0][j], G[1][j]]);
    return L;
  }
  for (let j = 0; j < nc; j++) L.push([G[0][j], G[1][j]]);
  for (let i = 0; i < nr; i++) L.push([G[i][nc], G[i][nc - 1]]);
  for (let j = nc; j > 0; j--) L.push([G[nr][j], G[nr - 1][j]]);
  for (let i = nr; i > 0; i--) L.push([G[i][0], G[i][1]]);
  // Drop repeats (a side that has closed to a point).
  return L.filter((e, k) => {
    const n = L[(k + 1) % L.length][0];
    return Math.hypot(e[0].w - n.w, e[0].y - n.y) > 1e-7;
  });
}

// The bevel and the wall round a plate's edge, and its outline (the line
// along the top of the bevel).
function edgeBand(R, out) {
  const L = edgeLoop(R);
  const n = L.length;
  const P3 = L.map(([v]) => lift(v, out));
  const D = L.map(([v]) => v.d.clone());
  const IN = L.map(([v]) => lift(v, out - THICK));
  // Outward along the surface, square to the edge.
  const T = P3.map((p, k) => {
    const t = P3[(k + 1) % n].clone().sub(P3[(k - 1 + n) % n]);
    const o = t.cross(D[k]).normalize();
    const inward = lift(L[k][1], out).sub(p);
    if (o.dot(inward) > 0) o.negate();
    return o;
  });
  const Q = P3.map((p, k) => p.clone().addScaledVector(T[k], BEVEL.w).addScaledVector(D[k], -BEVEL.d));
  const strip = (A, B, expect) => {
    const pos = [], idx = [];
    for (let k = 0; k < n; k++) pos.push(...A[k].toArray(), ...B[k].toArray());
    for (let k = 0; k < n; k++) {
      const k1 = (k + 1) % n;
      const a = 2 * k, b = 2 * k + 1, c = 2 * k1 + 1, d = 2 * k1;
      // Wound to face `expect` (outwards).
      const nrm = _a.subVectors(B[k], A[k]).cross(_b.subVectors(A[k1], A[k]));
      if (nrm.dot(expect(k)) >= 0) idx.push(a, b, c, a, c, d);
      else idx.push(a, c, b, a, d, c);
    }
    const g = geom(pos, idx);
    g.computeVertexNormals();
    return g;
  };
  const bevel = strip(P3, Q, (k) => T[k].clone().add(D[k]));
  const wall = strip(Q, IN, (k) => T[k]);
  const seg = [];
  for (let k = 0; k < n; k++) {
    const a = P3[k].clone().addScaledVector(D[k], LIFT), b = P3[(k + 1) % n].clone().addScaledVector(D[(k + 1) % n], LIFT);
    seg.push(...a.toArray(), ...b.toArray());
  }
  return { bevel, wall, outline: seg };
}

// The crease lines inside a region: its break columns and rows, where the
// crease is sharp enough to see.
function creaseLines(R, out) {
  const { G, nr, nc, colBreaks, rowBreaks } = R;
  const seg = [];
  const sharpAt = (w, y) => {
    const k = Math.round(Math.abs(w));
    return k <= 2 ? clamp01(P[`s${k}`](y)) : 0;
  };
  const push = (u, v) => seg.push(...lift(u, out + LIFT).toArray(), ...lift(v, out + LIFT).toArray());
  for (const j of colBreaks.slice(1, -1)) {
    for (let i = 0; i < nr; i++) if (Math.min(sharpAt(G[i][j].w, G[i][j].y), sharpAt(G[i + 1][j].w, G[i + 1][j].y)) > 0.35) push(G[i][j], G[i + 1][j]);
  }
  for (const i of rowBreaks.slice(1, -1)) for (let j = 0; j < nc; j++) push(G[i][j], G[i][j + 1]);
  return seg;
}

// The outline the camera at `view` sees on a surface: where it turns from
// facing the camera to facing away, found on each triangle.
function contour(tris, view, seg = []) {
  const F = (p, n) => n.x * (p.x - view.x) + n.y * (p.y - view.y) + n.z * (p.z - view.z);
  for (const [a, b, c, na, nb, nc] of tris) {
    const P3 = [a, b, c], f = [F(a, na), F(b, nb), F(c, nc)], N3 = [na, nb, nc];
    const pts = [];
    for (let k = 0; k < 3; k++) {
      const k1 = (k + 1) % 3;
      if (f[k] < 0 !== f[k1] < 0) {
        const t = f[k] / (f[k] - f[k1]);
        const n = N3[k].clone().lerp(N3[k1], t).normalize();
        pts.push(P3[k].clone().lerp(P3[k1], t).addScaledVector(n, LIFT));
      }
    }
    if (pts.length === 2) seg.push(...pts[0].toArray(), ...pts[1].toArray());
  }
  return seg;
}

// A plate: its shell (groups: 0 the outer surface and the bevel, 1 the inner
// surface, 2 the wall) and its lines.
function plate(spec, out, view) {
  const R = region(spec);
  const outer = outerSurface(R, out);
  const inner = innerSurface(R, out);
  const band = edgeBand(R, out);
  const face = mergeGeometries([outer.geo, band.bevel]);
  const shell = mergeGeometries([face, inner, band.wall], true);
  const seg = [...band.outline, ...creaseLines(R, out)];
  contour(outer.tris, view, seg);
  return { shell, lines: lines(seg) };
}

// A thin sheet on the shell over a region (an inlay: an eye slit, a vent),
// `out` metres proud, with uv (u along w, v up), and its outline.
function sheet(spec, out) {
  const R = region({ cell: 0.003, minC: 3, ...spec });
  const { G, nc, nr } = R;
  const pos = [], uvs = [], idx = [], nor = [];
  for (let i = 0; i <= nr; i++) {
    for (let j = 0; j <= nc; j++) {
      const v = G[i][j];
      pos.push(...lift(v, out).toArray());
      nor.push(...v.d.toArray());
      uvs.push(j / nc, i / nr);
    }
  }
  const id = (i, j) => i * (nc + 1) + j;
  for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) idx.push(id(i, j), id(i, j + 1), id(i + 1, j + 1), id(i, j), id(i + 1, j + 1), id(i + 1, j));
  const seg = [];
  const L = edgeLoop(R);
  for (let k = 0; k < L.length; k++) seg.push(...lift(L[k][0], out + LIFT).toArray(), ...lift(L[(k + 1) % L.length][0], out + LIFT).toArray());
  return { geo: geom(pos, idx, nor, uvs), lines: lines(seg) };
}

// ---- Details --------------------------------------------------------------------------

// The crown's spine: a flat-topped ridge with chamfered sides along the
// centre line, from just behind the brow over the top and down the back,
// rising out of the crown at both ends.
function spine() {
  const path = [];
  for (let i = 0; i <= 40; i++) {
    const y = lerp(0.088, Y_TOP, i / 40);
    path.push(lift({ w: 0, y }, OUT.crown));
  }
  for (let i = 1; i <= 40; i++) {
    const y = lerp(Y_TOP, -0.03, i / 40);
    path.push(lift({ w: 5, y }, OUT.crown));
  }
  // Even steps along it.
  const len = [0];
  for (let i = 1; i < path.length; i++) len.push(len[i - 1] + path[i].distanceTo(path[i - 1]));
  const n = 72, total = len.at(-1);
  const at = (s) => {
    let i = 1;
    while (i < len.length - 1 && len[i] < s) i++;
    return path[i - 1].clone().lerp(path[i], (s - len[i - 1]) / (len[i] - len[i - 1]));
  };
  const side = new Vector3(1, 0, 0);
  const rings = [];
  for (let i = 0; i <= n; i++) {
    const s = (i / n) * total;
    const p = at(s);
    const t = at(Math.min(total, s + 1e-3)).sub(at(Math.max(0, s - 1e-3))).normalize();
    const up = new Vector3().crossVectors(t, side).normalize();
    if (up.dot(p.clone().sub(centre(p.y))) < 0) up.negate();
    const k = i / n;
    // Rises over its first and last 8 %, a touch narrower at the front.
    const rise = smooth01(k / 0.08) * smooth01((1 - k) / 0.08);
    const h = -0.0016 + 0.0038 * rise, hw = lerp(0.004, 0.011, smooth01(k / 0.22)), base = hw + 0.0035;
    rings.push([[-base, -0.0016], [-hw, h], [hw, h], [base, -0.0016]].map(([x, u]) => p.clone().addScaledVector(side, x).addScaledVector(up, u)));
  }
  const strips = [];
  for (let f = 0; f < 3; f++) {
    const pos = [], idx = [];
    for (let i = 0; i <= n; i++) pos.push(...rings[i][f].toArray(), ...rings[i][f + 1].toArray());
    for (let i = 0; i < n; i++) idx.push(2 * i, 2 * i + 2, 2 * i + 3, 2 * i, 2 * i + 3, 2 * i + 1);
    const g = geom(pos, idx);
    g.computeVertexNormals();
    strips.push(g);
  }
  const fixOut = (g) => {
    // Face the strips away from the head.
    const p = g.getAttribute("position"), nn = g.getAttribute("normal");
    const v = new Vector3(), m = new Vector3();
    let dot = 0;
    for (let i = 0; i < p.count; i++) dot += m.fromBufferAttribute(nn, i).dot(v.fromBufferAttribute(p, i).sub(centre(v.y)));
    if (dot < 0) {
      const ix = g.getIndex().array;
      for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]];
      g.computeVertexNormals();
    }
    return g;
  };
  return mergeGeometries(strips.map(fixOut));
}

// An ear disc: a stepped lathe standing on the side panel at (w, y): a
// chamfered outer ring, a step down to a flat ring, a raised boss and a
// recessed centre. Groups: 0 the outer ring (silver), 1 the rest (blue).
function earDisc(w, y, out) {
  const v2 = (r, h) => new Vector2(r, h);
  const ring = [
    [v2(0.0262, -0.0018), v2(0.0262, 0.0014)],
    [v2(0.0262, 0.0014), v2(0.0248, 0.0027)],
    [v2(0.0248, 0.0027), v2(0.0186, 0.0027)],
    [v2(0.0186, 0.0027), v2(0.0176, 0.0017)],
  ];
  const inner = [
    [v2(0.0176, 0.0017), v2(0.0132, 0.0017)],
    [v2(0.0132, 0.0017), v2(0.0124, 0.0034)],
    [v2(0.0124, 0.0034), v2(0.0098, 0.0042)],
    [v2(0.0098, 0.0042), v2(0.0058, 0.0042)],
    [v2(0.0058, 0.0042), v2(0.0052, 0.003)],
    [v2(0.0052, 0.003), v2(0, 0.003)],
  ];
  // Each run its own lathe, so the steps keep crisp edges.
  const lathe = (list) => mergeGeometries(list.map((r) => {
    const l = new LatheGeometry(r, 40);
    l.deleteAttribute("uv");
    return l;
  }));
  const g = mergeGeometries([lathe(ring), lathe(inner)], true);
  const n = normalAt(w, y);
  g.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), n));
  g.translate(...lift({ w, y }, out).toArray());
  return g;
}

// ---- The helmet ----------------------------------------------------------------------

// Every part's geometry. `view` is the hero camera's place in the head's
// frame (for the silhouettes).
export function helmetShapes(view) {
  const fw = (y) => offW(WF, y, -1);
  const tBrow = table((w) => offY(yBrow, w, -1), -WF, WF);
  const tChinUp = table((w) => offY(yChin, w, 1), -WF, WF);
  const tChinDown = table((w) => offY(yChin, w, -1), -WF, WF);
  const face = plate({ wl: (y) => -fw(y), wr: fw, yb: tChinUp, yt: tBrow, yCreases: [Y_RIDGE], cell: 0.005 }, OUT.face, view);
  const chin = plate({ wl: (y) => -fw(y), wr: fw, yb: (w) => rim(Math.abs(w)), yt: tChinDown, yCreases: [Y_CHIN_CORNER], cell: 0.005, cellY: 0.004 }, OUT.chin, view);

  // The crown's edge: the brow across the front, the side panels' tops,
  // then down to the rim behind the ears (a soft max, so it meets the rim
  // smoothly).
  const C = (a) => (a <= WF ? yBrow(a) : sideTop(a));
  const tSideTop = table((a) => offY(C, a, -1), WF, 4.6, 500);
  const crownLow = table((w) => {
    const a = Math.abs(w), r = rim(a), k = 0.004;
    const up = (a <= WF ? offY(yBrow, a, 1) : offY(sideTop, a, 1)) - r;
    return r + k * Math.log1p(Math.exp(up / k));
  }, -5, 5, 1000);
  const crown = plate({ wl: () => -5, wr: () => 5, yb: crownLow, yt: () => Y_TOP, cell: 0.0075, cellY: 0.0068, wrap: true }, OUT.crown, view);

  // A side panel (s = 1: the wearer's left): from the face seam back to
  // where its top meets the rim.
  let wEnd = WF + 0.5;
  while (wEnd < 4.6 && tSideTop(wEnd) > sideRim(wEnd) + 1e-4) wEnd += 0.002;
  const side = (s) => {
    const a0 = (y) => offW(WF, y, 1);
    return plate({
      wl: s > 0 ? a0 : () => -wEnd, wr: s > 0 ? () => wEnd : (y) => -a0(y),
      yb: (w) => sideRim(w), yt: (w) => Math.max(sideRim(w), tSideTop(Math.abs(w))), cell: 0.0055,
    }, OUT.side, view);
  };

  // The eye slits (s = 1: +X): slim, swept up towards the temple, cut
  // square at the nose end and drawn to a point at the outer end.
  const eye = (s, grow = 0) => {
    const u = (w) => clamp01((Math.abs(w) - 0.5) / 1.28);
    const mid = (w) => 0.0115 + 0.0105 * u(w) ** 1.5;
    const half = (w) => 0.0032 * (0.72 + 0.28 * smooth01(u(w) / 0.25)) * (1 - 0.94 * smooth01((u(w) - 0.5) / 0.5)) + grow;
    const lo = (w) => mid(w) - half(w) * 0.85, hi = (w) => mid(w) + half(w) * 1.15;
    const a = 0.5 - grow / 0.026, b = 1.78 + grow / 0.045;
    return sheet({ wl: () => (s > 0 ? a : -b), wr: () => (s > 0 ? b : -a), yb: lo, yt: hi, cellY: 0.002 }, OUT.face + OUT.inlay * (grow ? 1 : 2));
  };

  // One vent cluster, low on the faceplate: three short slots each side of
  // the centre crease, shortening downwards.
  const vents = [];
  for (let i = 0; i < 3; i++) {
    const y0 = -0.045 - 0.0052 * i, wIn = 0.1, wOut = 0.6 - 0.08 * i;
    for (const s of [1, -1]) {
      vents.push(sheet({
        wl: () => (s > 0 ? wIn : -wOut), wr: () => (s > 0 ? wOut : -wIn),
        yb: () => y0 - 0.0009, yt: () => y0 + 0.0009, cellY: 0.002,
      }, OUT.face + OUT.inlay));
    }
  }

  // The undersuit: one dark sheet all round, inside every plate.
  const underR = region({ wl: () => -5, wr: () => 5, yb: (w) => rim(Math.abs(w)) + 0.001, yt: () => Y_TOP, cell: 0.016, cellY: 0.014, wrap: true });
  const under = innerSurface(underR, OUT.under + THICK);
  // innerSurface faces in; flip it to face out.
  const ix = under.getIndex().array;
  for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]];
  under.computeVertexNormals();

  const ear = { w: 3.1, y: -0.01 };
  return {
    crown, spine: spine(), face, chin, sideL: side(1), sideR: side(-1),
    discL: earDisc(ear.w, ear.y, OUT.side), discR: earDisc(-ear.w, ear.y, OUT.side),
    eyeL: eye(1), eyeR: eye(-1), eyeRecessL: eye(1, 0.0011), eyeRecessR: eye(-1, 0.0011),
    vents, under,
  };
}

// The triangles in a set of geometries (for the budget).
export function triangles(list) {
  let n = 0;
  for (const g of list) n += (g.index ? g.index.count : g.getAttribute("position").count) / 3;
  return n;
}
