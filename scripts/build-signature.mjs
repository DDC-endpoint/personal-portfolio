// The hero's designed signature (revisions 2026-12-01 § 3 → Exit): the word
// "Damian" and a long rising underline, drawn in electric blue over the About
// card as the hero exits. It is set in a typeface, never traced from a real
// signature.
//
// The typeface is EMS Allure, Sheldon B. Michaels' single-stroke version of
// Allura (Rob Leuschke, TypeSETit), both under the SIL Open Font License 1.1
// (CREDITS.md). A single-stroke font gives each letter as the pen's own
// centre line, in the order a pen writes it, so the signature can draw as
// real strokes (stroke-dash), crisp at any size, where an outline font only
// gives filled shapes.
//
// Its glyphs are polylines. Each stroke is split at its sharp turns (the
// cusps at the tops of m, n and i) and the runs between are smoothed into
// cubic curves (centripetal Catmull-Rom), so the pen line is round where the
// letter is round and sharp where it turns. The "a" is written bowl first,
// the way a pen writes it (the font stores it from its exit stroke); the i's
// dot comes last, after the underline, as a signer would.
//
// Writes:
//   public/hero/signature.svg  the signature on its own (electric, light theme).
//                              A reference/source file: the site does not load it;
//   lib/signature.js           the same strokes as data, for
//                              components/hero/Signature.jsx (each stroke's
//                              path and length, in drawing order).
//
// Usage: node scripts/build-signature.mjs [path to EMSAllure.svg]
// With no path, the font is fetched from the commit pinned below.
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

export const FONT_URL =
  "https://gitlab.com/oskay/svg-fonts/-/raw/8c71f2d9e1a5292047bb88e5595a766241b82cc6/fonts/EMS/EMSAllure.svg";
const WORD = "Damian";
// Extra space after each letter, in font units (1000 to the em): the
// script's own spacing, opened a touch so the letters read at card size.
const TRACK = { D: -40, a: 60, m: 50, i: 60, a2: 60, n: 0 };
// The pen's width, in font units.
export const STROKE = 34;
const ELECTRIC = "#2563EB";

const root = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));

async function loadFont(path) {
  if (path) return readFile(path, "utf8");
  const res = await fetch(FONT_URL);
  if (!res.ok) throw new Error(`font fetch failed: ${res.status}`);
  return res.text();
}

const unescape = (s) => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&quot;/g, '"').replace(/&amp;/g, "&");

function parseGlyphs(svg) {
  const glyphs = new Map();
  for (const m of svg.matchAll(/<glyph\b([^>]*)\/>/g)) {
    const attr = (n) => m[1].match(new RegExp(`\\b${n}="([^"]*)"`))?.[1];
    const ch = attr("unicode");
    if (ch === undefined) continue;
    glyphs.set(unescape(ch), { adv: Number(attr("horiz-adv-x") ?? 378), d: attr("d") ?? "" });
  }
  return glyphs;
}

// "M x y L x y ... M ..." → [[[x, y], ...], ...], one polyline per M.
function polylines(d) {
  const lines = [];
  const tokens = d.trim().split(/\s+/);
  for (let i = 0; i < tokens.length; ) {
    const t = tokens[i];
    if (t === "M") lines.push([]);
    if (t === "M" || t === "L") {
      lines.at(-1).push([Number(tokens[i + 1]), Number(tokens[i + 2])]);
      i += 3;
    } else i++;
  }
  return lines.filter((l) => l.length > 1);
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const len = (v) => Math.hypot(v[0], v[1]);

// Splits a polyline at its sharp turns (more than `deg` degrees).
function splitAtCorners(pts, deg = 100) {
  const runs = [[pts[0]]];
  for (let i = 1; i < pts.length; i++) {
    runs.at(-1).push(pts[i]);
    if (i < pts.length - 1) {
      const a = sub(pts[i], pts[i - 1]), b = sub(pts[i + 1], pts[i]);
      const cos = (a[0] * b[0] + a[1] * b[1]) / (len(a) * len(b) || 1);
      if (Math.acos(Math.max(-1, Math.min(1, cos))) * (180 / Math.PI) > deg) runs.push([pts[i]]);
    }
  }
  return runs;
}

// A run as cubic Béziers through its points (centripetal Catmull-Rom; the
// ends are extended by reflection so the curve leaves them straight).
function smooth(run) {
  if (run.length === 2) return [[run[0], run[0], run[1], run[1]]];
  // Each end extended by its own reflection (2a - b).
  const p = [sub(run[0], sub(run[1], run[0])), ...run, sub(run.at(-1), sub(run.at(-2), run.at(-1)))];
  const segs = [];
  for (let i = 1; i < p.length - 2; i++) {
    const [p0, p1, p2, p3] = [p[i - 1], p[i], p[i + 1], p[i + 2]];
    const d1 = Math.sqrt(len(sub(p1, p0))) || 1e-6, d2 = Math.sqrt(len(sub(p2, p1))) || 1e-6, d3 = Math.sqrt(len(sub(p3, p2))) || 1e-6;
    // Tangents at p1 and p2 (Barry–Goldman, centripetal), as Bézier handles.
    const t1 = p0.map((_, k) => ((p1[k] - p0[k]) / d1 - (p2[k] - p0[k]) / (d1 + d2) + (p2[k] - p1[k]) / d2) * d2);
    const t2 = p0.map((_, k) => ((p2[k] - p1[k]) / d2 - (p3[k] - p1[k]) / (d2 + d3) + (p3[k] - p2[k]) / d3) * d2);
    segs.push([p1, [p1[0] + t1[0] / 3, p1[1] + t1[1] / 3], [p2[0] - t2[0] / 3, p2[1] - t2[1] / 3], p2]);
  }
  return segs;
}

const bez = ([a, b, c, d], t) => {
  const u = 1 - t;
  return [0, 1].map((k) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]);
};
const segLength = (s) => {
  let n = 0, prev = s[0];
  for (let i = 1; i <= 24; i++) {
    const q = bez(s, i / 24);
    n += len(sub(q, prev));
    prev = q;
  }
  return n;
};

