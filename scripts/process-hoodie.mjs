// V5 hero cut-out: turns the navy-hoodie portrait into a keyed, metadata-free
// WebP with alpha at two widths (public/hero/hoodie@800.webp, @640.webp),
// framed head and shoulders, cut at the chest (FRAME below).
// The keying uses scripts/lib/keying.mjs
// (corner-median background, flood fill from the frame border), then adds a
// matte for the edge band so hair and ears carry no grey fringe on ivory or
// navy.
//
// Usage: node scripts/process-hoodie.mjs "<path to Calm Portrait in a Navy Hoodie.png>"
// The original stays OUTSIDE the repo — never copy it in. sharp strips all
// metadata (exif, icc, xmp and the C2PA chunk) unless withMetadata() is called.
// Everything runs locally; the photo is never sent anywhere.

import sharp from "sharp";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { backdropColour, floodFromBorder } from "./lib/keying.mjs";

const SRC = process.argv[2];
if (!SRC) {
  console.error('usage: node scripts/process-hoodie.mjs "<source.png>"');
  process.exit(1);
}

// Source is 1122×1402, already 4:5 within a pixel. The keying runs on an exact
// 4:5 box of it (CROP, the "base"): its constants were tuned there.
const SRC_W = 1122, SRC_H = 1402;
const CROP = { left: 1, top: 2, width: 1120, height: 1400 };
// The output frame, in base px (revisions 2026-12-01 § 3 → Crop): head and
// shoulders, 1.4× closer than the whole base (800 × 1000, still 4:5), centred
// on the head (x ≈ 573) and cut at the chest. Its top runs PAD px above the
// source's own top edge, filled transparent: the headroom for the 3D
// headset's band, and it brings the cut low enough that the shoulders meet
// the frame's sides only in its last few percent (the hero's short bottom
// fade, globals.css → .hero-photo, takes them). The headset's fit follows
// this frame (lib/headsetFit.js → HEADSET_FIT).
const PAD = 120;
const FRAME = { left: 173, top: -PAD, width: 800, height: 1000 };
// The frame's native width, and a smaller one for phones.
const WIDTHS = [800, 640];
const OUT_DIR = fileURLToPath(new URL("../public/hero/", import.meta.url));

// Keying constants.
const T = 20; // flood threshold: colour distance from the backdrop
const FLOOD_WARMTH = 10; // the flood never takes a pixel with R − B above this
const BAND = 10; // px inside the flood edge that get a matted alpha
// Skin only mixes with the backdrop in its 1–2 px anti-aliased rim, and lit
// skin is colour-identical to a skin/grey mix, so where F is skin (R − B of F
// above SKIN_WARM; hair's F is 5–41, skin's 62–85) the band is SKIN_BAND px.
const SKIN_WARM = 50, SKIN_BAND = 3;
const ERODE = 0.1; // alpha below this goes to 0; the rest is rescaled
const MIN_SPAN = 40; // |F − B| below this is too ambiguous to matte: keep opaque
// Lit-skin guard (step 3). A band pixel stays solid when all three hold:
// - LIT_R: its red is more than this above the local backdrop's;
// - LIT_WARM: its R − B is above this;
// - LIT_DEPTH: it is at least this many px inside the backdrop edge.
const LIT_R = 2, LIT_WARM = 10, LIT_DEPTH = 3;

const meta = await sharp(SRC).metadata();
if (meta.width !== SRC_W || meta.height !== SRC_H) {
  console.error(`expected the ${SRC_W}×${SRC_H} hoodie portrait, got ${meta.width}×${meta.height}: the crop is fixed to that photo`);
  process.exit(1);
}

const { data, info } = await sharp(SRC)
  .extract(CROP)
  .removeAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height, N = W * H;
const px = (i) => [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]];

// Backdrop colour = median of the two top 30×30 corners (the bottom corners
// are hoodie).
const bg = backdropColour(data, W);

