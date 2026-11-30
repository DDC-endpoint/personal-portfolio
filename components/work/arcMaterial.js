import { Group, Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector3 } from "three";

// The arc shelf's cards (docs/v5/design.md § 6.3), built for
// components/work/ArcScene.jsx. Pure three.js, no React.
//
// Each card is one plane, a little larger than the card itself: the margin
// holds the hover outline, which is drawn in the material, outside the card's
// rounded edge (no DOM over the canvas). One geometry for all of them, one
// material each (their uniforms differ).
//
// Colours are the theme's tokens, read by the scene where the section is (a
// navy chapter remaps them) and passed as sRGB 0..1; the shaders write sRGB
// straight out, like the hero headset's, so a token here matches the same
// token in the DOM. A screenshot texture is sampled as stored (no colour
// space conversion) for the same reason.
//
// Uniforms the scene writes each frame:
//   uBend    the vertex curve, bendFor(velocity) (lib/arc.js): the card bows
//            back at its sides (or forward, moving the other way);
//   uLight   0..1, the centre card's light (full brightness and a soft sheen;
//            the others sit a little dimmer);
//   uFogAmt  0..1, how far the card has faded into the backdrop with its angle;
//   uTrace   0..1, the hover outline traced clockwise from the top-left corner;
//   uFade    0..1, the screenshot fading in over the placeholder once loaded.
// Per card: uMap and uHasMap (until it loads, the card is a plain token plane,
// never a hole), uEnd (the end card: an empty window with an electric plus).
// Shared tokens: uBase (paper), uRule, uElectric, uFog (the backdrop: ivory,
// which a navy chapter remaps to navy).

// The card's size in scene units: 16:10, as the 1440×900 screenshots.
export const CARD = { w: 2, h: 1.25, radius: 0.045, margin: 0.09, segX: 32 };
// The outline: its gap from the card's edge and its width, in scene units.
const OUTLINE = { gap: 0.032, width: 0.014 };

const VERT = /* glsl */ `
uniform float uBend;
uniform vec2 uSize;
varying vec2 vP;
void main() {
  vP = position.xy;
  vec3 p = position;
  float xn = p.x / (0.5 * uSize.x);
  p.z -= uBend * xn * xn * 0.5 * uSize.x;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

const FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uHasMap;
uniform float uFade;
uniform float uEnd;
uniform vec3 uBase;
uniform vec3 uRule;
uniform vec3 uElectric;
uniform vec3 uFog;
uniform float uFogAmt;
uniform float uLight;
uniform float uTrace;
uniform vec2 uCard;
uniform float uRadius;
varying vec2 vP;

float sdRound(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

void main() {
  float aa = max(length(fwidth(vP)), 1e-4);
  float d = sdRound(vP, 0.5 * uCard, uRadius);
  float body = 1.0 - smoothstep(-aa, aa, d);
  vec2 uv = vP / uCard + 0.5;

  vec3 col = uBase;
  if (uEnd > 0.5) {
    // The end card: an empty window. A chrome bar along the top and an
    // electric plus in the middle.
    vec3 bar = mix(uBase, uRule, 0.55);
    col = mix(col, bar, smoothstep(0.915 - aa, 0.915 + aa, uv.y));
    vec2 c = vP;
    float arm = 0.15, th = 0.016;
    float h = (1.0 - smoothstep(arm - aa, arm + aa, abs(c.x))) * (1.0 - smoothstep(th - aa, th + aa, abs(c.y)));
    float v = (1.0 - smoothstep(arm - aa, arm + aa, abs(c.y))) * (1.0 - smoothstep(th - aa, th + aa, abs(c.x)));
    col = mix(col, uElectric, max(h, v));
  } else if (uHasMap > 0.5) {
    col = mix(col, texture2D(uMap, uv).rgb, uFade);
  }
  // A hairline rule just inside the edge, as the DOM cards' border.
  float rule = 1.0 - smoothstep(0.0, 1.5 * aa, abs(d + 1.5 * aa));
  col = mix(col, uRule, 0.85 * rule);
  // The light: the centre card at full strength with a soft sheen from the
  // top left; the others a little dimmer, fading into the backdrop.
  float sheen = 0.07 * uLight * (1.0 - smoothstep(0.0, 1.1, length((uv - vec2(0.22, 0.88)) * vec2(1.4, 1.0))));
  col = col * mix(0.74, 1.0, uLight) + sheen;
  col = mix(col, uFog, uFogAmt);

  // The outline: a ring outside the edge, traced clockwise from the top-left
  // corner as uTrace runs 0 to 1.
  float ring = 1.0 - smoothstep(0.5 * ${OUTLINE.width.toFixed(4)} - aa, 0.5 * ${OUTLINE.width.toFixed(4)} + aa, abs(d - ${(OUTLINE.gap + OUTLINE.width / 2).toFixed(4)}));
  float a0 = atan(uCard.y, -uCard.x);
  float t = fract((a0 - atan(vP.y, vP.x)) / 6.2831853);
  float traced = uTrace >= 1.0 ? 1.0 : (1.0 - smoothstep(uTrace - 0.004, uTrace, t)) * step(0.0001, uTrace);
  float line = ring * traced;

  float alpha = max(body, line);
  if (alpha <= 0.002) discard;
  gl_FragColor = vec4(mix(uElectric, col, body / alpha), alpha);
}
`;

