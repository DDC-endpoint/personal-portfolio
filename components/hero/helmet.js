import {
  Box3, BufferGeometry, CatmullRomCurve3, DoubleSide, EdgesGeometry, Float32BufferAttribute, Group, LatheGeometry, LineSegments, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, Quaternion, ShaderMaterial, SphereGeometry, Vector2, Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { EDGE_ANGLE, LINE_FRAG, LINE_VERT, TRAIL_GLSL, VIEW_VERT, inTrail, lineDefines } from "./headsetMaterials";
import { smoothstep, stepSuit, suitAt } from "@/lib/helmetSuit";

// The hero's helmet easter egg (docs/v5/helmet.md): an armoured helmet that
// suits up over the hoodie photo's head in place of the headset, toggled
// from the hero HUD (components/hero/HelmetToggle.jsx). Our own design, in
// the spirit of the references Damian gave (their palette only: brushed
// silver, royal blue side panels and chin band, cyan eye slits); not any
// film's helmet. Pure three.js, no React, built from procedural geometry
// (no model file).
//
// This module is the helmet's whole cost: components/hero/helmetState.js
// loads it with a dynamic import on the toggle's first press (or its first
// hover or focus, then built on idle), so a visitor who never presses it
// never downloads, builds or draws it.
//
// Frame: the headset's (scripts/build-headset.mjs): head-centred metres, +Y
// up, facing +Z, the wearer's left on +X. HeadsetScene puts the helmet in
// the same fit group as the headset, so it sits on the photo's head the
// same way.
//
// The plates, each its own group so the suit-up can move it:
//   crown  the dome, from the brow over the top to the back of the head,
//          with a raised spine along its centre line;
//   sides  two royal-blue panels over the temples and the jaw, each with a
//          round ear disc (four concentric steps);
//   face   the faceplate, brow to jaw, with two slim upswept eye slits and
//          three mouth vents (inlays on its surface); it swings on a hinge
//          through the head, behind the ears;
//   chin   a royal-blue band under the faceplate, round the jaw;
//   under  a dark under-shell inside them all, seen only in the seams; it
//          comes as the faceplate shuts.
// Every plate has a thickness (an outer and an inner surface and a rim), so
// its seams draw as edge lines and read as separate armour. Its smooth
// shell has no creases to draw, so each plate also carries its outline as
// the camera sees it (contour, below) and engraved panel lines (groove).
//
// The layers are the headset's (headsetMaterials.js), sharing its uniforms
// (uDraw, uScan, uInk, uElectric, uTrail, uStage), so the draw-on, the
// scan, the scroll's exit, the theme and the trail drive both alike:
//   0. the occluder: every plate and a head stand-in, depth only;
//   1. the wireframe: the plates' edge lines and outlines; and the eye
//      slits' glow once they've ignited (uIgnite), so the ignition shows
//      with no trail too;
//   2–3. the in-game helmet, only inside the trail: silver, royal blue,
//      dark seams and grooves, cyan eyes with a white-hot core. It shares
//      the headset's baked studio light (headset.env()).
// Each plate has its own uFade (its lines) and material opacity (its
// in-game surfaces), for the suit-up's fades.
export const HELMET_MARKER = "ddc-helmet-build";

const DEG = Math.PI / 180;
// The seam between plates. A dark under-shell (the "undersuit") lies under
// them all, so a seam reads as a dark gap, never the photo through it.
const GAP = 1.2 * DEG;
const THICK = 0.0035;
// The shell: an ellipsoid, boxier than a head (a superellipse round the
// sides), deeper above the brow than below, with a broad, square jaw.
const SHAPE = { cy: 0.008, rx: 0.1, rz: 0.116, ryTop: 0.14, ryLow: 0.12 };
// Each plate's height over the shell, so the layers stack cleanly.
const OUT = { crown: 0, face: 0.0022, side: 0.0032, chin: 0.004, inlay: 0.0007, under: -0.0045 };
const SILVER = 0x9ea7b4;
const BLUE = 0x2448c8;
const DARK = 0x10141b;
const CYAN = "0.2, 0.86, 1.0";

// A point on the shell at polar angle θ (0: the top, π: below the chin) and
// azimuth φ (0: the front, π/2: the wearer's left, +X), `out` metres proud.
function surf(theta, phi, out = 0, v = new Vector3()) {
  const s = Math.max(0, Math.sin(theta)), c = Math.cos(theta);
  const rh = c >= 0 ? s ** 0.7 : s ** 0.45;
  const sp = Math.sin(phi), cp = Math.cos(phi);
  const hx = Math.sign(sp) * Math.abs(sp) ** 0.8, hz = Math.sign(cp) * Math.abs(cp) ** 0.8;
  const ry = c >= 0 ? SHAPE.ryTop : SHAPE.ryLow;
  // `out` grows each radius (close enough to an offset for a few mm).
  const cy = Math.sign(c) * Math.abs(c) ** 0.9;
  return v.set((SHAPE.rx + out) * rh * hx, SHAPE.cy + (ry + out) * cy, (SHAPE.rz + out) * rh * hz);
}

// The shell's outward normal at (θ, φ), by finite differences.
function surfNormal(theta, phi) {
  const e = 1e-4;
  const a = surf(theta + e, phi).sub(surf(theta - e, phi));
  const b = surf(theta, phi + e).sub(surf(theta, phi - e));
  const n = b.cross(a).normalize();
  const p = surf(theta, phi);
  if (n.dot(p.sub(new Vector3(0, SHAPE.cy, 0))) < 0) n.negate();
  return n;
}

const lerp = (a, b, t) => a + (b - a) * t;
const smooth01 = (x) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

// Where the crown ends: low over the brow (dipping to a shallow point in
// the middle), high over the side panels, low again at the back.
const crownEdge = (phi) => {
  const c = Math.cos(phi);
  const peak = 4 * (1 - smooth01(Math.abs(phi) / (28 * DEG)));
  return (c >= 0 ? 62 + 12 * c * c + peak : 62 + 46 * c * c) * DEG;
};
// The faceplate's side edge (|φ|), swelling a little over the cheeks.
const FACE_BOT = 137 * DEG;
const faceEdge = (theta) => (40 + 6 * Math.sin(Math.PI * smooth01((theta - 76 * DEG) / (FACE_BOT - 76 * DEG)))) * DEG;
// The side panels' back edge and bottom.
const SIDE_BACK = 146 * DEG;
const sideBottom = (phi) => lerp(137, 121, smooth01((Math.abs(phi) / DEG - 85) / 61)) * DEG;
const CHIN = { phi: 96 * DEG, top: FACE_BOT + GAP, bottom: 150 * DEG };

// ---- Geometry ---------------------------------------------------------------

const geom = (positions, index, uvs) => {
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(positions, 3));
  if (uvs) g.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  if (index) g.setIndex(index);
  return g;
};
const tri = new Vector3(), tri2 = new Vector3();
const degenerate = (p, a, b, c) => {
  const A = new Vector3(p[a * 3], p[a * 3 + 1], p[a * 3 + 2]);
  tri.set(p[b * 3], p[b * 3 + 1], p[b * 3 + 2]).sub(A);
  tri2.set(p[c * 3], p[c * 3 + 1], p[c * 3 + 2]).sub(A);
  return tri.cross(tri2).lengthSq() < 1e-16;
};

