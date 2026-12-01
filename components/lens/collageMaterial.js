import { Group, Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector3 } from "three";
import { HALFTONE, levelBounds } from "@/lib/halftone";
import { COLLAGE } from "@/lib/collage";
import { tokenRgb } from "../work/arcMaterial";

// The Lens strip's frames (revisions R7: a row on a shallow curve), built
// for components/lens/CollageScene.jsx. Pure three.js, no React.
//
// Each frame is one plane, drawn like the DOM strip's tiles: an ivory mat with a
// hairline rule round it and the photo inside. One unit geometry for all of
// them, one material each (their uniforms differ).
//
// The photo develops from a halftone dot screen as it slides in toward the
// centre: the DOM tiles' develop (lib/halftone.js, drawn there on a 2D canvas
// by components/lens/useDevelop.js) moved into the shader. The same dot size by
// tone, the same auto-levels per photo, the same electric dots on the page
// colour that grow and fade while the photo fades in over them (developMix).
// The dot cells are in the photo's own space, so the print stays registered
// with it as it grows; the cell count matches the tiles' 7 px cells at the
// size the frames are drawn where the print shows.
//
// Focus: frames toward the edges blend in a pre-blurred copy of the photo (a
// tiny downscale, magnified smoothly) by focusMix, and their dots soften with
// it.
// No depth-of-field pass.
//
// Colours are the theme's tokens, read by the scene where the section is and
// passed as sRGB 0..1; the shaders write sRGB straight out (as the arc
// shelf's and the headset's do), so a token here matches the DOM's. The photo
// textures are sampled as stored, for the same reason.
//
// Uniforms the scene writes each frame:
//   uDots, uPhoto, uGrow  developMix(t) for the frame's develop;
//   uFocus   0..1, focusMix: the blurred copy's share;
//   uTrace   0..1, the hover/focus outline traced clockwise from the top-left;
//   uFade    0..1, the photo fading in over the plain mat once loaded;
//   uAlpha   0..1, the whole frame fading out as it turns away (turnFade).
// Per frame: uMap, uBlur, uLevels (the auto-levels' low and high), uHasMap.
// Shared tokens: uIvory (the mat and the print's field), uMist (the photo's
// place until it loads), uRule, uElectric, uDark (a dark page: the print is a
// positive, so bright areas take the big dots).

// Dot cells across the photo: the tiles' 7 px cells on a frame about 280 px
// wide (one coming in from the right on a desktop screen), where the print
// is at its clearest.
const CELLS = Math.round(280 / HALFTONE.CELL);
// The outline's width and the hairline's, in px.
const LINE_PX = 2;
const RULE_PX = 1;

const VERT = /* glsl */ `
uniform vec2 uFrame;
varying vec2 vP;
void main() {
  vP = position.xy * uFrame;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 0.0, 1.0);
}
`;

const FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform sampler2D uBlur;
uniform float uHasMap;
uniform float uFade;
uniform float uAlpha;
uniform vec2 uLevels;
uniform vec2 uFrame;
uniform float uMat;
uniform float uCells;
uniform float uDots;
uniform float uPhoto;
uniform float uGrow;
uniform float uFocus;
uniform float uTrace;
uniform float uDark;
uniform vec3 uIvory;
uniform vec3 uMist;
uniform vec3 uRule;
uniform vec3 uElectric;
varying vec2 vP;

float sdBox(vec2 p, vec2 b) {
  vec2 q = abs(p) - b;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
}

// The photo window's uv (0..1) to the 3:4 photo's, cropped to cover.
vec2 cover(vec2 uv, float winAspect) {
  float img = 0.75;
  if (winAspect > img) uv.y = (uv.y - 0.5) * (img / winAspect) + 0.5;
  else uv.x = (uv.x - 0.5) * (winAspect / img) + 0.5;
  return uv;
}

