// V5 hero: builds the 3D gaming headset + holographic visor from primitives and
// writes public/models/headset.glb (spec § 6.1 "The headset (3D)").
//
// Usage: npm run build-headset   (node scripts/build-headset.mjs)
//
// The model is original — no downloaded asset — so it needs no credit.
// Task 13 draws it twice from the same nodes: as edge lines (EdgesGeometry)
// and as the "in-game" product look inside the hover trail, replacing these
// materials. So the geometry is shaped for clean edge lines:
//   - surfaces meant to read as smooth turn by at most ~11° between faces;
//   - creases meant to read as a line turn by 40° or more,
// so any EdgesGeometry threshold from ~15° to ~35° draws the same lines.
// Creases also split the normals, so the shaded render keeps them crisp.
//
// Frame: origin at the centre of the head, +Y up, facing +Z, metres. The
// head is ~0.15 wide × 0.22 tall. L/R are the WEARER's: cupL sits on +X (the
// viewer's right in a front view), and the boom mic hangs off cupL, as on
// most real gaming headsets.
//
// Output is deterministic: the same script and three version give the same
// bytes (no UUIDs, dates or random numbers reach the file).

import { writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import {
  BoxGeometry, BufferGeometry, CatmullRomCurve3, CircleGeometry,
  CylinderGeometry, Float32BufferAttribute, Group, LatheGeometry, Matrix4, Mesh,
  MeshStandardMaterial, Quaternion, Scene, SphereGeometry, TubeGeometry, Vector2, Vector3,
} from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const OUT = fileURLToPath(new URL("../public/models/headset.glb", import.meta.url));

// GLTFExporter's binary path reads Blobs with FileReader, which node lacks.
// Node has Blob, so a two-line reader is enough.
if (typeof globalThis.FileReader === "undefined") {
  globalThis.FileReader = class {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then((buf) => { this.result = buf; this.onloadend?.(); });
    }
  };
}

const DEG = Math.PI / 180;

// ---- Dimensions (metres) -------------------------------------------------

const HEAD = { rx: 0.074, ry: 0.112, rz: 0.096 };   // headProxy ellipsoid radii
const CUP = {
  inner: 0.076,     // x of the cushion face that meets the head
  y: -0.005,        // cup centre height (ear height, a touch below the eyes)
  oval: 1.1,        // cups are taller than they are deep
};
const BAND = {
  // centreline: x = a·sin t, y = c + b·cos t (an ellipse arc in the XY plane)
  a: 0.1066, b: 0.0999, c: 0.042,
  width: 0.040, thick: 0.010, chamfer: 0.003,
  hinge: { x: 0.103, y: 0.060, w: 0.022, h: 0.016, d: 0.046 },
};

// ---- Helpers -------------------------------------------------------------

const v2 = (x, y) => new Vector2(x, y);

// Points along a circular arc in the (r, a) profile plane, angles in degrees,
// in steps of at most `step`° so the arc reads as smooth.
const arc = (cx, cy, r, from, to, step = 10) => {
  const n = Math.max(1, Math.ceil(Math.abs(to - from) / step));
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = (from + ((to - from) * i) / n) * DEG;
    return v2(cx + r * Math.cos(t), cy + r * Math.sin(t));
  });
};

// A lathe made of runs: each run is smooth inside, and the joins between runs
// are creases (their normals are not shared). Profile points are (radius,
// axial); walking a run with the solid on the left gives outward normals.
const lathe = (runs, segments) =>
  mergeGeometries(runs.map((run) => {
    const g = new LatheGeometry(run, segments);
    g.deleteAttribute("uv");
    return g;
  }));

// Flip any triangle whose winding disagrees with its stored vertex normals,
// so front faces are always the outside ones.
const alignWinding = (g) => {
  const pos = g.attributes.position, nor = g.attributes.normal, idx = g.index.array;
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), n = new Vector3(), m = new Vector3();
  for (let i = 0; i < idx.length; i += 3) {
    a.fromBufferAttribute(pos, idx[i]);
    b.fromBufferAttribute(pos, idx[i + 1]);
    c.fromBufferAttribute(pos, idx[i + 2]);
    n.subVectors(b, a).cross(c.sub(a));
    m.fromBufferAttribute(nor, idx[i]).add(b.fromBufferAttribute(nor, idx[i + 1]))
      .add(c.fromBufferAttribute(nor, idx[i + 2]));
    if (n.dot(m) < 0) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  }
  return g;
};

