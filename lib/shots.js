// The project shots' responsive sources (the image pass, 2026-12-02). Each
// shot under public/projects has smaller copies and an AVIF in
// public/projects/sized/<hash>-<width>.<avif|webp> (scripts/optimize-shots.mjs),
// <hash> being the shot's own ?v= (lib/assets.js). lib/shots.json lists two
// srcsets per hash: ["640a 960w 1440o", "640 960 1440w"] is, for the AVIF
// <source>, an AVIF at 640, the WebP copy at 960 (its AVIF wasn't smaller)
// and the original at 1440; and for the WebP <img> (the fallback, for
// browsers without AVIF), the WebP copies at 640, 960 and 1440 (a re-encode
// of the original, smaller than it; unmarked, the original itself). A width
// whose file outweighs a wider one's is left out of its list.
//
// The AVIF <source> lists, at each width, the smaller file: the AVIF, or a
// WebP where the AVIF lost. A browser that takes that <source> decodes WebP
// too (every AVIF browser does), and it picks by width alone.
//
// Without a hash (no asset map: unit tests) or a manifest entry, a shot has
// no variants: shotSources returns null and the <img> keeps its one src.
import MANIFEST from "./shots.json";

const DIR = "/projects/sized";

const entryOf = (url) => {
  const hash = /[?&]v=([0-9a-f]{8})/.exec(url ?? "")?.[1];
  const entry = hash && MANIFEST[hash];
  if (!entry) return null;
  const [avif, webp] = entry;
  const ws = webp.split(" ");
  return {
    hash,
    avif: avif.split(" ").map((t) => ({ w: Number(t.slice(0, -1)), kind: t.slice(-1) })),
    // Every WebP width is a copy but the last, unless it's marked w.
    webp: ws.map((t, i) => ({ w: parseInt(t, 10), kind: i < ws.length - 1 || t.endsWith("w") ? "w" : "o" })),
  };
};

// The `sizes` that asks for a shot as sharp as the original: the case
// study's hero, wide shot and frame. It serves the original itself. Drawn
// scaled down 1.5-2× (the hero on desktop and on the phone), Chrome's
// downscale shows even small losses of fine detail: in the browser a
// full-width AVIF drew at 0.93-0.95 of the original's sharpness even at
// q80-90, and the full-width WebP re-encodes at 0.945 (2026-12-02), against
// a 5% bar. The full-width copies stay in the cards' lists.
export const FULL = "full";

// { avif, webp }: the two srcsets of a shot's <picture>, or null. With
// sizes FULL, avif is null and webp is the original alone.
export function shotSources(url, sizes) {
  const e = entryOf(url);
  if (!e) return null;
  const file = (w, kind) => (kind === "o" ? url : `${DIR}/${e.hash}-${w}.${kind === "a" ? "avif" : "webp"}`);
  const list = (l) => l.map(({ w, kind }) => `${file(w, kind)} ${w}w`).join(", ");
  if (sizes === FULL) return { avif: null, webp: `${url} ${e.webp.at(-1).w}w` };
  return { avif: list(e.avif), webp: list(e.webp) };
}

// The smallest WebP of a shot at least `px` device pixels wide (the widest
// if none is): for an image set from script, outside a <picture>.
export function shotAtLeast(url, px) {
  const e = entryOf(url);
  if (!e) return url;
  const { w, kind } = e.webp.find((x) => x.w >= px) ?? e.webp.at(-1);
  return kind === "o" ? url : `${DIR}/${e.hash}-${w}.webp`;
}

// The arc's full-width AVIF (Home's Selected Work): the one file the DOM
// arc cards (a <picture>) and the WebGL textures (the loader) both fetch,
// so one download serves both. Only where the AVIF was kept at the shot's
// own width (it passed SSIM 0.99 and the fine-detail bar, and was smaller);
// otherwise null, and both use `url`, the WebP, as before.
export function arcAvif(url) {
  const e = entryOf(url);
  const top = e?.avif.at(-1);
  return top?.kind === "a" && top.w === e.webp.at(-1).w ? `${DIR}/${e.hash}-${top.w}.avif` : null;
}

