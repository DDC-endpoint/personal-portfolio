// V5 hero cut-out: turns the navy-hoodie portrait into a keyed, metadata-free
// WebP with alpha at two widths (public/hero/hoodie@1000.webp, @640.webp).
// The keying follows scripts/process-portrait.mjs (corner-median background,
// flood fill from the frame border), then adds a matte for the edge band so
// hair and ears carry no grey fringe on ivory or navy.
//
// Usage: node scripts/process-hoodie.mjs "<path to Calm Portrait in a Navy Hoodie.png>"
// The original stays OUTSIDE the repo — never copy it in. sharp strips all
// metadata (exif, icc, xmp and the C2PA chunk) unless withMetadata() is called.
// Everything runs locally; the photo is never sent anywhere.

import sharp from "sharp";
import { mkdir } from "node:fs/promises";

const SRC = process.argv[2];
if (!SRC) {
  console.error('usage: node scripts/process-hoodie.mjs "<source.png>"');
  process.exit(1);
}

// Source is 1122×1402, already 4:5 within a pixel. Trim to an exact 4:5 box
// that keeps the bottom edge, so the shoulders sit on the frame's bottom edge
// and the ~120 px above the hair stays as headroom for the 3D headset band.
const CROP = { left: 1, top: 2, width: 1120, height: 1400 };
const WIDTHS = [1000, 640];

// Keying constants.
const T = 20; // flood threshold: colour distance from the backdrop
const BAND = 10; // px inside the flood edge that get a matted alpha
const ERODE = 0.1; // alpha below this goes to 0; the rest is rescaled
const MIN_SPAN = 40; // |F − B| below this is too ambiguous to matte: keep opaque
// Lit-skin guard (step 3): red this far above the backdrop's, R − B above
// LIT_WARM, and at least LIT_DEPTH px inside the backdrop edge.
const LIT_R = 2, LIT_WARM = 20, LIT_DEPTH = 3;

const { data, info } = await sharp(SRC)
  .extract(CROP)
  .removeAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height, N = W * H;
const px = (i) => [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]];

// Backdrop colour = median of the two top 30×30 corners (the bottom corners
// are hoodie).
const samples = [];
for (let y = 0; y < 30; y++) {
  for (let x = 0; x < 30; x++) samples.push(px(y * W + x), px(y * W + W - 1 - x));
}
const bg = [0, 1, 2].map((c) => samples.map((q) => q[c]).sort((a, b) => a - b)[samples.length >> 1]);
const dist = (i) => {
  const p = px(i);
  return Math.hypot(p[0] - bg[0], p[1] - bg[1], p[2] - bg[2]);
};

// 1. Flood-fill the backdrop from the frame border.
const isBg = new Uint8Array(N);
const stack = [];
for (let x = 0; x < W; x++) stack.push(x, (H - 1) * W + x);
for (let y = 0; y < H; y++) stack.push(y * W, y * W + W - 1);
while (stack.length) {
  const i = stack.pop();
  if (isBg[i] || dist(i) > T) continue;
  isBg[i] = 1;
  const x = i % W, y = (i / W) | 0;
  if (x > 0) stack.push(i - 1);
  if (x < W - 1) stack.push(i + 1);
  if (y > 0) stack.push(i - W);
  if (y < H - 1) stack.push(i + W);
}

// 2. Grow layers out of a seed region (8-connected BFS), carrying a colour
// estimate: each new pixel takes the mean colour of its already-reached
// neighbours. Returns the layer index (0 = seed) and the carried colour.
function grow(seed, maxLayer) {
  const layer = new Int16Array(N).fill(-1);
  const col = new Float32Array(N * 3);
  let front = [];
  for (let i = 0; i < N; i++) {
    if (!seed[i]) continue;
    layer[i] = 0;
    col[i * 3] = data[i * 3];
    col[i * 3 + 1] = data[i * 3 + 1];
    col[i * 3 + 2] = data[i * 3 + 2];
    front.push(i);
  }
  for (let L = 1; L <= maxLayer && front.length; L++) {
    const next = new Set();
    for (const i of front) {
      const x = i % W, y = (i / W) | 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const j = ny * W + nx;
          if (layer[j] < 0) next.add(j);
        }
      }
    }
    for (const j of next) {
      const x = j % W, y = (j / W) | 0;
      let r = 0, g = 0, b = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const k = ny * W + nx;
          if (layer[k] < 0 || layer[k] === L) continue;
          r += col[k * 3]; g += col[k * 3 + 1]; b += col[k * 3 + 2]; n++;
        }
      }
      layer[j] = L;
      col[j * 3] = r / n; col[j * 3 + 1] = g / n; col[j * 3 + 2] = b / n;
    }
    front = [...next];
  }
  return { layer, col };
}