// Sweeps a closed, convex 2D profile (u along `n`, v along `b`) along a list
// of frames {p, n, b, t}. Each profile side becomes its own flat strip, so the
// profile corners are creases and the path direction stays smooth.
// `clip` = {y} slides the first/last ring along the path onto the plane
// y = clip.y; `caps` closes the ends with flat fans.
const sweep = (frames, profile, { clip, caps = false } = {}) => {
  const positions = [], normals = [], indices = [];
  const ring = (f, end) => profile.map(([u, v]) => {
    const q = f.p.clone().addScaledVector(f.n, u).addScaledVector(f.b, v);
    if (clip && end) q.addScaledVector(f.t, (clip.y - q.y) / f.t.y);
    return q;
  });
  const rings = frames.map((f, i) => ring(f, i === 0 || i === frames.length - 1));
  const P = profile.length;
  for (let s = 0; s < P; s++) {
    const [u0, v0] = profile[s], [u1, v1] = profile[(s + 1) % P];
    // outward normal of this side in profile space (profile is CCW in u,v)
    const nu = v1 - v0, nv = -(u1 - u0), len = Math.hypot(nu, nv);
    const base = positions.length / 3;
    frames.forEach((f, i) => {
      const nrm = f.n.clone().multiplyScalar(nu / len).addScaledVector(f.b, nv / len).normalize();
      for (const q of [rings[i][s], rings[i][(s + 1) % P]]) {
        positions.push(q.x, q.y, q.z);
        normals.push(nrm.x, nrm.y, nrm.z);
      }
    });
    for (let i = 0; i < frames.length - 1; i++) {
      const k = base + i * 2;
      indices.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
  }
  if (caps) {
    const last = frames.length - 1;
    for (const [i, j] of [[0, 1], [last, last - 1]]) {
      const base = positions.length / 3;
      const out = frames[i].p.clone().sub(frames[j].p).normalize();   // away from the body
      const c = rings[i].reduce((s, q) => s.add(q), new Vector3()).divideScalar(P);
      for (const q of [c, ...rings[i]]) {
        positions.push(q.x, q.y, q.z);
        normals.push(out.x, out.y, out.z);
      }
      for (let s = 0; s < P; s++) indices.push(base, base + 1 + s, base + 1 + ((s + 1) % P));
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(positions, 3));
  g.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  g.setIndex(indices);
  return alignWinding(g);
};

// A rectangle w × h (u × v) with its corners chamfered by `ch`, CCW.
const chamferedRect = (w, h, ch) => {
  const x = w / 2, y = h / 2;
  return [
    [x, -y + ch], [x, y - ch], [x - ch, y], [-x + ch, y],
    [-x, y - ch], [-x, -y + ch], [-x + ch, -y], [x - ch, -y],
  ];
};

// Drops UVs from parts that need none (only ringL/R, logoL/R and visor keep
// them, for Task 13's ring sweep, decal and sheen).
const strip = (g) => {
  g.deleteAttribute("uv");
  return g;
};

// ---- Ear cups --------------------------------------------------------------
// Lathe profile, axial 0 = the cushion face on the head, axial 0.054 = the
// outer face. Lathes revolve around +Y; cupFrame turns that axis to ±X.

const cupFrame = (side) =>
  new Matrix4().makeTranslation(side * CUP.inner, CUP.y, 0)
    .multiply(new Matrix4().makeScale(1, CUP.oval, 1))
    .multiply(new Matrix4().makeRotationZ(-side * 90 * DEG));

const CUP_RUNS = [
  // recessed driver grill, facing the head
  [v2(0, 0.016), v2(0.024, 0.016)],
  // the cushion: inner wall, rounded lips, outer wall (one smooth run)
  [
    v2(0.024, 0.016), v2(0.024, 0.008),
    ...arc(0.032, 0.008, 0.008, 180, 270),
    ...arc(0.039, 0.008, 0.008, 270, 360),
    v2(0.047, 0.020),
  ],
  [v2(0.047, 0.020), v2(0.052, 0.024)],   // step out to the shell
  [v2(0.052, 0.024), v2(0.052, 0.044)],   // shell side
  [v2(0.052, 0.044), v2(0.045, 0.054)],   // bevel
  [v2(0.045, 0.054), v2(0, 0.054)],       // outer face
].map((run) => run.filter((p, i) => i === 0 || p.distanceTo(run[i - 1]) > 1e-9));

const cup = (side) => alignWinding(lathe(CUP_RUNS, 32).applyMatrix4(cupFrame(side)));

// RGB ring: a flat band of rectangular section standing 3 mm proud of the
// outer face, just inside the bevel.
const RING_RUNS = [
  [v2(0.040, 0.054), v2(0.040, 0.057)],   // outer wall
  [v2(0.040, 0.057), v2(0.034, 0.057)],   // top
  [v2(0.034, 0.057), v2(0.034, 0.054)],   // inner wall
];
const ring = (side) => {
  const g = mergeGeometries(RING_RUNS.map((run) => new LatheGeometry(run, 48)));
  return alignWinding(g.applyMatrix4(cupFrame(side)));
};

// Logo plate: a flat disc inside the ring, 0.5 mm proud of the face. UVs are
// planar, oriented so a texture reads the right way up and unmirrored when
// seen from that side.
const logo = (side) => {
  const g = new CircleGeometry(0.024, 48);
  g.applyMatrix4(new Matrix4().makeRotationY(side * 90 * DEG));
  g.translate(side * (CUP.inner + 0.0545), CUP.y, 0);
  return g;
};

// ---- Headband ----------------------------------------------------------------

const bandFrame = (t, offset = 0) => {
  const { a, b, c } = BAND;
  const p = new Vector3(a * Math.sin(t), c + b * Math.cos(t), 0);
  const n = new Vector3(Math.sin(t) / a, Math.cos(t) / b, 0).normalize();
  const tan = new Vector3(a * Math.cos(t), -b * Math.sin(t), 0).normalize();
  return { p: p.addScaledVector(n, offset), n, b: new Vector3(0, 0, 1), t: tan };
};
const framesAlong = (t0, t1, steps, offset) =>
  Array.from({ length: steps + 1 }, (_, i) => bandFrame(t0 + ((t1 - t0) * i) / steps, offset));

const band = () => {
  const { width, thick, chamfer, hinge } = BAND;
  // The shell runs from hinge to hinge; its ends are cut flat on the top of
  // the hinge blocks so they meet them cleanly.
  const shell = sweep(
    framesAlong(78 * DEG, -78 * DEG, 52),
    chamferedRect(thick, width, chamfer),
    { clip: { y: hinge.y + hinge.h / 2 } },
  );
  // Suspension pad under the crown, with closed ends.
  const pad = sweep(
    framesAlong(52 * DEG, -52 * DEG, 36, -(thick / 2 + 0.0045)),
    chamferedRect(0.007, 0.028, 0.002),
    { caps: true },
  );
  const blocks = [1, -1].map((side) =>
    strip(new BoxGeometry(hinge.w, hinge.h, hinge.d)).translate(side * hinge.x, hinge.y, 0));
  return mergeGeometries([shell, pad, ...blocks]);
};

// ---- Boom mic (off cupL, +X) ---------------------------------------------------

const MIC_HUB = new Vector3(0.108, -0.034, 0.045);   // on cupL's shell, front-low
const mic = () => {
  const hub = strip(new CylinderGeometry(0.009, 0.009, 0.012, 32))
    .rotateZ(90 * DEG).translate(MIC_HUB.x, MIC_HUB.y, MIC_HUB.z);
  const path = new CatmullRomCurve3([
    new Vector3(0.114, -0.040, 0.050),
    new Vector3(0.117, -0.050, 0.074),
    new Vector3(0.104, -0.060, 0.098),
    new Vector3(0.074, -0.066, 0.114),
    new Vector3(0.040, -0.068, 0.121),
  ], false, "centripetal");
  const boom = strip(new TubeGeometry(path, 48, 0.0028, 6, false));
  // Mic capsule on the end, along the boom's last tangent. Octagonal with
  // chamfered ends: a smooth capsule would show no edge lines along its
  // length and read as floating rings.
  const end = path.getPoint(1), dir = path.getTangent(1);
  const capsule = lathe([
    [v2(0, 0), v2(0.0045, 0)],                 // back face
    [v2(0.0045, 0), v2(0.0065, 0.003)],        // back chamfer
    [v2(0.0065, 0.003), v2(0.0065, 0.021)],    // side
    [v2(0.0065, 0.021), v2(0.0045, 0.024)],    // front chamfer
    [v2(0.0045, 0.024), v2(0, 0.024)],         // tip face
  ], 8)
    .applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir))
    .translate(...end.clone().addScaledVector(dir, -0.004).toArray());
  return mergeGeometries([hub, boom, capsule]);
};