// A `sizes` from a use's drawn width, rule by rule: [min-width or null,
// vw, px] is a width of vw·1vw + px CSS px from that viewport width up
// (transforms included), times `f`, the use's sharpness factor.
//
// Why a factor: Chrome draws a shot sharp only when it scales it down by
// less than about 2× straight from the file (from 2× up it samples a halved
// copy, softer), and a copy barely wider than its box comes out soft (an
// 820 copy drawn at 812 scores 0.55 of the original on an RMS-Laplacian
// sharpness measure). Asking for f times the drawn width lands the copy in
// the sharp range; each f below is the lowest that keeps that use within ~5%
// of the 1440 original's sharpness on screen (desktop 1440×900 at DPR 1, the
// phone 390×844 at DPR 2.75, docs/v3/perf-probes/shots-sharpness.mjs).
const up = (x, d = 1) => Math.ceil(x * 10 ** d) / 10 ** d;
export function scaledSizes(rules, f) {
  return rules
    .map(([min, vw, px]) => {
      const w = vw ? `calc(${up(vw * f)}vw ${px < 0 ? `- ${Math.floor(-px * f)}` : `+ ${Math.ceil(px * f)}`}px)` : `${Math.ceil(px * f)}px`;
      return min ? `(min-width: ${min}px) ${w}` : w;
    })
    .join(", ");
}

// Each use's drawn width, from its layout (the classes named), rounded up,
// times its largest transform (a hover's 1.02; /services' TiltFrame, 6° each
// way under an 1100 px perspective, magnifies its near corner by up to
// 1.06). C is the case study's content width, min(100vw − 80px, 1500px) from
// md, 100vw − 40px below. Checked against the drawn sizes by
// docs/v3/perf-probes/image-bytes.mjs and e2e/images.spec.js.
export const DRAWN = {
  // /portfolio's grid (WorkGrid: 3 columns from lg, 2 from md, gap-x-5,
  // px-6/md:px-10), hover 1.02.
  card: [[1024, 34, -40], [768, 51, -51], [null, 102, -48]],
  // CaseMedia's phone: 3 of 12 columns from md, 8 of 12 below, less the
  // bezel (p-[10px] and the border).
  phone: [[1580, 0, 336], [768, 25, -60], [null, 67, -57]],
  // More projects: 2 columns (gap-8) from md, hover 1.02.
  more: [[1580, 0, 750], [768, 51, -57], [null, 102, -40]],
  // The mosaic's tiles (Mosaic: 3 columns over 110% of C, gap-6, from md;
  // over 150% of C, gap-4, below), before the tilt (its sharpness factor
  // covers it: the tilt magnifies a tile's near corner up to 1.80 on
  // desktop and 1.25 on the phone).
  mosaic: [[1580, 0, 534], [768, 36.7, -45], [null, 50, -30]],
  // /services' rows: 6 of 12 columns (gap-x-14, px-10) from md, one column
  // (px-6) below, tilt 1.06.
  row: [[768, 53, -72], [null, 106, -50]],
  // /portfolio's list preview: a fixed 320 px box (WorkList's W).
  preview: [[null, 0, 320]],
};

// Each use's sharpness factor (see scaledSizes): the lowest of 1, 1.15,
// 1.3, 1.45 that keeps the use at ≥ 0.95 of the original's sharpness on
// screen, desktop and phone (shots-sharpness.mjs, 2026-12-02). One step
// lower fails: card 1.3 (desktop 0.93), mosaic 1.3 (desktop 0.94), more and
// row 1.15 (phone 0.79, 0.78), phone 1 (phone 0.72). The preview's 320 px
// box takes the smallest copy, 480, at any factor up to 1.5, and that copy
// already draws at 1.16-1.33 of the original there.
export const SHARP = { card: 1.45, phone: 1.15, more: 1.3, mosaic: 1.45, row: 1.3, preview: 1 };

export const SIZES = {
  ...Object.fromEntries(Object.entries(DRAWN).map(([k, rules]) => [k, scaledSizes(rules, SHARP[k])])),
  // The case study's hero, wide shot and frame: the full-width copy always
  // (FULL), as sharp as the original wherever it's drawn scaled down. A
  // mosaic tile that repeats one of them takes FULL too, so it's one file.
  hero: FULL,
  wide: FULL,
  frame: FULL,
};

// Starts loading a shot as its <picture> with these sizes would, so the
// <picture> that shows it next finds it in the cache: a detached <picture>
// picks its source exactly as a mounted one does. Kept until the page
// changes. For the card → case-study zoom (ZoomLink), whose hero is a larger
// copy than the card's.
const warm = new Map();
export function warmShot(url, sizes) {
  const set = shotSources(url, sizes);
  if (!set || warm.has(url + sizes)) return;
  const picture = document.createElement("picture");
  const img = document.createElement("img");
  img.sizes = sizes === FULL ? "100vw" : sizes;
  if (set.avif) {
    const source = document.createElement("source");
    source.type = "image/avif";
    source.srcset = set.avif;
    source.sizes = img.sizes;
    picture.append(source);
  }
  img.srcset = set.webp;
  picture.append(img);
  img.src = url;
  warm.set(url + sizes, picture);
}
