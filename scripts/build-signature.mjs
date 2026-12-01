// The hero's designed signature (revisions round 2 § 2): "DDC" as one quick,
// thin monoline pen line leaning right, with a long, straight, slightly rising
// underline drawn last, in electric blue over the About card. It is set in a
// typeface and shaped from a written concept, never traced from a real
// signature.
//
// The typeface is EMS Allure, Sheldon B. Michaels' single-stroke version of
// Allura (Rob Leuschke, TypeSETit), both under the SIL Open Font License 1.1
// (CREDITS.md). A single-stroke font gives each letter as the pen's own
// centre line, in the order a pen writes it, so the signature can draw as
// real strokes (stroke-dash), crisp at any size, where an outline font only
// gives filled shapes.
//
// The font's glyphs are reshaped toward the concept, by rule:
//   - the first D is tall: scaled up, its stem stretched up to its bowl's top
//     and its foot dropped below the baseline, and a small hooked curl leads
//     the pen into the stem's top;
//   - "DC" follows compressed and fast: both letters narrowed and shortened,
//     set tight, and written as one run (the small D's last point runs on, in
//     a shallow arch over its top, into the C's), so they read as a quick
//     wave after the tall D. The pen lifts only after the tall D (deliberate:
//     joining the two would cross the D's bowl);
//   - the font's hard slant is stood up to a slight lean right;
//   - the underline is one straight line, rising gently, from low at the left
//     through the first D's foot to well past the end of the word.
// Each letter's polyline is split at its sharp turns (the cusps) and the runs
// between are smoothed into cubic curves (centripetal Catmull-Rom), so the
// line is round where the letter is round and sharp where it turns. Each run
// is one stroke, starting where the last one ended (within a letter, and from
// the small D into the C), and the underline comes last.
//
// Writes:
//   public/hero/signature.svg  the signature on its own (electric, light theme).
//                              A reference/source file: the site does not load it;
//   lib/signature.js           the same strokes as data, for
//                              components/hero/Signature.jsx (each stroke's
//                              part, path and length, in drawing order, and the
//                              baseline's y).
//
// Usage: node scripts/build-signature.mjs [path to EMSAllure.svg]
// With no path, the font is fetched from the commit pinned below.
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

export const FONT_URL =
  "https://gitlab.com/oskay/svg-fonts/-/raw/8c71f2d9e1a5292047bb88e5595a766241b82cc6/fonts/EMS/EMSAllure.svg";
// The pen's width, in font units (1000 to the em).
export const STROKE = 34;
const ELECTRIC = "#2563EB";

// The two Ds (font units, y up, baseline 0), reshaped from the glyph: its
// stem runs from the glyph's first point to the cusp where the foot's small
// loop turns into the bowl. stemTop: the stem's top, stretched up to the
// bowl's (the glyph's stem starts at 554, under its bowl's top at 706). foot:
// the foot, stretched down (the glyph's is at -44). end: the glyph's last
// points dropped, so the top arc stops at the stem rather than curling back
// inside. hook: a curl in front of the stem's top, relative to that top.
// Then each letter's scale (x, y) and the gap after the letter before it
// (font units, after scaling; negative pulls it in).
//
// The first D is tall: scaled up whole, its foot dropped below the baseline,
// and a small hooked curl leads into its top (the pen starts a little right
// of and below the top, climbs, turns over to the left and falls into the
// stem).
const D1 = {
  stemTop: 760,
  foot: -260,
  end: 5,
  hook: [[60, -70], [95, 0], [70, 60], [10, 75], [-25, 40]],
  sx: 1.25,
  sy: 1.25,
};
// "DC" runs compressed and fast: both narrowed and shortened, set tight. The
// small D closes its bowl at the stem, and the pen runs straight on, back
// across its top in a shallow arch (bow: how high it rises, font units), into
// the C's top; the C drops its inner curl (trim) and starts at its top.
const D2 = { stemTop: 740, end: 5, sx: 0.58, sy: 0.68, gap: -80, bow: 30 };
const C = { trim: 4, sx: 0.52, sy: 0.68, gap: 40 };
// The lean: x += LEAN * y. EMS Allure leans hard; this stands it up to a
// slight lean right.
const LEAN = -0.18;
// The underline: its rise (degrees), how far it starts left of the word, and
// how far past the word it runs, as a share of the word's width.
const UNDERLINE = { deg: 6, before: 140, past: 0.42 };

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