// A grid over u, v in 0..1, mapped by `at(u, v)` to [θ, φ] on the shell at
// `out`; flip reverses its winding (the inner surface faces the head).
function grid(at, nu, nv, out, flip = false, uv = false) {
  const p = [], uvs = [], idx = [];
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const [t, f] = at(i / nu, j / nv);
      p.push(...surf(t, f, out).toArray());
      uvs.push(i / nu, j / nv);
    }
  }
  const id = (i, j) => j * (nu + 1) + i;
  const push = (a, b, c) => {
    if (degenerate(p, a, b, c)) return;
    if (flip) idx.push(a, c, b);
    else idx.push(a, b, c);
  };
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      push(id(i, j), id(i + 1, j), id(i + 1, j + 1));
      push(id(i, j), id(i + 1, j + 1), id(i, j + 1));
    }
  }
  const g = geom(p, idx, uv ? uvs : null);
  g.computeVertexNormals();
  return g;
}

// A plate: the grid's outer surface, its inner one THICK below, and the rim
// joining them along every edge but `open` ones ("u" for a wrapped seam,
// "v0" for a pole). Wound consistently, so EdgesGeometry draws exactly the
// rims' creases and nothing on the smooth surfaces.
function plate(at, nu, nv, out, { open = [] } = {}) {
  const outer = grid(at, nu, nv, out).toNonIndexed();
  const inner = grid(at, nu, nv, out - THICK, true).toNonIndexed();
  const rim = [];
  const O = (u, v) => surf(...at(u, v), out).toArray();
  const I = (u, v) => surf(...at(u, v), out - THICK).toArray();
  const quad = (a, b, c, d) => rim.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i < nu; i++) {
    const u0 = i / nu, u1 = (i + 1) / nu;
    if (!open.includes("v0")) quad(O(u1, 0), O(u0, 0), I(u0, 0), I(u1, 0));
    quad(O(u0, 1), O(u1, 1), I(u1, 1), I(u0, 1));
  }
  if (!open.includes("u")) {
    for (let j = 0; j < nv; j++) {
      const v0 = j / nv, v1 = (j + 1) / nv;
      quad(O(0, v0), O(0, v1), I(0, v1), I(0, v0));
      quad(O(1, v1), O(1, v0), I(1, v0), I(1, v1));
    }
  }
  const r = geom(rim);
  r.computeVertexNormals();
  // Groups: the outer surface, the inner one, the rim (the in-game layer
  // draws the rim dark, so the seams read as gaps).
  return mergeGeometries([outer, inner, r], true);
}

