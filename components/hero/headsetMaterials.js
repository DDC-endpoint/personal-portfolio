import {
  Box3, CanvasTexture, DataTexture, DoubleSide, EdgesGeometry, Group, LineSegments, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PMREMGenerator, SRGBColorSpace, ShaderMaterial, Vector2, Vector3, Vector4,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { SCAN, VISOR_FIT } from "@/lib/headsetFit";

// The hero headset's two renders of one model (docs/v5/design.md § 6.1),
// built from public/models/headset.glb for components/hero/HeadsetScene.jsx.
// Pure three.js, no React.
//
// Draw order (renderOrder), all depth-tested against pass 0:
//   0. the occluder: every mesh, headProxy included, depth only
//      (colorWrite off, polygonOffset pushing it back a hair), so the edge
//      lines and the in-game surfaces behind any part, or behind the head,
//      are hidden;
//   1. the wireframe: EdgesGeometry lines of every part but headProxy, faint
//      ink, drawn on by uDraw and lifted towards electric by the scan;
//   2–4. the "in-game" headset, only where the trail mask (uTrail) is > 0:
//      matte black shell (band, cups, mic), electric rings with a white core,
//      white "DDC" logos, and the holographic visor.
// Nothing is drawn off the headset's own surfaces: the trail reveals the
// in-game headset and nothing else (no stage-wide mist; Damian, 2026-12-01:
// "contained in just the headset and not the whole box").
//
// The uniforms Task 14 (the trail) and Task 15 (the scroll exit) read and
// write are shared by every material:
//   uDraw   0..1, the wireframe's draw-on;
//   uScan   seconds since the current scan run began (< 0: no scan);
//   uTrail  the trail mask (red channel), stretched over the stage: uv
//           (0, 0) is the stage's bottom-left corner (GL's frame; a canvas
//           texture keeps three's default flipY, so its top row is the top);
//   uStage  the stage's box in drawing-buffer pixels (lib/headsetFit.js →
//           stageRect), mapping gl_FragCoord onto uTrail;
//   uInk, uElectric  the theme's ink-faint and electric, as sRGB 0..1;
//   uBounds the headset's top and bottom (model y), for the draw and scan;
//   uFade   0..1, the whole headset's opacity: 1 but while the helmet easter
//           egg's suit-up drops it away (components/hero/helmet.js).
//
// The helmet (components/hero/helmet.js, loaded on the HUD toggle's first
// press) draws with the same layers and shaders, so the line and trail code
// is exported for it.

export const LINE_ALPHA = 0.25;
export const EDGE_ANGLE = 25; // scripts/build-headset.mjs: any 15–35° draws the same lines
const SHELL = 0x111418;
const VISOR_TINT = 0.18;
// Each part's in-game material, by node name.
const SHELL_PARTS = ["band", "cupL", "cupR", "mic"];

// The trail mask at this fragment; parts drawn only inside the trail call it
// first and bail out where it's empty.
export const TRAIL_GLSL = /* glsl */ `
uniform sampler2D uTrail;
uniform vec4 uStage;
float trailMask() {
  return texture2D(uTrail, (gl_FragCoord.xy - uStage.xy) / uStage.zw).r;
}
`;

export const LINE_VERT = /* glsl */ `
varying float vY;
void main() {
  vY = position.y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

// The draw-on runs top to bottom (band → cups → mic) with a soft, electric
// leading edge; the scan band passes the same way and fades out low down.
export const LINE_FRAG = /* glsl */ `
uniform float uDraw;
uniform float uFade;
uniform float uScan;
uniform vec3 uInk;
uniform vec3 uElectric;
uniform vec2 uBounds;
varying float vY;

float scanGlow() {
  if (uScan < 0.0) return 0.0;
  float ph = mod(uScan, SCAN_PERIOD);
  if (ph > SCAN_SWEEP) return 0.0;
  float p = ph / SCAN_SWEEP;
  float y = mix(uBounds.x + SCAN_BAND, uBounds.y - SCAN_BAND, p);
  float d = (vY - y) / SCAN_BAND;
  return exp(-d * d) * (1.0 - smoothstep(0.65, 1.0, p));
}

void main() {
  float order = (uBounds.x - vY) / (uBounds.x - uBounds.y);
  float head = uDraw * (1.0 + DRAW_SOFT);
  float shown = 1.0 - smoothstep(head - DRAW_SOFT, head, order);
  if (shown <= 0.0) discard;
  float tip = (1.0 - smoothstep(0.0, 2.0 * DRAW_SOFT, head - order)) * (1.0 - smoothstep(0.85, 1.0, uDraw));
  float lift = max(scanGlow(), 0.8 * tip);
  gl_FragColor = vec4(mix(uInk, uElectric, lift), mix(LINE_ALPHA, 0.85, lift) * shown * uFade);
}
`;

export const VIEW_VERT = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vV = -mv.xyz;
  vN = normalMatrix * normal;
  gl_Position = projectionMatrix * mv;
}
`;

// The rings: unlit electric with a white-hot core, brightest where the
// surface faces the camera, like a lit tube.
const RING_FRAG = /* glsl */ `
uniform vec3 uElectric;
uniform float uFade;
varying vec3 vN;
varying vec3 vV;
${TRAIL_GLSL}
void main() {
  float m = trailMask();
  if (m <= 0.002) discard;
  float core = pow(abs(dot(normalize(vN), normalize(vV))), 2.5);
  gl_FragColor = vec4(mix(uElectric, vec3(1.0), 0.9 * core), m * uFade);
}
`;

// The visor: clear glass tinted electric, a soft diagonal sheen, a fresnel
// rim and glowing edges along its outline. Nothing printed on it.
const VISOR_FRAG = /* glsl */ `
uniform vec3 uElectric;
uniform float uFade;
varying vec3 vN;
varying vec3 vV;
varying vec2 vUv;
${TRAIL_GLSL}
void main() {
  float m = trailMask();
  if (m <= 0.002) discard;
  float facing = abs(dot(normalize(vN), normalize(vV)));
  float fres = pow(1.0 - facing, 3.0);
  float edge = max(
    max(1.0 - smoothstep(0.0, 0.12, vUv.y), smoothstep(0.88, 1.0, vUv.y)),
    max(1.0 - smoothstep(0.0, 0.025, vUv.x), smoothstep(0.975, 1.0, vUv.x))
  );
  float sheen = exp(-pow((vUv.x * 0.8 + vUv.y * 0.6 - 0.62) / 0.07, 2.0));
  vec3 col = mix(uElectric, vec3(1.0), clamp(0.45 * edge + 0.7 * sheen, 0.0, 1.0));
  float a = clamp(VISOR_TINT + 0.2 * fres + 0.16 * sheen + 0.75 * edge, 0.0, 1.0);
  gl_FragColor = vec4(col, a * m * uFade);
}
`;

// The wireframe's defines (LINE_FRAG): the headset's and the helmet's alike.
export const lineDefines = () => ({
  SCAN_PERIOD: SCAN.periodS.toFixed(3),
  SCAN_SWEEP: SCAN.sweepS.toFixed(3),
  SCAN_BAND: "0.018",
  DRAW_SOFT: "0.12",
  LINE_ALPHA: LINE_ALPHA.toFixed(3),
});

// A standard material that draws only inside the trail: its fragments read
// the mask (uTrail through uStage, both shared uniform objects) and bail out
// where it's empty. One program key for every material that injects it.
export function inTrail(material, uniforms) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTrail = uniforms.uTrail;
    shader.uniforms.uStage = uniforms.uStage;
    shader.fragmentShader = TRAIL_GLSL + shader.fragmentShader
      .replace("void main() {", "void main() {\n  float hdTrail = trailMask();\n  if (hdTrail <= 0.002) discard;")
      .replace("#include <dithering_fragment>", "#include <dithering_fragment>\n  gl_FragColor.a *= hdTrail;");
  };
  material.customProgramCacheKey = () => "ddc-headset-trail";
  return material;
}