void main() {
  float px = max(length(fwidth(vP)), 1e-5) * 0.7071; // one screen px, in units
  float d = sdBox(vP, 0.5 * uFrame);
  float body = 1.0 - smoothstep(-0.5 * px, 0.5 * px, d);
  if (body <= 0.002) discard;

  vec2 inner = 0.5 * uFrame - vec2(uMat);
  float inPhoto = 1.0 - smoothstep(-0.5 * px, 0.5 * px, sdBox(vP, inner));
  vec2 uv = vP / (2.0 * inner) + 0.5;
  float winAspect = inner.x / inner.y;

  vec3 photo = uMist;
  if (uHasMap > 0.5) {
    vec2 tuv = cover(uv, winAspect);
    vec3 sharp = texture2D(uMap, tuv).rgb;
    vec3 soft = texture2D(uBlur, tuv).rgb;
    vec3 shot = mix(sharp, soft, uFocus);

    // The print: one dot per cell, sized by the tone at the cell's centre.
    vec2 grid = vec2(uCells, floor(uCells / winAspect + 0.5));
    vec2 cellUv = (floor(uv * grid) + 0.5) / grid;
    float lum = dot(texture2D(uBlur, cover(cellUv, winAspect)).rgb, vec3(0.2126, 0.7152, 0.0722));
    lum = clamp((lum - uLevels.x) / max(uLevels.y - uLevels.x, 1e-3), 0.0, 1.0);
    float tone = uDark > 0.5 ? 1.0 - lum : lum;
    // In cell units: the cells are near square, so the smaller side measures.
    vec2 cell = (2.0 * inner) / grid;
    float unit = min(cell.x, cell.y);
    float r = pow(1.0 - tone, 0.8) * 0.45 * uGrow;
    float dist = length((fract(uv * grid) - 0.5) * cell) / unit;
    float edge = px / unit + 0.18 * uFocus; // softer with the focus
    float dotIn = (1.0 - smoothstep(r - edge, r + edge, dist)) * step(0.035, r);
    vec3 print = mix(uIvory, uElectric, dotIn * uDots);

    photo = mix(uMist, mix(print, shot, uPhoto), uFade);
  }

  vec3 col = mix(uIvory, photo, inPhoto);
  // The hairline rule just inside the edge, as the DOM tiles' border.
  float rule = 1.0 - smoothstep(${RULE_PX.toFixed(1)} * px - 0.5 * px, ${RULE_PX.toFixed(1)} * px + 0.5 * px, -d);
  col = mix(col, uRule, rule);

  // The outline: a band along the edge, traced clockwise from the top-left
  // corner as uTrace runs 0 to 1.
  // Skipped whole (a uniform branch) while no outline is showing.
  if (uTrace > 0.0) {
    float band = 1.0 - smoothstep(${LINE_PX.toFixed(1)} * px - 0.5 * px, ${LINE_PX.toFixed(1)} * px + 0.5 * px, -d);
    float a0 = atan(uFrame.y, -uFrame.x);
    float t = fract((a0 - atan(vP.y, vP.x)) / 6.2831853);
    float traced = uTrace >= 1.0 ? 1.0 : (1.0 - smoothstep(uTrace - 0.004, uTrace, t)) * step(0.0001, uTrace);
    col = mix(col, uElectric, band * traced);
  }

  gl_FragColor = vec4(col, body * uAlpha);
}
`;

// The frames for a layout (lib/collage.js → curveLayout). Returns the group,
// the meshes (in layout order), setMaps(i, map, blur, levels), setTokens(css)
// and dispose(), which frees the geometry and the materials (textures are the
// loader's to free: the scene disposes the ones it loaded).
export function buildFrames(layout) {
  const geometry = new PlaneGeometry(1, 1);
  const tokens = {
    uIvory: { value: new Vector3(0.965, 0.965, 0.945) },
    uMist: { value: new Vector3(0.933, 0.957, 0.992) },
    uRule: { value: new Vector3(0.851, 0.871, 0.902) },
    uElectric: { value: new Vector3(0.145, 0.388, 0.922) },
    uDark: { value: 0 },
  };
  const group = new Group();
  const meshes = layout.map((f) => {
    const material = new ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true, // the antialiased edge
      depthWrite: false, // drawn back to front (three sorts transparent meshes)
      uniforms: {
        ...tokens, // shared objects: one write recolours every frame
        uFrame: { value: new Vector2(f.w, f.w * COLLAGE.aspect) },
        uMat: { value: COLLAGE.mat * f.w },
        uCells: { value: CELLS },
        uMap: { value: null },
        uBlur: { value: null },
        uHasMap: { value: 0 },
        uLevels: { value: new Vector2(0, 1) },
        uFade: { value: 0 },
        uAlpha: { value: 1 },
        uDots: { value: 1 },
        uPhoto: { value: 0 },
        uGrow: { value: 1 },
        uFocus: { value: 0 },
        uTrace: { value: 0 },
      },
    });
    const mesh = new Mesh(geometry, material);
    mesh.position.set(f.x, f.y, f.z); // then posed each frame by the scene
    mesh.rotation.set(0, f.rotY, 0);
    mesh.frustumCulled = false; // the vertex shader sizes it: its box is the unit plane
    group.add(mesh);
    return mesh;
  });
  return {
    group,
    meshes,
    setMaps(i, map, blur, levels) {
      const u = meshes[i]?.material.uniforms;
      if (!u) return;
      u.uMap.value = map;
      u.uBlur.value = blur;
      u.uLevels.value.set(levels[0], levels[1]);
      u.uHasMap.value = map && blur ? 1 : 0;
    },
    // Reads the tokens off a computed style (the section's).
    setTokens(css) {
      const ivory = tokenRgb(css.getPropertyValue("--c-ivory"));
      tokens.uIvory.value.copy(ivory);
      tokens.uMist.value.copy(tokenRgb(css.getPropertyValue("--c-mist")));
      tokens.uRule.value.copy(tokenRgb(css.getPropertyValue("--c-rule")));
      tokens.uElectric.value.copy(tokenRgb(css.getPropertyValue("--c-electric")));
      tokens.uDark.value = ivory.x < 0.5 ? 1 : 0;
    },
    dispose() {
      geometry.dispose();
      for (const m of meshes) m.material.dispose();
    },
  };
}

// The auto-levels' range for a photo (lib/halftone.js → levels): its 2nd and
// 98th luminance percentiles, from a small RGBA pixel array. A flat photo
// gets the full range.
export function levelRange(rgba) {
  const n = rgba.length >> 2;
  const lum = new Float32Array(n);
  for (let i = 0; i < n; i++) lum[i] = (0.2126 * rgba[i * 4] + 0.7152 * rgba[i * 4 + 1] + 0.0722 * rgba[i * 4 + 2]) / 255;
  lum.sort();
  const lo = lum[Math.floor(0.02 * (n - 1))];
  const hi = lum[Math.ceil(0.98 * (n - 1))];
  return hi - lo < 1e-3 ? [0, 1] : [lo, hi];
}