// An inlay: one thin sheet on the shell (its outline is its edge lines),
// with uvs (u along it, v across).
const sheet = (at, nu, nv, out) => grid(at, nu, nv, out, false, true);

// The crown's spine: a trapezoid swept along the shell's centre line, from
// just over the brow, over the top, to the back; its foot sunk in the crown.
function spine() {
  const from = -100 * DEG, to = 67 * DEG, n = 64;
  const at = (s) => surf(Math.abs(s), s >= 0 ? 0 : Math.PI, 0);
  const prof = [[-0.0012, -0.0055], [0.0026, -0.0034], [0.0026, 0.0034], [-0.0012, 0.0055]];
  const rings = [];
  const side = new Vector3(1, 0, 0), centre = new Vector3(0, SHAPE.cy, 0);
  for (let i = 0; i <= n; i++) {
    const s = lerp(from, to, i / n);
    const p = at(s);
    const t = at(s + 1e-3).sub(at(s - 1e-3)).normalize();
    const nn = new Vector3().crossVectors(t, side).normalize();
    if (nn.dot(p.clone().sub(centre)) < 0) nn.negate();
    // Tapered at both ends, so it rises out of the crown.
    const taper = smooth01(i / 6) * smooth01((n - i) / 6);
    rings.push(prof.map(([u, v]) => p.clone().addScaledVector(nn, u * (0.35 + 0.65 * taper) - 0.0012 * (1 - taper)).addScaledVector(side, v).toArray()));
  }
  // Each side of the profile is its own strip, smooth along the path (so
  // its shading doesn't band) and creased against the next.
  const m = prof.length;
  const strips = [];
  for (let k = 0; k < m; k++) {
    const k1 = (k + 1) % m;
    const pos = [], idx = [];
    for (let i = 0; i <= n; i++) pos.push(...rings[i][k], ...rings[i][k1]);
    for (let i = 0; i < n; i++) idx.push(2 * i, 2 * i + 1, 2 * i + 3, 2 * i, 2 * i + 3, 2 * i + 2);
    const strip = geom(pos, idx);
    strip.computeVertexNormals();
    strips.push(strip.toNonIndexed());
  }
  // End caps (as two triangles each).
  const caps = [];
  const quad = (a, b, c, d) => caps.push(...a, ...b, ...c, ...a, ...c, ...d);
  const [a, b, c, d] = rings[0];
  quad(d, c, b, a);
  const [e, f, g, h] = rings[n];
  quad(e, f, g, h);
  const cap = geom(caps);
  cap.computeVertexNormals();
  return mergeGeometries([...strips, cap]);
}