// Edge band = subject pixels within BAND px of the backdrop. Known foreground
// = subject pixels deeper than that; its colour is carried out into the band
// (F). The backdrop's own colour is carried in from the flood (B), so a soft
// shadow behind the head is matted against itself, not the corner grey.
const fromBg = grow(isBg, BAND);
const fgSeed = new Uint8Array(N);
for (let i = 0; i < N; i++) fgSeed[i] = !isBg[i] && fromBg.layer[i] < 0 ? 1 : 0;
const fromFg = grow(fgSeed, BAND + 1);

// Where two subject colours meet the backdrop (the neck against the hood),
// one carried F mixes skin and navy and is wrong for both. So each band pixel
// looks at the solid subject within PICK px, splits it into a cool class (the
// navy hoodie: blue above red) and a warm class (skin and hair), and takes
// the class mean whose segment from the backdrop passes closest to the pixel,
// i.e. the one that best explains it as a mix. Averaging within a class keeps
// hair tips keyed against the hair's mean, not its lightest strand. The
// carried F stays as the fallback.
const PICK = BAND + 4;
const COOL = 8; // B − R above this = hoodie
function pickF(i, P, B) {
  const x0 = i % W, y0 = (i / W) | 0;
  const sum = [[0, 0, 0, 0], [0, 0, 0, 0]]; // [warm, cool]: r, g, b, n
  for (let dy = -PICK; dy <= PICK; dy += 2) {
    for (let dx = -PICK; dx <= PICK; dx += 2) {
      const x = x0 + dx, y = y0 + dy;
      if (x < 0 || y < 0 || x >= W || y >= H || dx * dx + dy * dy > PICK * PICK) continue;
      const j = y * W + x;
      if (!fgSeed[j]) continue;
      const q = px(j), s = sum[q[2] - q[0] > COOL ? 1 : 0];
      s[0] += q[0]; s[1] += q[1]; s[2] += q[2]; s[3]++;
    }
  }
  let best = null, bestD = Infinity;
  for (const s of sum) {
    if (!s[3]) continue;
    const F = [s[0] / s[3], s[1] / s[3], s[2] / s[3]];
    const d = F.map((f, c) => f - B[c]);
    const span2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
    if (span2 < MIN_SPAN * MIN_SPAN) continue;
    const t = Math.min(1, Math.max(0, ((P[0] - B[0]) * d[0] + (P[1] - B[1]) * d[1] + (P[2] - B[2]) * d[2]) / span2));
    const r = [0, 1, 2].map((c) => P[c] - (B[c] + t * d[c]));
    const D = r[0] * r[0] + r[1] * r[1] + r[2] * r[2];
    if (D < bestD) { bestD = D; best = F; }
  }
  return best;
}