// A theme colour token ("37 99 235") as sRGB 0..1.
export const tokenRgb = (value) => {
  const [r, g, b] = String(value).trim().split(/[\s,]+/).map(Number);
  return new Vector3((r || 0) / 255, (g || 0) / 255, (b || 0) / 255);
};

// The cards for `count` slots; `ends[i]` marks the end card. Returns the
// group, the meshes (in order), setMap(i, texture), setTokens(css) and
// dispose(), which frees the geometry and the materials (textures are the
// loader's to free: the scene disposes the ones it loaded).
export function buildCards(count, ends = []) {
  const size = new Vector2(CARD.w + 2 * CARD.margin, CARD.h + 2 * CARD.margin);
  const geometry = new PlaneGeometry(size.x, size.y, CARD.segX, 1);
  const tokens = {
    uBase: { value: new Vector3(0.07, 0.15, 0.27) },
    uRule: { value: new Vector3(0.16, 0.25, 0.39) },
    uElectric: { value: new Vector3(0.23, 0.51, 0.96) },
    uFog: { value: new Vector3(0.04, 0.12, 0.23) },
  };
  const group = new Group();
  const meshes = [];
  for (let i = 0; i < count; i++) {
    const material = new ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      uniforms: {
        ...tokens, // shared objects: one write recolours every card
        uSize: { value: size },
        uCard: { value: new Vector2(CARD.w, CARD.h) },
        uRadius: { value: CARD.radius },
        uMap: { value: null },
        uHasMap: { value: 0 },
        uFade: { value: 0 },
        uEnd: { value: ends[i] ? 1 : 0 },
        uBend: { value: 0 },
        uLight: { value: 0 },
        uFogAmt: { value: 0 },
        uTrace: { value: 0 },
      },
    });
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false; // the vertex curve moves it past its box
    meshes.push(mesh);
    group.add(mesh);
  }
  return {
    group,
    meshes,
    setMap(i, texture) {
      const u = meshes[i]?.material.uniforms;
      if (!u) return;
      u.uMap.value = texture;
      u.uHasMap.value = texture ? 1 : 0;
    },
    // Reads the tokens off a computed style (the section's).
    setTokens(css) {
      tokens.uBase.value.copy(tokenRgb(css.getPropertyValue("--c-paper")));
      tokens.uRule.value.copy(tokenRgb(css.getPropertyValue("--c-rule")));
      tokens.uElectric.value.copy(tokenRgb(css.getPropertyValue("--c-electric")));
      tokens.uFog.value.copy(tokenRgb(css.getPropertyValue("--c-ivory")));
    },
    dispose() {
      geometry.dispose();
      for (const m of meshes) m.material.dispose();
    },
  };
}