// A theme colour token ("37 99 235") as sRGB 0..1.
export const tokenRgb = (value) => {
  const [r, g, b] = value.trim().split(/[\s,]+/).map(Number);
  return new Vector3(r / 255, g / 255, b / 255);
};

// A 1×1 mask, all 0 (or all 1: the dev-only ?trail=1 shows the in-game
// layer everywhere). HeadsetScene swaps in the real trail texture
// (components/hero/useTrailMask.js) unless ?trail=1 holds this one.
export function solidMask(on) {
  const v = on ? 255 : 0;
  const tex = new DataTexture(new Uint8Array([v, v, v, 255]), 1, 1);
  tex.needsUpdate = true;
  return tex;
}

// The cups' "DDC" logo: white JetBrains Mono on the shell's black, as a
// colour map and an emissive map (so it reads white in any light). If the
// font isn't loaded yet it paints again once it is, unless `alive()` says
// the headset has been disposed meanwhile.
function logoTextures(onChange, alive) {
  const make = (bg) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    return { canvas, tex, bg };
  };
  const maps = [make("#111418"), make("#000000")];
  const family = getComputedStyle(document.documentElement).getPropertyValue("--font-jetbrains-mono").trim() || "monospace";
  const font = `700 58px ${family}`;
  const paint = () => {
    for (const { canvas, tex, bg } of maps) {
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 256, 256);
      ctx.font = font;
      ctx.letterSpacing = "6px";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#ffffff";
      ctx.fillText("DDC", 131, 130);
      tex.needsUpdate = true;
    }
  };
  paint();
  if (!document.fonts.check(font)) {
    document.fonts.load(font).then(() => {
      if (!alive()) return;
      paint();
      onChange();
    }, () => {});
  }
  return { map: maps[0].tex, emissiveMap: maps[1].tex };
}