const f = (v) => String(Math.round(v * 10) / 10);
const pathD = (segs) => `M${f(segs[0][0][0])} ${f(segs[0][0][1])}` + segs.map(([, b, c, d]) => `C${f(b[0])} ${f(b[1])} ${f(c[0])} ${f(c[1])} ${f(d[0])} ${f(d[1])}`).join("");

// Every stroke of the word, in page coordinates (y down), in writing order.
function setWord(glyphs) {
  const strokes = [];
  const dots = [];
  let x = 0;
  const counts = {};
  for (const ch of WORD) {
    const g = glyphs.get(ch);
    if (!g) throw new Error(`no glyph for ${ch}`);
    counts[ch] = (counts[ch] ?? 0) + 1;
    const lines = polylines(g.d).map((l) => l.map(([px, py]) => [px + x, -py]));
    for (const l of lines) {
      // The font writes "a" from its exit stroke backwards: write it bowl first.
      if (ch === "a") l.reverse();
      // A short last stroke well above the x-height is the i's dot.
      const isDot = ch === "i" && l.length === 2 && Math.min(...l.map((p) => p[1])) < -400;
      (isDot ? dots : strokes).push(l);
    }
    const key = ch === "a" && counts.a > 1 ? "a2" : ch;
    x += g.adv + (TRACK[key] ?? 0);
  }
  return { strokes, dots, width: x };
}

// The underline: one long stroke, its own pen line, from under the D's foot
// along under the word, rising past the n's end. A smooth curve through set
// points, not from anyone's hand.
function flourish(width) {
  return smooth([
    [20, 120],
    [700, 190],
    [1700, 200],
    [2600, 165],
    [3300, 95],
    [width + 120, -30],
    [width + 360, -240],
  ]);
}

export function build(svgFont) {
  const glyphs = parseGlyphs(svgFont);
  const { strokes, dots, width } = setWord(glyphs);
  const curves = strokes.map((l) => splitAtCorners(l).flatMap(smooth));
  curves.push(flourish(width));
  for (const d of dots) curves.push(smooth(d));
  // The box, from sampled points, padded by the pen.
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const segs of curves)
    for (const s of segs)
      for (let i = 0; i <= 16; i++) {
        const [px, py] = bez(s, i / 16);
        x0 = Math.min(x0, px), y0 = Math.min(y0, py), x1 = Math.max(x1, px), y1 = Math.max(y1, py);
      }
  const pad = STROKE;
  x0 = Math.floor(x0 - pad), y0 = Math.floor(y0 - pad), x1 = Math.ceil(x1 + pad), y1 = Math.ceil(y1 + pad);
  const shift = (segs) => segs.map((s) => s.map(([px, py]) => [px - x0, py - y0]));
  const out = curves.map((segs) => {
    const moved = shift(segs);
    return { d: pathD(moved), len: Math.round(moved.reduce((n, s) => n + segLength(s), 0)) };
  });
  return { viewBox: [0, 0, x1 - x0, y1 - y0], stroke: STROKE, strokes: out };
}

export function toSvg(sig, colour = ELECTRIC) {
  const [, , w, h] = sig.viewBox;
  const paths = sig.strokes.map((s) => `  <path d="${s.d}"/>`).join("\n");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w / 10}" height="${h / 10}">
  <title>Damian</title>
  <desc>A designed signature set in EMS Allure (SIL Open Font License 1.1): see CREDITS.md. Reference/source file only, not loaded by the site (the page draws lib/signature.js). Generated by scripts/build-signature.mjs.</desc>
  <g fill="none" stroke="${colour}" stroke-width="${sig.stroke}" stroke-linecap="round" stroke-linejoin="round">
${paths}
  </g>
</svg>
`;
}

const NL = String.fromCharCode(10);

export function toModule(sig) {
  const strokes = sig.strokes.map((s) => `    { len: ${s.len}, d: ${JSON.stringify(s.d)} },`).join(NL);
  return `// Generated by scripts/build-signature.mjs: don't edit by hand.
// The designed signature (EMS Allure, SIL OFL 1.1: CREDITS.md) as strokes in
// drawing order: each one's length and path, in viewBox units.
export const SIGNATURE = {
  viewBox: [${sig.viewBox.join(", ")}],
  stroke: ${sig.stroke},
  strokes: [
${strokes}
  ],
};
`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const sig = build(await loadFont(process.argv[2]));
  await writeFile(root("public/hero/signature.svg"), toSvg(sig));
  await writeFile(root("lib/signature.js"), toModule(sig));
  console.log(`signature: ${sig.strokes.length} strokes, viewBox ${sig.viewBox.join(" ")}`);
}