// 1. Flood-fill the backdrop from the frame border. The warmth gate keeps the
// flood out of lit skin: specular highlights on the ear lobes sit within T of
// the grey but are warm (R − B 18–30), while the backdrop is neutral (0–4).
const isBg = floodFromBorder(data, W, H, bg, T, { maxWarmth: FLOOD_WARMTH });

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
      const bw = F[0] - F[2] > SKIN_WARM ? SKIN_BAND : BAND;
      const depth = smooth(bw / 2, bw, fromBg.layer[i]);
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

// 5. Resize and encode. A premultiplied Lanczos resize divides ringing by
// near-zero alpha and leaves wild colours on almost-transparent pixels, which
// the encoder's 4:2:0 chroma then smears into the visible edge (red specks on
// the hood). So the subject colour is bled BLEED px into the transparent area
// and colour and alpha are resized as separate channels: nothing is divided.
const BLEED = 6;
const rgb = Buffer.alloc(N * 3);
const reached = new Uint8Array(N);
let front = [];
for (let i = 0; i < N; i++) {
  rgb[i * 3] = rgba[i * 4]; rgb[i * 3 + 1] = rgba[i * 4 + 1]; rgb[i * 3 + 2] = rgba[i * 4 + 2];
  if (rgba[i * 4 + 3] > 0) { reached[i] = 1; front.push(i); }
}
for (let L = 0; L < BLEED && front.length; L++) {
  const next = [];
  for (const i of front) {
    const x0 = i % W, y0 = (i / W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = x0 + dx, y = y0 + dy;
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const j = y * W + x;
      if (reached[j]) continue;
      reached[j] = 1;
      rgb[j * 3] = rgb[i * 3]; rgb[j * 3 + 1] = rgb[i * 3 + 1]; rgb[j * 3 + 2] = rgb[i * 3 + 2];
      next.push(j);
    }
  }
  front = next;
}
const alpha = Buffer.alloc(N);
for (let i = 0; i < N; i++) alpha[i] = rgba[i * 4 + 3];

// 6. Frame: copy FRAME out of the base, transparent (alpha 0, colour 0)
// where it runs past the base's edges (the headroom above).
const FW = FRAME.width, FH = FRAME.height;
const frameRgb = Buffer.alloc(FW * FH * 3);
const frameAlpha = Buffer.alloc(FW * FH);
for (let y = 0; y < FH; y++) {
  const by = y + FRAME.top;
  if (by < 0 || by >= H) continue;
  for (let x = 0; x < FW; x++) {
    const bx = x + FRAME.left;
    if (bx < 0 || bx >= W) continue;
    const i = by * W + bx, j = y * FW + x;
    frameRgb[j * 3] = rgb[i * 3]; frameRgb[j * 3 + 1] = rgb[i * 3 + 1]; frameRgb[j * 3 + 2] = rgb[i * 3 + 2];
    frameAlpha[j] = alpha[i];
  }
}

await mkdir(OUT_DIR, { recursive: true });
for (const w of WIDTHS) {
  const out = `${OUT_DIR}hoodie@${w}.webp`;
  const h = (w * 5) / 4;
  const colour = await sharp(frameRgb, { raw: { width: FW, height: FH, channels: 3 } }).resize(w, h).raw().toBuffer();
  const a = await sharp(frameAlpha, { raw: { width: FW, height: FH, channels: 1 } }).resize(w, h).extractChannel(0).raw().toBuffer();
  if (colour.length !== w * h * 3 || a.length !== w * h) throw new Error("unexpected resize buffer shape");
  const joined = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    joined[i * 4] = colour[i * 3]; joined[i * 4 + 1] = colour[i * 3 + 1]; joined[i * 4 + 2] = colour[i * 3 + 2];
    joined[i * 4 + 3] = a[i];
  }
  await sharp(joined, { raw: { width: w, height: h, channels: 4 } })
    .webp({ quality: 80, alphaQuality: 90, effort: 6, smartSubsample: true })
    .toFile(out);
  console.log(`${out}: ${w}×${h}`);
}
console.log(`crop ${JSON.stringify(CROP)}, frame ${JSON.stringify(FRAME)}, backdrop ${bg.join(",")}`);