// Builds the headset from the loaded glTF scene; it allocates GPU resources,
// so call it from an effect, never in render. `invalidate` asks the stage
// for a frame (a texture that changes later). Returns { root, uniforms,
// bounds, showGame, showBase, prewarm, dispose, reuse, trail, fade, env,
// attach, attached } (bounds: the visible parts' Box3 in root's frame, for
// the ghost's route): showGame(on)
// shows or hides the in-game layer (hidden while the trail is known to be
// empty, so it costs nothing); showBase(on) the occluder and the wireframe
// (below); prewarm(camera, scene) readies it ahead of its first show;
// reuse(invalidate) puts a kept build back as built, still warm (takeHeadset,
// below). For the helmet easter egg (components/hero/helmet.js): fade(k)
// sets the whole headset's opacity, env() bakes the studio light if it isn't
// yet and returns it (the helmet shares it), and attach(x) hands it a build
// to dispose with its own, so a kept headset keeps its helmet too
// (attached() returns it).
export function buildHeadset(source, gl, { invalidate, trail = false }) {
  // Asked through `ask`, so a kept build (takeHeadset) reaches the scene
  // it's in now.
  let ask = invalidate;
  source.updateMatrixWorld(true);
  // Each part's geometry in the headset's own frame (the build bakes every
  // transform in, but a node matrix would be honoured).
  const parts = {};
  source.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    parts[o.name] = g;
  });
  // The visor, bigger than the model's (lib/headsetFit.js → VISOR_FIT), for
  // the occluder, the wireframe and the in-game layer alike.
  if (parts.visor) {
    const [x, y, z] = VISOR_FIT.about, s = VISOR_FIT.scale;
    parts.visor.translate(-x, -y, -z).scale(s, s, s).translate(x, y, z);
  }
  const names = Object.keys(parts);
  const visible = names.filter((n) => n !== "headProxy");

  const box = new Box3();
  for (const n of visible) {
    parts[n].computeBoundingBox();
    box.union(parts[n].boundingBox);
  }

  // This build's own trail mask. Task 14 may swap uTrail's value for its
  // trail texture; that one is its owner's to dispose, this one is ours.
  const mask = solidMask(trail);
  const uniforms = {
    uDraw: { value: 0 },
    uScan: { value: -1 },
    uTrail: { value: mask },
    uStage: { value: new Vector4(0, 0, 1, 1) },
    uInk: { value: new Vector3(90 / 255, 107 / 255, 130 / 255) },
    uElectric: { value: new Vector3(37 / 255, 99 / 255, 235 / 255) },
    uBounds: { value: new Vector2(box.max.y, box.min.y) },
    uFade: { value: 1 },
  };
  const pick = (...keys) => Object.fromEntries(keys.map((k) => [k, uniforms[k]]));

  const disposables = [];
  const keep = (x) => (disposables.push(x), x);

  const root = new Group();
  root.name = "headset";

  // The base headset, passes 0 and 1: showBase(false) takes it out of the
  // draw while the scroll's exit has drawn it away (HeadsetScene.jsx). Its
  // lines show nothing then, and the in-game layer is off, but the occluder
  // would still write depth: the hero's layer is held on screen (fixed, and
  // hidden once landed) while the page scrolls on, and the Stage's Views
  // share one depth buffer, so the scenes drawn after it (Selected Work's
  // arc) would lose a headset-shaped hole. A plain Group: its children keep
  // their renderOrder, so the draw order is unchanged.
  const base = new Group();
  root.add(base);

  // 0. The occluder.
  const occluder = keep(new MeshBasicMaterial({ colorWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
  for (const n of names) {
    const mesh = new Mesh(parts[n], occluder);
    mesh.renderOrder = 0;
    base.add(mesh);
  }

  // 1. The wireframe.
  const lines = keep(new ShaderMaterial({
    uniforms: pick("uDraw", "uScan", "uInk", "uElectric", "uBounds", "uFade"),
    vertexShader: LINE_VERT,
    fragmentShader: LINE_FRAG,
    defines: lineDefines(),
    transparent: true,
    depthWrite: false,
  }));
  for (const n of visible) {
    const seg = new LineSegments(keep(new EdgesGeometry(parts[n], EDGE_ANGLE)), lines);
    seg.renderOrder = 1;
    base.add(seg);
  }

  // 2–4. The in-game headset, drawn only inside the trail.
  const game = new Group();
  game.visible = false;
  root.add(game);

  // Standard materials see the trail through an injected mask.
  const trailed = (material) => keep(inTrail(material, uniforms));

  const shell = trailed(new MeshStandardMaterial({
    color: SHELL, roughness: 0.55, metalness: 0.15, envMapIntensity: 0.9, transparent: true, depthWrite: false,
  }));
  let disposed = false;
  const logoMaps = logoTextures(() => ask(), () => !disposed);
  keep(logoMaps.map);
  keep(logoMaps.emissiveMap);
  // The logo discs stand 0.5 mm proud of the cups: pulled forward so they
  // never z-fight with the shell.
  const logo = trailed(new MeshStandardMaterial({
    color: 0xffffff, map: logoMaps.map, emissive: 0xffffff, emissiveMap: logoMaps.emissiveMap, roughness: 0.5, metalness: 0.1,
    envMapIntensity: 0.9, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4,
  }));
  const ring = keep(new ShaderMaterial({
    uniforms: pick("uElectric", "uTrail", "uStage", "uFade"), vertexShader: VIEW_VERT, fragmentShader: RING_FRAG, transparent: true, depthWrite: false,
  }));
  const visor = keep(new ShaderMaterial({
    uniforms: pick("uElectric", "uTrail", "uStage", "uFade"), vertexShader: VIEW_VERT, fragmentShader: VISOR_FRAG,
    defines: { VISOR_TINT: VISOR_TINT.toFixed(3) }, side: DoubleSide, transparent: true, depthWrite: false,
  }));

  const add = (n, material, order) => {
    if (!parts[n]) return;
    const mesh = new Mesh(parts[n], material);
    mesh.renderOrder = order;
    game.add(mesh);
  };
  for (const n of SHELL_PARTS) add(n, shell, 2);
  for (const n of ["ringL", "ringR"]) add(n, ring, 3);
  for (const n of ["logoL", "logoR"]) add(n, logo, 3);
  add("visor", visor, 4);

  // The studio light for the in-game layer. The wireframe the hero arrives
  // with doesn't need it, and the bake is the costliest step of the build,
  // so it's left out of the build: prewarm() bakes it (and compiles the
  // in-game shaders) once the draw is done, on idle (HeadsetScene.jsx), and
  // showGame bakes it itself only if that hasn't happened yet. Either way it
  // runs once. The render target itself is what holds the GPU memory
  // (disposing only its .texture frees nothing); the room's geometries and
  // materials are uploaded to bake it, and its InstancedMesh's instance
  // matrix buffer is freed only by the mesh's own dispose(), not the room's.
  let envRT = null;
  const bakeEnv = () => {
    if (envRT || disposed) return;
    const pmrem = new PMREMGenerator(gl);
    const room = new RoomEnvironment();
    envRT = pmrem.fromScene(room, 0.04);
    room.traverse((o) => o.isInstancedMesh && o.dispose());
    room.dispose();
    pmrem.dispose();
    for (const m of [shell, logo]) {
      m.envMap = envRT.texture;
      m.needsUpdate = true;
    }
  };

  // Bakes the light and compiles the in-game layer's shaders against the
  // scene it will draw in (its lights), without showing it, so the first
  // showGame(true) costs nothing. A no-op after dispose.
  let warm = false;
  const prewarm = (camera, scene) => {
    if (warm || disposed) return;
    warm = true;
    bakeEnv();
    gl.compile(game, camera, scene);
  };

  // showGame(on): shows or hides the in-game layer; after prewarm() it's only
  // a visibility toggle. The headset (and so showGame) doesn't exist until
  // HeadsetScene's build has run (its state is null before that); after
  // dispose() it's safe to call and does nothing visible.
  const showGame = (on) => {
    if (on) bakeEnv();
    game.visible = on && !disposed;
  };
  showGame(trail);
  const showBase = (on) => {
    base.visible = on;
  };
  // The helmet's suit-up: the whole headset's opacity (its lines and its
  // in-game layer), 1 at rest.
  const fade = (k) => {
    uniforms.uFade.value = k;
    shell.opacity = logo.opacity = k;
  };
  const env = () => {
    bakeEnv();
    return envRT?.texture ?? null;
  };
  let attached = null;
  const attach = (x) => {
    attached = x;
  };

  // Back to how the build left it (bar the baked light and the compiled
  // shaders, which are the point of keeping it): the uniforms the scene
  // writes, the trail mask, and both layers' visibility.
  const fresh = () => {
    uniforms.uDraw.value = 0;
    uniforms.uScan.value = -1;
    uniforms.uTrail.value = mask;
    uniforms.uStage.value.set(0, 0, 1, 1);
    uniforms.uInk.value.set(90 / 255, 107 / 255, 130 / 255);
    uniforms.uElectric.value.set(37 / 255, 99 / 255, 235 / 255);
    root.position.set(0, 0, 0);
    root.rotation.set(0, 0, 0);
    fade(1);
    showBase(true);
    showGame(trail);
  };
  const reuse = (next) => {
    ask = next;
    fresh();
  };

  const dispose = () => {
    attached?.dispose();
    attached = null;
    disposed = true;
    for (const g of Object.values(parts)) g.dispose();
    for (const d of disposables) d.dispose();
    envRT?.dispose();
    // Our own mask, whatever uTrail holds now: a swapped-in trail texture
    // belongs to whoever swapped it in.
    mask.dispose();
  };

  return { root, uniforms, bounds: box, showGame, showBase, prewarm, dispose, reuse, trail, fade, env, attach, attached: () => attached };
}

// The build outlives the hero (perf round 3): returning to Home rebuilt it,
// rebaking the light and recompiling the in-game shaders (a 72 ms stall at
// 4× CPU, 223 ms on a mid-range phone, about a second after the page came
// back). HeadsetScene parks its build on unmount and takes it back on the
// next mount, so only the first visit builds and warms it.
// One build is kept at most, for the renderer it was built on (the Stage's
// one canvas, which outlives page changes) and from the same model. It's
// disposed when that context is lost (the Stage drops to "lite" and
// unmounts; R3F loses the context of a renderer it releases), when a
// different build is parked, or if the context is already lost at parking.
let parked = null;

function unpark() {
  const p = parked;
  parked = null;
  p?.off();
  return p;
}

// The kept build if it fits this scene (back to its just-built state), else
// a new one.
export function takeHeadset(source, gl, { invalidate, trail = false }) {
  const p = unpark();
  if (p && p.gl === gl && p.source === source && p.build.trail === trail && !gl.getContext().isContextLost()) {
    p.build.reuse(invalidate);
    return p.build;
  }
  p?.build.dispose();
  return buildHeadset(source, gl, { invalidate, trail });
}

// Keeps `build` for the next takeHeadset (any build kept before is freed).
export function parkHeadset(build, source, gl) {
  unpark()?.build.dispose();
  if (gl.getContext().isContextLost()) return build.dispose();
  const canvas = gl.domElement;
  const onLost = () => {
    if (parked?.build === build) unpark();
    build.dispose();
  };
  canvas.addEventListener("webglcontextlost", onLost);
  parked = { build, source, gl, off: () => canvas.removeEventListener("webglcontextlost", onLost) };
}
