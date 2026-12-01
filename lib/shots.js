// The project shots' responsive sources (the image pass, 2026-12-02). Each
// shot under public/projects has smaller copies and an AVIF in
// public/projects/sized/<hash>-<width>.<avif|webp> (scripts/optimize-shots.mjs),
// <hash> being the shot's own ?v= (lib/assets.js). lib/shots.json lists two
// srcsets per hash: ["640a 960w 1440o", "640 960 1440"] is, for the AVIF
// <source>, an AVIF at 640, the WebP copy at 960 (its AVIF wasn't smaller)
// and the original at 1440; and for the WebP <img> (the fallback, for
// browsers without AVIF), the WebP copies at 640 and 960 and the original.
// A width whose file outweighs a wider one's is left out of its list.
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
  return {
    hash,
    avif: avif.split(" ").map((t) => ({ w: Number(t.slice(0, -1)), kind: t.slice(-1) })),
    webp: webp.split(" ").map(Number),
  };
};

// { avif, webp }: the two srcsets of a shot's <picture>, or null.
export function shotSources(url) {
  const e = entryOf(url);
  if (!e) return null;
  const file = (w, ext) => `${DIR}/${e.hash}-${w}.${ext}`;
  const max = e.webp.at(-1);
  return {
    avif: e.avif.map(({ w, kind }) => `${kind === "a" ? file(w, "avif") : kind === "o" ? url : file(w, "webp")} ${w}w`).join(", "),
    webp: e.webp.map((w) => `${w === max ? url : file(w, "webp")} ${w}w`).join(", "),
  };
}

// The smallest WebP of a shot at least `px` device pixels wide (the original
// if none is): for an image set from script, outside a <picture>.
export function shotAtLeast(url, px) {
  const e = entryOf(url);
  if (!e) return url;
  const max = e.webp.at(-1);
  const w = e.webp.find((x) => x >= px) ?? max;
  return w === max ? url : `${DIR}/${e.hash}-${w}.webp`;
}

// Each use's `sizes`: the width the shot is drawn at, from its layout (the
// classes named), rounded up, times its largest transform (a hover's 1.02;
// /services' TiltFrame, 6° each way under an 1100 px perspective, magnifies
// its near corner by up to 1.06). C is the case study's content width,
// min(100vw − 80px, 1500px) from md, 100vw − 40px below. Checked against the
// drawn sizes by docs/v3/perf-probes/image-bytes.mjs and e2e/images.spec.js.
export const SIZES = {
  // /portfolio's grid (WorkGrid: 3 columns from lg, 2 from md, gap-x-5,
  // px-6/md:px-10), hover 1.02.
  card: "(min-width: 1024px) calc(34vw - 40px), (min-width: 768px) calc(51vw - 51px), calc(102vw - 48px)",
  // CaseHero: 80% of 9 of 12 columns (gap-x-6) from md, 80% of C below.
  hero: "(min-width: 1580px) 896px, (min-width: 768px) calc(60vw - 52px), calc(80vw - 32px)",
  // CaseMedia's full-width shot: C.
  wide: "(min-width: 1580px) 1500px, (min-width: 768px) calc(100vw - 80px), calc(100vw - 40px)",
  // CaseMedia's browser frame: 8 of 12 columns from md, C below.
  frame: "(min-width: 1580px) 992px, (min-width: 768px) calc(67vw - 61px), calc(100vw - 40px)",
  // CaseMedia's phone: 3 of 12 columns from md, 8 of 12 below, less the
  // bezel (p-[10px] and the border).
  phone: "(min-width: 1580px) 336px, (min-width: 768px) calc(25vw - 60px), calc(67vw - 57px)",
  // More projects: 2 columns (gap-8) from md, hover 1.02.
  more: "(min-width: 1580px) 750px, (min-width: 768px) calc(51vw - 57px), calc(102vw - 40px)",
  // The mosaic's tiles (Mosaic: 3 columns over 110% of C, gap-6, from md;
  // over 150% of C, gap-4, below), times the tilt's largest local
  // magnification measured at five drift positions (1.80 desktop, 1.25 phone;
  // 8 px segments at every tile corner), rounded up to 1.9 and 1.35.
  mosaic: "(min-width: 1580px) 1016px, (min-width: 768px) calc(70vw - 86px), calc(68vw - 42px)",
  // A shot the mosaic shares with the frame above it: one sizes, at least
  // both uses' at every width, so the two pick the same file (one download,
  // as when both were the original). The wide shot's own sizes already
  // covers its mosaic tile.
  frameAndTile: "(min-width: 1580px) 1016px, (min-width: 768px) calc(70vw - 61px), calc(100vw - 40px)",
  // /services' rows: 6 of 12 columns (gap-x-14, px-10) from md, one column
  // (px-6) below, tilt 1.06.
  row: "(min-width: 768px) calc(53vw - 72px), calc(106vw - 50px)",
};

// Starts loading a shot as its <picture> with these sizes would, so the
// <picture> that shows it next finds it in the cache: a detached <picture>
// picks its source exactly as a mounted one does. Kept until the page
// changes. For the card → case-study zoom (ZoomLink), whose hero is a larger
// copy than the card's.
const warm = new Map();
export function warmShot(url, sizes) {
  const set = shotSources(url);
  if (!set || warm.has(url + sizes)) return;
  const picture = document.createElement("picture");
  const source = document.createElement("source");
  source.type = "image/avif";
  source.srcset = set.avif;
  source.sizes = sizes;
  const img = document.createElement("img");
  img.sizes = sizes;
  img.srcset = set.webp;
  picture.append(source, img);
  img.src = url;
  warm.set(url + sizes, picture);
}
