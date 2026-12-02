import {
  Box3, DoubleSide, EdgesGeometry, Group, LineSegments, Mesh, MeshBasicMaterial, MeshStandardMaterial, ShaderMaterial, SphereGeometry, Vector2, Vector3,
} from "three";
import { EDGE_ANGLE, LINE_FRAG, LINE_VERT, TRAIL_GLSL, VIEW_VERT, inTrail, lineDefines } from "./headsetMaterials";
import { HEAD_STANDIN, helmetShapes } from "./helmetShell";
import { smoothstep, stepSuit, suitAt } from "@/lib/helmetSuit";

// The hero's helmet easter egg (docs/v5/helmet.md): an armoured helmet that
// suits up over the hoodie photo's head in place of the headset, toggled
// from the hero HUD (components/hero/HelmetToggle.jsx). Our own design at
// the bar of the references Damian gave ("Revision 2": sleek, angular,
// precisely panelled; polished silver, royal-blue side panels and chin,
// cyan eye slits), not any film's helmet. Pure three.js, no React, and no
// model file: components/hero/helmetShell.js sculpts the shell from profile
// curves and cuts it into the plates; this module dresses them.
//
// This module is the helmet's whole cost: components/hero/helmetState.js
// loads it with a dynamic import on the toggle's first press (or its first
// hover or focus, then built on idle), so a visitor who never presses it
// never downloads, builds or draws it. The build runs once.
//
// Frame: the headset's (scripts/build-headset.mjs): head-centred metres, +Y
// up, facing +Z, the wearer's left on +X. HeadsetScene puts the helmet in
// the same fit group as the headset, so it sits on the photo's head the
// same way.
//
// The plates, each its own group so the suit-up can move it:
//   crown  the top and back with the raised spine; its front edge is the
//          brow;
//   sides  the two royal-blue panels over the ears, each with a stepped ear
//          disc;
//   face   the faceplate, brow to chin band, with the eye slits (cut into
//          it: a dark recess and the glow) and the vent cluster; it swings
//          on a hinge through the head, behind the ears;
//   chin   the royal-blue band round the jaw;
//   under  the dark gunmetal undersuit inside them all, seen in the seams;
//          it comes as the faceplate shuts.
//
// The layers are the headset's (headsetMaterials.js), sharing its uniforms
// (uDraw, uScan, uInk, uElectric, uTrail, uStage), so the draw-on, the
// scan, the scroll's exit, the theme and the trail drive both alike:
//   0. the occluder: every plate and a head stand-in, depth only;
//   1. the wireframe: each plate's outline, creases and silhouette (from
//      helmetShell.js), the spine's and the discs' edges; and the eye
//      slits' glow once they've ignited (uIgnite), so the ignition shows
//      with no trail too;
//   2–3. the in-game helmet, only inside the trail: polished silver and
//      royal-blue metal, dark seams, cyan eyes with a white-hot core. It
//      shares the headset's baked studio light (headset.env()).
// Each plate has its own uFade (its lines) and material opacity (its
// in-game surfaces), for the suit-up's fades.
export const HELMET_MARKER = "ddc-helmet-build";