// An ear disc: a stepped lathe (a chamfered rim, a flat ring, a bevel and a
// recessed centre), standing on the side panel at (θ, φ).
function earDisc(theta, phi, out) {
  const v2 = (r, y) => new Vector2(r, y);
  const runs = [
    [v2(0.025, -0.002), v2(0.025, 0.0015)],
    [v2(0.025, 0.0015), v2(0.021, 0.0036)],
    [v2(0.021, 0.0036), v2(0.0125, 0.0036)],
    [v2(0.0125, 0.0036), v2(0.0105, 0.0018)],
    [v2(0.0105, 0.0018), v2(0, 0.0018)],
  ];
  const g = mergeGeometries(runs.map((run) => {
    const l = new LatheGeometry(run, 48);
    l.deleteAttribute("uv");
    return l.toNonIndexed();
  }));
  g.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), surfNormal(theta, phi)));
  g.translate(...surf(theta, phi, out).toArray());
  g.computeVertexNormals();
  return g;
}

// The outline the camera sees on a plate's outer surface: where it turns
// from facing the camera to facing away (n · (p - view) = 0, `view` the
// camera's place in the head's frame), found on each grid triangle and set
// a hair proud. The camera never moves against the head, so it's worked
// out once; a plate in flight carries it along.
function contour(at, nu, nv, out, view) {
  const P = [], F = [];
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const [t, f] = at(i / nu, j / nv);
      const p = surf(t, f, out + 0.0005);
      P.push(p);
      F.push(surfNormal(t, f).dot(p.clone().sub(view)));
    }
  }
  const id = (i, j) => j * (nu + 1) + i;
  const seg = [];
  const triangle = (...v) => {
    const pts = [];
    for (let k = 0; k < 3; k++) {
      const a = v[k], b = v[(k + 1) % 3];
      if (F[a] < 0 !== F[b] < 0) pts.push(P[a].clone().lerp(P[b], F[a] / (F[a] - F[b])));
    }
    if (pts.length === 2) seg.push(...pts[0].toArray(), ...pts[1].toArray());
  };
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      triangle(id(i, j), id(i + 1, j), id(i + 1, j + 1));
      triangle(id(i, j), id(i + 1, j + 1), id(i, j + 1));
    }
  }
  return geom(seg);
}

// A panel line: a narrow strip on the shell along a smooth curve through
// `points` ([θ°, φ°] each), `out` metres proud. Its two long edges draw as
// lines; in the in-game layer it's a dark groove.
function groove(points, out, { width = 0.0016, n = 48, closed = false } = {}) {
  const curve = new CatmullRomCurve3(points.map(([t, f]) => new Vector3(t * DEG, f * DEG, 0)), closed, "centripetal");
  const at = (k) => {
    const c = curve.getPoint(closed ? k % 1 : Math.min(1, Math.max(0, k)));
    return [c.x, c.y];
  };
  const pos = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    const [t, f] = at(k);
    const p = surf(t, f, out);
    const tan = surf(...at(k + 1e-3), out).sub(surf(...at(k - 1e-3), out));
    const side = tan.cross(surfNormal(t, f)).normalize().multiplyScalar(width / 2);
    pos.push(...p.clone().sub(side).toArray(), ...p.clone().add(side).toArray());
    if (i < n) idx.push(2 * i, 2 * i + 1, 2 * i + 3, 2 * i, 2 * i + 3, 2 * i + 2);
  }
  const g = geom(pos, idx);
  g.computeVertexNormals();
  return g;
}

// Solves the two edges that depend on each other (a plate's top follows the
// crown's edge, its side follows the faceplate's): a few fixed-point steps.
function solve(fn) {
  let theta = 100 * DEG, phi = 0;
  for (let i = 0; i < 4; i++) [theta, phi] = fn(theta, phi);
  return [theta, phi];
}