// ---- Visor ------------------------------------------------------------------
// One slim curved sheet across the eyes: an elliptical arc (rx × rz around
// the head centre) whose ends land on the front of each cup's shell. Taller at
// the centre (34 mm) than at the ends (20 mm). A single surface, so its
// outline reads as one clean line; Task 13 renders it double-sided.

const VISOR = { y: 0.012, rx: 0.110, rz: 0.122, span: 65.8, hMid: 0.034, hEnd: 0.020, steps: 48 };
const visor = () => {
  const { y, rx, rz, span, hMid, hEnd, steps } = VISOR;
  const positions = [], normals = [], uvs = [], indices = [];
  for (let i = 0; i <= steps; i++) {
    const s = i / steps, th = (-span + 2 * span * s) * DEG;
    const x = rx * Math.sin(th), z = rz * Math.cos(th);
    const n = new Vector3(Math.sin(th) / rx, 0, Math.cos(th) / rz).normalize();
    const k = Math.sin(th) / Math.sin(span * DEG);
    const h = hMid + (hEnd - hMid) * k * k;
    for (const [dy, v] of [[-h / 2, 0], [h / 2, 1]]) {
      positions.push(x, y + dy, z);
      normals.push(n.x, n.y, n.z);
      uvs.push(s, v);
    }
    if (i < steps) indices.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(positions, 3));
  g.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  return alignWinding(g);
};