const SILVER = 0xc4cbd6;
const BLUE = 0x2448c8;
const DARK = 0x1b2029;
const GUNMETAL = 0x1a1f27;
const CYAN = "0.2, 0.86, 1.0";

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
// headset (headset.attach), so it's kept and freed with it. `view` is the
// camera's place in the head's frame (for the silhouettes). Returns
// { root, bounds, pose(p), step, showBase(on), showGame(on),
// prewarm(camera, scene), dispose() }: pose(p) returns which of the two
// draws ({ headset, helmet }); step is lib/helmetSuit.js → stepSuit, the
// timeline's clock, which the scene runs.
export function buildHelmet(headset, gl, { view }) {
  const hu = headset.uniforms;
  const g = helmetShapes(view);
  const disposables = [];
  const keep = (x) => (disposables.push(x), x);
  // Every geometry the shell made, wherever it sits in g.
  const walk = (x) => {
    if (x?.isBufferGeometry) keep(x);
    else if (x && typeof x === "object") Object.values(x).forEach(walk);
  };
  walk(g);

  const box = new Box3();
  for (const k of ["crown", "face", "chin", "sideL", "sideR"]) {
    g[k].shell.computeBoundingBox();
    box.union(g[k].shell.boundingBox);
  }
  const uBounds = { value: new Vector2(box.max.y, box.min.y) };
  const uIgnite = { value: 0 };

  const root = new Group();
  root.name = HELMET_MARKER;
  root.visible = false;

  const occluder = keep(new MeshBasicMaterial({ colorWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
  // The head inside it (helmetShell.js → HEAD_STANDIN), depth only: it
  // hides the helmet's far side and its inside, which would otherwise show
  // through the open front while the faceplate is up.
  const head = new Mesh(keep(new SphereGeometry(1, 24, 16).scale(...HEAD_STANDIN)), occluder);
  head.renderOrder = 0;
  root.add(head);
  const standard = (color, extra) =>
    keep(inTrail(new MeshStandardMaterial({ color, transparent: true, depthWrite: false, side: DoubleSide, ...extra }), hu));
  const inlayOffset = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 };

  const bases = [], games = [];
  // A plate: its group, its fade, its parts. A part is a geometry with its
  // in-game look; `occlude` (default) puts it in the depth pass, `lines`
  // draws a ready line geometry and `edges` its creases (EDGE_ANGLE).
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
    const line = (geo) => {
      const l = new LineSegments(geo, lines);
      l.renderOrder = 1;
      base.add(l);
    };
    const faded = [];
    for (const { geo, look, occlude = true, edges = false, lines: ready } of parts) {
      if (occlude) {
        const o = new Mesh(geo, occluder);
        o.renderOrder = 0;
        base.add(o);
      }
      if (ready) line(ready);
      if (edges) line(keep(new EdgesGeometry(geo, EDGE_ANGLE)));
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

  // Polished metal in the studio light: silver like satin chrome, a
  // metallic royal blue, dark gunmetal in the seams and the plates' walls.
  const silver = () => standard(SILVER, { metalness: 1, roughness: 0.24, envMapIntensity: 1 });
  const blue = () => standard(BLUE, { metalness: 1, roughness: 0.3, envMapIntensity: 1 });
  const envd = [];
  // A plate's look: its outer surface and bevel, its inner surface, and its
  // wall (dark, so a seam reads as a gap).
  const lit = (m) => {
    const wall = standard(DARK, { metalness: 0.7, roughness: 0.45 });
    envd.push(m, wall);
    return { material: [m, m, wall], order: 2 };
  };
  const plain = (m) => (envd.push(m), { material: m, order: 2 });
  const inlay = (m) => (envd.push(m), { material: m, order: 3 });
  const recess = () => standard(0x0b0e13, { metalness: 0.5, roughness: 0.5, ...inlayOffset });

  const crown = makePlate("crown", [
    { geo: g.crown.shell, look: lit(silver()), lines: g.crown.lines },
    { geo: g.spine, look: plain(silver()), edges: true },
  ]);
  const sideParts = (p, disc) => {
    const m = [silver(), blue()];
    envd.push(...m);
    return [
      { geo: p.shell, look: lit(blue()), lines: p.lines },
      { geo: disc, look: { material: m, order: 2 }, edges: true },
    ];
  };
  const sideL = makePlate("sideL", sideParts(g.sideL, g.discL));
  const sideR = makePlate("sideR", sideParts(g.sideR, g.discR));
  const chin = makePlate("chin", [{ geo: g.chin.shell, look: lit(blue()), lines: g.chin.lines }]);
  // The undersuit shows only in the seams; it comes as the faceplate shuts.
  const under = makePlate("under", [{ geo: g.under, look: plain(standard(GUNMETAL, { metalness: 0.85, roughness: 0.45 })) }]);
  const dark = recess();
  const face = makePlate("face", [
    { geo: g.face.shell, look: lit(silver()), lines: g.face.lines },
    ...g.vents.map((v) => ({ geo: v.geo, look: inlay(dark), occlude: false, lines: v.lines })),
    ...[g.eyeRecessL, g.eyeRecessR].map((v) => ({ geo: v.geo, look: inlay(dark), occlude: false })),
  ]);
  // The eyes: a glow in the wireframe layer and the in-game cyan.
  const eyeUniforms = { uIgnite, uDraw: hu.uDraw, uFade: face.uFade };
  const glow = keep(new ShaderMaterial({
    uniforms: eyeUniforms, vertexShader: VIEW_VERT, fragmentShader: EYE_GLOW_FRAG, defines: { CYAN },
    transparent: true, depthWrite: false, side: DoubleSide, ...inlayOffset, polygonOffsetUnits: -8,
  }));
  const eyeGame = keep(new ShaderMaterial({
    uniforms: { uIgnite, uFade: face.uFade, uTrail: hu.uTrail, uStage: hu.uStage },
    vertexShader: VIEW_VERT, fragmentShader: EYE_GAME_FRAG, defines: { CYAN },
    transparent: true, depthWrite: false, side: DoubleSide, ...inlayOffset, polygonOffsetUnits: -8,
  }));
  for (const { geo, lines } of [g.eyeL, g.eyeR]) {
    const l = new LineSegments(lines, face.lines);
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