function shapes(view) {
  // The crown: all the way round, from the top (a pole) to its edge.
  const crownAt = (u, v) => {
    const phi = -Math.PI + 2 * Math.PI * u;
    return [v * crownEdge(phi), phi];
  };
  const crown = plate(crownAt, 96, 26, OUT.crown, { open: ["u", "v0"] });

  // The faceplate: between the faceplate's side edges, from the crown's
  // edge to the chin band.
  const faceAt = (u, v) => solve((theta, phi) => {
    const f = faceEdge(theta);
    const p = lerp(-f, f, u);
    return [lerp(crownEdge(p) + GAP, FACE_BOT, v), p];
  });
  const face = plate(faceAt, 40, 32, OUT.face);

  // A side panel (s = 1: the wearer's left, +X): from the faceplate's edge
  // back to SIDE_BACK, from the crown's edge down to its bottom.
  const sideAt = (s) => (u, v) => solve((theta, phi) => {
    const p = lerp(faceEdge(theta) + GAP, SIDE_BACK, u);
    return [lerp(crownEdge(p) + GAP, sideBottom(p), v), s * p];
  });
  const side = (s) => plate(sideAt(s), 30, 30, OUT.side);

  // The chin band.
  const chinAt = (u, v) => [lerp(CHIN.top, CHIN.bottom, v), lerp(-CHIN.phi, CHIN.phi, u)];
  const chin = plate(chinAt, 48, 6, OUT.chin);

  // The eye slits (s = 1: +X): slim, swept up a little towards the temple,
  // pointed at the nose end.
  const eye = (s) => sheet((u, v) => {
    const c = (88.4 - 3.4 * u) * DEG;
    const h = lerp(0.4, 1.15, smooth01(u / 0.4)) * (1 - 0.35 * smooth01((u - 0.75) / 0.25)) * DEG;
    return [c + (v - 0.5) * 2 * h, s * lerp(8, 31, u) * DEG];
  }, 24, 2, OUT.face + OUT.inlay);
  // Three mouth vents, each narrower than the one above.
  const vents = [0, 1, 2].map((i) => sheet((u, v) => {
    const c = (117.5 + 3.4 * i) * DEG, w = (12 - 1.6 * i) * DEG, h = 0.55 * DEG;
    return [c + (v - 0.5) * 2 * h, lerp(-w, w, u)];
  }, 12, 1, OUT.face + OUT.inlay));

  // Panel lines, engraved in the plates: the faceplate's cheek seams and
  // chin line, two ribs on the crown, a ring round each ear disc and the
  // chin band's centre line.
  const inFace = OUT.face + OUT.inlay, inSide = OUT.side + OUT.inlay;
  const faceGrooves = [
    ...[1, -1].map((s) => groove([[93, s * 31], [104, s * 28], [117, s * 23], [129, s * 18], [136.2, s * 15.5]], inFace)),
    groove([[126.4, 0], [131, 0], [136.2, 0]], inFace),
  ];
  const rib = (s) => groove([[16, s * 40], [40, s * 40], [crownEdge(40 * DEG) / DEG - 3, s * 40]], OUT.crown + OUT.inlay);
  const ring = (s) => groove(Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * 2 * Math.PI;
    return [100 + 15 * Math.sin(a), s * (88 + 20 * Math.cos(a))];
  }), inSide, { closed: true });
  const chinLine = groove([[144, -93], [144, 0], [144, 93]], OUT.chin + OUT.inlay);

  // The outlines the camera sees.
  const outline = {
    crown: contour(crownAt, 96, 26, OUT.crown, view),
    face: contour(faceAt, 40, 32, OUT.face, view),
    sideL: contour(sideAt(1), 30, 30, OUT.side, view),
    sideR: contour(sideAt(-1), 30, 30, OUT.side, view),
    chin: contour(chinAt, 48, 6, OUT.chin, view),
  };

  // The undersuit: one sheet all round, inside every plate.
  const under = grid((u, v) => [v * CHIN.bottom, -Math.PI + 2 * Math.PI * u], 72, 40, OUT.under);

  const disc = (s) => earDisc(100 * DEG, s * 88 * DEG, OUT.side);
  return {
    crown, spine: spine(), face, sideL: side(1), sideR: side(-1), discL: disc(1), discR: disc(-1), chin, eyeL: eye(1), eyeR: eye(-1), vents,
    faceGrooves, ribs: [rib(1), rib(-1)], ringL: ring(1), ringR: ring(-1), chinLine, outline, under,
  };
}