// 3. Matte the band: alpha is the pixel's position on the line from its local
// backdrop B to its local foreground F, and its colour is decontaminated
// (the backdrop's share removed), falling back to F where alpha is thin.
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const rgba = Buffer.alloc(N * 4);
for (let i = 0; i < N; i++) {
  const P = px(i);
  let a = 1, C = P;
  if (isBg[i]) a = 0;
  else if (fromBg.layer[i] > 0) {
    const B = [0, 1, 2].map((c) => fromBg.col[i * 3 + c]);
    const F = pickF(i, P, B) ?? [0, 1, 2].map((c) => fromFg.col[i * 3 + c]);
    const d = F.map((f, c) => f - B[c]);
    const span2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
    // Lit skin (the ear lobes) can sit close to the grey backdrop, but it is
    // warmer and redder than it. A mix of the backdrop with lit skin can be
    // too, though only in the 1–2 px anti-aliased rim, so the guard holds
    // from LIT_DEPTH px inside the edge. Guarded pixels stay solid.
    const litSkin = fromBg.layer[i] >= LIT_DEPTH && P[0] > B[0] + LIT_R && P[0] - P[2] > LIT_WARM;
    if (!litSkin && span2 >= MIN_SPAN * MIN_SPAN) {
      const proj = ((P[0] - B[0]) * d[0] + (P[1] - B[1]) * d[1] + (P[2] - B[2]) * d[2]) / span2;
      // Full matte at the outer half of the band, easing to opaque at its
      // inner edge so no seam shows where the band meets the solid subject.
      const depth = smooth(BAND / 2, BAND, fromBg.layer[i]);
      a = Math.min(1, Math.max(0, (proj - ERODE) / (1 - ERODE)));
      a += (1 - a) * depth;
      const solved = P.map((p, c) => Math.min(255, Math.max(0, B[c] + (p - B[c]) / Math.max(a, 1e-3))));
      const w = smooth(0.2, 0.7, a);
      C = solved.map((s, c) => F[c] + (s - F[c]) * w);
    }
  }
  rgba[i * 4] = Math.round(C[0]);
  rgba[i * 4 + 1] = Math.round(C[1]);
  rgba[i * 4 + 2] = Math.round(C[2]);
  rgba[i * 4 + 3] = Math.round(a * 255);
}

// 4. Defringe: near the edge (EDGE px of any see-through pixel), no pixel may
// be much lighter than the solid subject around it. A pixel brighter than
// the median of the solid pixels within REF px (luminance + LIFT) takes that
// median pixel's colour. This catches the last pale specks the matte leaves
// where lit skin is near the backdrop's grey (the ear rims and lobes).
const EDGE = 2, REF = 6, LIFT = 25;
const lum = (i) => 0.2126 * rgba[i * 4] + 0.7152 * rgba[i * 4 + 1] + 0.0722 * rgba[i * 4 + 2];
const nearEdge = new Uint8Array(N);
for (let i = 0; i < N; i++) {
  if (rgba[i * 4 + 3] === 255) continue;
  const x0 = i % W, y0 = (i / W) | 0;
  for (let dy = -EDGE; dy <= EDGE; dy++) {
    for (let dx = -EDGE; dx <= EDGE; dx++) {
      const x = x0 + dx, y = y0 + dy;
      if (x >= 0 && y >= 0 && x < W && y < H) nearEdge[y * W + x] = 1;
    }
  }
}
const caps = [];
for (let i = 0; i < N; i++) {
  if (!nearEdge[i] || rgba[i * 4 + 3] === 0) continue;
  const x0 = i % W, y0 = (i / W) | 0;
  const ref = [];
  for (let dy = -REF; dy <= REF; dy++) {
    for (let dx = -REF; dx <= REF; dx++) {
      const x = x0 + dx, y = y0 + dy;
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const j = y * W + x;
      if (rgba[j * 4 + 3] === 255) ref.push(j);
    }
  }
  if (ref.length < 8) continue;
  ref.sort((p, q) => lum(p) - lum(q));
  const m = ref[ref.length >> 1];
  if (lum(i) > lum(m) + LIFT) caps.push([i, m]);
}
for (const [i, m] of caps) for (let c = 0; c < 3; c++) rgba[i * 4 + c] = rgba[m * 4 + c];

await mkdir("public/hero", { recursive: true });
for (const w of WIDTHS) {
  const out = `public/hero/hoodie@${w}.webp`;
  const h = (w * 5) / 4;
  await sharp(rgba, { raw: { width: W, height: H, channels: 4 } })
    .resize(w, h)
    .webp({ quality: 80, alphaQuality: 90, effort: 6, smartSubsample: true })
    .toFile(out);
  console.log(`${out}: ${w}×${h}`);
}
console.log(`crop ${JSON.stringify(CROP)}, backdrop ${bg.join(",")}`);