// ---- Head stand-in -------------------------------------------------------------
// Writes depth only (Task 13), so the back of the band and the far cup hide
// behind the head. Slightly inside the cushions so it never clips their faces.

const headProxy = () =>
  strip(new SphereGeometry(1, 24, 16)).scale(HEAD.rx, HEAD.ry, HEAD.rz);

// ---- Assemble + export ----------------------------------------------------------

// Palette only (spec): navy shell, electric accents, white logo, ivory head.
const mat = (name, color, extra = {}) => new MeshStandardMaterial({ name, color, roughness: 0.8, metalness: 0, ...extra });
const M = {
  shell: mat("shell", 0x0b1f3a),
  ring: mat("ring", 0x2563eb, { emissive: 0x2563eb, emissiveIntensity: 1 }),
  logo: mat("logo", 0xffffff),
  visor: mat("visor", 0x2563eb, { transparent: true, opacity: 0.18, roughness: 0.1 }),
  head: mat("headProxy", 0xf6f6f1),
};

const parts = [
  ["band", band(), M.shell],
  ["cupL", cup(1), M.shell],
  ["cupR", cup(-1), M.shell],
  ["ringL", ring(1), M.ring],
  ["ringR", ring(-1), M.ring],
  ["logoL", logo(1), M.logo],
  ["logoR", logo(-1), M.logo],
  ["mic", mic(), M.shell],
  ["visor", visor(), M.visor],
  ["headProxy", headProxy(), M.head],
];

const root = new Group();
root.name = "headset";
for (const [name, geometry, material] of parts) {
  const mesh = new Mesh(geometry, material);
  mesh.name = name;
  root.add(mesh);
}
const scene = new Scene();
scene.add(root);

const glb = await new GLTFExporter().parseAsync(scene, { binary: true });
await mkdir(fileURLToPath(new URL("../public/models/", import.meta.url)), { recursive: true });
await writeFile(OUT, Buffer.from(glb));
console.log(`wrote ${OUT} (${glb.byteLength} bytes)`);