// ---- Shaders ----------------------------------------------------------------

// The eye slits' glow in the wireframe layer: cyan, brightest along the
// slit's middle, only once ignited.
const EYE_GLOW_FRAG = /* glsl */ `
uniform float uIgnite;
uniform float uDraw;
uniform float uFade;
varying vec2 vUv;
void main() {
  float core = 1.0 - abs(vUv.y - 0.5) * 2.0;
  float a = clamp(uIgnite, 0.0, 1.5) * uDraw * uFade * (0.35 + 0.4 * core);
  if (a <= 0.002) discard;
  vec3 col = mix(vec3(CYAN), vec3(1.0), 0.55 * core * clamp(uIgnite, 0.0, 1.0));
  gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
}
`;

// The eyes in the in-game layer: dark until ignited, then cyan with a
// white-hot core.
const EYE_GAME_FRAG = /* glsl */ `
uniform float uIgnite;
uniform float uFade;
varying vec2 vUv;
${TRAIL_GLSL}
void main() {
  float m = trailMask();
  if (m <= 0.002) discard;
  float core = pow(1.0 - abs(vUv.y - 0.5) * 2.0, 1.5);
  float k = clamp(uIgnite, 0.0, 1.5);
  vec3 glow = mix(vec3(CYAN), vec3(1.0), 0.75 * core);
  vec3 col = mix(vec3(0.03, 0.05, 0.07), glow * min(k, 1.25), clamp(k, 0.0, 1.0));
  gl_FragColor = vec4(col, m * uFade);
}
`;

// ---- The build ----------------------------------------------------------------