// A glyph that is one pen line (D and C are), as its points.
function line(glyphs, ch) {
  const g = glyphs.get(ch);
  if (!g) throw new Error(`no glyph for ${ch}`);
  const lines = polylines(g.d);
  if (lines.length !== 1) throw new Error(`${ch} is not one stroke`);
  return lines[0];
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

// A D reshaped (font units, y up; see D1): its stem stretched about the
// cusp, up to stemTop and down to foot, with the hook in front of its top.
function shapeD(pts, { stemTop, foot, end, hook = [] }) {
  pts = pts.slice(0, pts.length - end);
  // The cusp: the foot's loop climbs to it, then the bowl turns down and away.
  const cusp = pts.findIndex((p, i) => i > 0 && i < pts.length - 1 && p[1] > pts[i - 1][1] && p[1] > pts[i + 1][1]);
  const cy = pts[cusp][1];
  const top = pts[0][1];
  const low = Math.min(...pts.slice(0, cusp).map((p) => p[1]));
  const stem = pts.slice(0, cusp + 1).map(([x, y]) => [x, y >= cy ? cy + ((y - cy) * (stemTop - cy)) / (top - cy) : cy + ((y - cy) * (cy - (foot ?? low))) / (cy - low)]);
  const [tx, ty] = stem[0];
  return [...hook.map(([dx, dy]) => [tx + dx, ty + dy]), ...stem, ...pts.slice(cusp + 1)];
}

// The word's letters as pen lines, in page coordinates (y down): the tall D,
// then "DC" as one run (the D's last point runs on into the C's first).
function setWord(glyphs) {
  const d = line(glyphs, "D");
  const place = (pts, x, { sx, sy }) => pts.map(([px, py]) => [x + px * sx, py * sy]);
  const d1 = place(shapeD(d, D1), 0, D1);
  let x = glyphs.get("D").adv * D1.sx + D2.gap;
  const d2 = place(shapeD(d, D2), x, D2);
  x += glyphs.get("D").adv * D2.sx + C.gap;
  const c = place(line(glyphs, "C").slice(C.trim), x, C);
  // The connector's midpoint, raised by `bow`.
  const arch = (a, b, bow) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + bow];
  const page = (pts) => pts.map(([px, py]) => [px + LEAN * py, -py]);
  return [
    { part: "D1", pts: page(d1) },
    { part: "D2", pts: page([...d2, arch(d2.at(-1), c[0], D2.bow), c[0]]) },
    { part: "C", pts: page(c) },
  ];
}

// Every point along a set of cubic segments.
const sample = (segs, n = 16) => segs.flatMap((s) => Array.from({ length: n + 1 }, (_, i) => bez(s, i / n)));

// The underline (page coordinates): one straight segment, rising `deg`, from
// left of the word through the first D's foot (its lowest point) to well past
// the word's end.
function underline(curves) {
  const pts = curves.flatMap((c) => sample(c.segs));
  const first = curves.filter((c) => c.part === "D1").flatMap((c) => sample(c.segs));
  const foot = first.reduce((a, p) => (p[1] > a[1] ? p : a));
  const x0 = Math.min(...pts.map((p) => p[0])), x1 = Math.max(...pts.map((p) => p[0]));
  const slope = Math.tan((UNDERLINE.deg * Math.PI) / 180);
  const at = (x) => [x, foot[1] - slope * (x - foot[0])];
  const a = at(x0 - UNDERLINE.before), b = at(x1 + UNDERLINE.past * (x1 - x0));
  return [[a, a, b, b]];
}

export function build(svgFont) {
  const glyphs = parseGlyphs(svgFont);
  const curves = setWord(glyphs).flatMap(({ part, pts }) => splitAtCorners(pts).map((run) => ({ part, segs: smooth(run) })));
  curves.push({ part: "underline", segs: underline(curves) });
  // The box, from sampled points, padded by the pen.
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [px, py] of curves.flatMap((c) => sample(c.segs))) {
    x0 = Math.min(x0, px), y0 = Math.min(y0, py), x1 = Math.max(x1, px), y1 = Math.max(y1, py);
  }
  const pad = STROKE;
  x0 = Math.floor(x0 - pad), y0 = Math.floor(y0 - pad), x1 = Math.ceil(x1 + pad), y1 = Math.ceil(y1 + pad);
  const shift = (segs) => segs.map((s) => s.map(([px, py]) => [px - x0, py - y0]));
  const out = curves.map(({ part, segs }) => {
    const moved = shift(segs);
    return { part, d: pathD(moved), len: Math.round(moved.reduce((n, s) => n + segLength(s), 0)) };
  });
  return { viewBox: [0, 0, x1 - x0, y1 - y0], stroke: STROKE, baseline: -y0, strokes: out };
}

export function toSvg(sig, colour = ELECTRIC) {
  const [, , w, h] = sig.viewBox;
  const paths = sig.strokes.map((s) => `  <path d="${s.d}"/>`).join("\n");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w / 10}" height="${h / 10}">
  <title>DDC</title>
  <desc>A designed signature set in EMS Allure (SIL Open Font License 1.1): see CREDITS.md. Reference/source file only, not loaded by the site (the page draws lib/signature.js). Generated by scripts/build-signature.mjs.</desc>
  <g fill="none" stroke="${colour}" stroke-width="${sig.stroke}" stroke-linecap="round" stroke-linejoin="round">
${paths}
  </g>
</svg>
`;
}

const NL = String.fromCharCode(10);

export function toModule(sig) {
  const strokes = sig.strokes.map((s) => `    { part: ${JSON.stringify(s.part)}, len: ${s.len}, d: ${JSON.stringify(s.d)} },`).join(NL);
  return `// Generated by scripts/build-signature.mjs: don't edit by hand.
// The designed "DDC" signature (EMS Allure, SIL OFL 1.1: CREDITS.md) as
// strokes in drawing order, each one starting where the last one ended, then
// the underline: each stroke's letter (part), length and path, in viewBox
// units. baseline is the letters' baseline, as a viewBox y.
export const SIGNATURE = {
  viewBox: [${sig.viewBox.join(", ")}],
  stroke: ${sig.stroke},
  baseline: ${sig.baseline},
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
  for (const s of sig.strokes) console.log(`  ${s.part} ${s.len}`);
}