// Builds the helmet for `headset` (headsetMaterials.js → buildHeadset's
// return), sharing its uniforms and its studio light. Call it outside
// render (it allocates GPU resources); HeadsetScene attaches it to the
// headset (headset.attach), so it's kept and freed with it. Returns
// { root, bounds, pose(p), step, showBase(on), showGame(on),
// prewarm(camera, scene), dispose() }: pose(p) returns which of the two
// draws ({ headset, helmet }); step is lib/helmetSuit.js → stepSuit, the
// timeline's clock, which the scene runs.
export function buildHelmet(headset, gl, { view }) {
  const hu = headset.uniforms;
  const g = shapes(view);
  const disposables = [];
  const keep = (x) => (disposables.push(x), x);
  for (const x of Object.values(g).flatMap((v) => (v.isBufferGeometry ? v : Array.isArray(v) ? v : Object.values(v)))) keep(x);

  const box = new Box3();
  for (const x of [g.crown, g.face, g.sideL, g.sideR, g.chin]) {
    x.computeBoundingBox();
    box.union(x.boundingBox);
  }
  const uBounds = { value: new Vector2(box.max.y, box.min.y) };
  const uIgnite = { value: 0 };

  const root = new Group();
  root.name = HELMET_MARKER;
  root.visible = false;

  const occluder = keep(new MeshBasicMaterial({ colorWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
  // The head inside it (the headset's stand-in, scripts/build-headset.mjs →
  // HEAD), depth only: it hides the helmet's far side and its inside, which
  // would otherwise show through the open front while the faceplate is up.
  const head = new Mesh(keep(new SphereGeometry(1, 24, 16).scale(0.074, 0.112, 0.096)), occluder);
  head.renderOrder = 0;
  root.add(head);
  const standard = (color, extra) =>
    keep(inTrail(new MeshStandardMaterial({ color, transparent: true, depthWrite: false, side: DoubleSide, ...extra }), hu));
  const inlayOffset = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 };

  const bases = [], games = [];
  // A plate: its group, its fade, its parts (geometries and in-game look).
  const makePlate = (name, parts) => {
    const group = new Group();
    group.name = name;
    const base = new Group(), game = new Group();
    game.visible = false;
    group.add(base, game);
    bases.push(base);
    games.push(game);
    const uFade = { value: 0 };
    const lines = keep(new ShaderMaterial({
      uniforms: { uDraw: hu.uDraw, uScan: hu.uScan, uInk: hu.uInk, uElectric: hu.uElectric, uBounds, uFade },
      vertexShader: LINE_VERT,
      fragmentShader: LINE_FRAG,
      defines: lineDefines(),
      transparent: true,
      depthWrite: false,
    }));
    const faded = [];
    for (const { geo, look, occlude = true, edges = true, outline = false } of parts) {
      if (outline) {
        const l = new LineSegments(geo, lines);
        l.renderOrder = 1;
        base.add(l);
        continue;
      }
      if (occlude) {
        const o = new Mesh(geo, occluder);
        o.renderOrder = 0;
        base.add(o);
      }
      if (edges) {
        const l = new LineSegments(keep(new EdgesGeometry(geo, EDGE_ANGLE)), lines);
        l.renderOrder = 1;
        base.add(l);
      }
      if (look) {
        const mesh = new Mesh(geo, look.material);
        mesh.renderOrder = look.order;
        game.add(mesh);
        for (const m of [look.material].flat()) if (m.isMeshStandardMaterial) faded.push(m);
      }
    }
    group.userData.fade = (k) => {
      uFade.value = k;
      for (const m of faded) m.opacity = k;
      group.visible = k > 0;
    };
    root.add(group);
    return { group, base, game, lines, uFade };
  };

  const silver = () => standard(SILVER, { metalness: 1, roughness: 0.32, envMapIntensity: 1 });
  const blue = () => standard(BLUE, { metalness: 0.55, roughness: 0.34, envMapIntensity: 1 });
  const envd = [];
  // A plate's look: its surfaces in `m`, its rim dark.
  const lit = (m) => {
    const rim = standard(DARK, { metalness: 0.4, roughness: 0.55 });
    envd.push(m, rim);
    return { material: [m, m, rim], order: 2 };
  };
  const plain = (m) => (envd.push(m), { material: m, order: 2 });
  const inlay = (m) => (envd.push(m), { material: m, order: 3 });

  const line = (geo) => ({ geo, outline: true });
  const groove = (geo, m) => ({ geo, look: inlay(m), occlude: false });
  const sideParts = (geo, disc, ring, outline) => {
    const m = standard(DARK, { metalness: 0.3, roughness: 0.6, ...inlayOffset });
    return [
      { geo, look: lit(blue()) },
      { geo: disc, look: inlay(standard(SILVER, { metalness: 1, roughness: 0.3, ...inlayOffset })) },
      groove(ring, m),
      line(outline),
    ];
  };
  const crownDark = standard(DARK, { metalness: 0.3, roughness: 0.6, ...inlayOffset });
  const crown = makePlate("crown", [
    { geo: g.crown, look: lit(silver()) },
    { geo: g.spine, look: plain(silver()) },
    ...g.ribs.map((geo) => groove(geo, crownDark)),
    line(g.outline.crown),
  ]);
  const sideL = makePlate("sideL", sideParts(g.sideL, g.discL, g.ringL, g.outline.sideL));
  const sideR = makePlate("sideR", sideParts(g.sideR, g.discR, g.ringR, g.outline.sideR));
  const chin = makePlate("chin", [
    { geo: g.chin, look: lit(blue()) },
    groove(g.chinLine, standard(DARK, { metalness: 0.3, roughness: 0.6, ...inlayOffset })),
    line(g.outline.chin),
  ]);
  // The undersuit shows only in the seams; it comes as the faceplate shuts.
  const under = makePlate("under", [{ geo: g.under, look: plain(standard(0x07090d, { metalness: 0.2, roughness: 0.7 })), edges: false }]);
  const dark = standard(DARK, { metalness: 0.3, roughness: 0.6, ...inlayOffset });
  const face = makePlate("face", [
    { geo: g.face, look: lit(silver()) },
    ...g.vents.map((geo) => groove(geo, dark)),
    ...g.faceGrooves.map((geo) => groove(geo, dark)),
    line(g.outline.face),
  ]);
  // The eyes: a glow in the wireframe layer and the in-game cyan.
  const eyeUniforms = { uIgnite, uDraw: hu.uDraw, uFade: face.uFade };
  const glow = keep(new ShaderMaterial({
    uniforms: eyeUniforms, vertexShader: VIEW_VERT, fragmentShader: EYE_GLOW_FRAG, defines: { CYAN },
    transparent: true, depthWrite: false, side: DoubleSide, ...inlayOffset,
  }));
  const eyeGame = keep(new ShaderMaterial({
    uniforms: { uIgnite, uFade: face.uFade, uTrail: hu.uTrail, uStage: hu.uStage },
    vertexShader: VIEW_VERT, fragmentShader: EYE_GAME_FRAG, defines: { CYAN },
    transparent: true, depthWrite: false, side: DoubleSide, ...inlayOffset,
  }));
  for (const geo of [g.eyeL, g.eyeR]) {
    const l = new LineSegments(keep(new EdgesGeometry(geo, EDGE_ANGLE)), face.lines);
    l.renderOrder = 1;
    face.base.add(l);
    const gl1 = new Mesh(geo, glow);
    gl1.renderOrder = 1;
    face.base.add(gl1);
    const gm = new Mesh(geo, eyeGame);
    gm.renderOrder = 3;
    face.game.add(gm);
  }

  // The faceplate's hinge: a line through the head, behind the ears, about
  // which it swings up under the crown.
  const HINGE = new Vector3(0, 0.03, -0.012);
  const pivot = (group, angle) => {
    group.rotation.set(angle, 0, 0);
    group.position.copy(HINGE).sub(HINGE.clone().applyEuler(group.rotation));
  };

  // The whole suit-up at timeline p (lib/helmetSuit.js), the headset's
  // share included: 0 is the headset alone, exactly as it rests, 1 the
  // helmet alone.
  const pose = (p) => {
    const s = suitAt(p);
    const d = s.headset.drop;
    headset.root.position.set(0, -0.06 * d, 0.012 * d);
    headset.root.rotation.set(0.2 * d, 0, 0);
    headset.fade(s.headset.fade);

    const r = (k) => 1 - s[k].seat;
    crown.group.position.set(0, 0.12 * r("crown"), -0.025 * r("crown"));
    crown.group.rotation.set(-0.3 * r("crown"), 0, 0);
    crown.group.userData.fade(s.crown.fade);

    for (const [side, sign] of [[sideL, 1], [sideR, -1]]) {
      const k = r("sides");
      side.group.position.set(sign * 0.085 * k, 0.015 * k, -0.015 * k);
      side.group.rotation.set(0, 0, sign * 0.3 * k);
      side.group.userData.fade(s.sides.fade);
    }

    chin.group.position.set(0, -0.07 * r("chin"), 0.03 * r("chin"));
    chin.group.rotation.set(0.35 * r("chin"), 0, 0);
    chin.group.userData.fade(s.chin.fade);

    pivot(face.group, -1.1 * r("face"));
    face.group.userData.fade(s.face.fade);
    // The undersuit only once the faceplate is all but shut: before that it
    // would dim the face behind the open front.
    under.group.userData.fade(smoothstep(0.75, 1, s.face.k));

    uIgnite.value = s.eyes;
    root.visible = p > 0;
    return { headset: !s.headset.gone, helmet: p > 0 };
  };
  pose(0);

  const showBase = (on) => {
    for (const b of bases) b.visible = on;
    head.visible = on;
  };
  let disposed = false;
  const showGame = (on) => {
    for (const x of games) x.visible = on && !disposed;
  };
  // The dev-only ?trail=1 holds the in-game layer on (as the headset does).
  showGame(Boolean(headset.trail));

  // The shared studio light, and the shaders compiled against the scene,
  // so the first frame of the suit-up doesn't stall.
  let warm = false;
  const prewarm = (camera, scene) => {
    if (warm || disposed) return;
    warm = true;
    const env = headset.env();
    for (const m of envd) {
      m.envMap = env;
      m.needsUpdate = true;
    }
    gl.compile(root, camera, scene);
  };

  const dispose = () => {
    disposed = true;
    root.removeFromParent();
    for (const x of disposables) x.dispose();
  };

  return { root, bounds: box, pose, step: stepSuit, showBase, showGame, prewarm, dispose };
}
