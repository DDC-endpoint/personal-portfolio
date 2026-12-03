// The Lens photos' responsive sources (the image pass, 2026-12-03). Each
// photo under public/photography has a WebP at several widths, and an AVIF
// where that's clearly smaller, in
// public/photography/sized/<hash>-<rev>-<width>.<avif|webp>
// (scripts/optimize-photo-sizes.mjs), <hash> being the photo's own ?v=
// (lib/assets.js) and <rev> its copies' own (they're served immutable, so a
// re-encode is a new name). lib/photos.json: { <hash>: { rev, widths:
// "384a 640w 1600a" } }, per width the file the AVIF <source> takes (a: the
// AVIF, w: the WebP, its AVIF wasn't clearly smaller); the WebP list is every
// width's WebP.
//
// Without a hash (no asset map: unit tests) or an entry, photoSources
// returns null and the <img> keeps its one src.
import MANIFEST from "./photos.json";

const DIR = "/photography/sized";

// `min`: the narrowest width the srcsets offer (the widest is always kept).
export function photoSources(url, min = 0) {
  const hash = /[?&]v=([0-9a-f]{8})/.exec(url ?? "")?.[1];
  const entry = hash && MANIFEST[hash];
  if (!entry) return null;
  const all = entry.widths.split(" ").map((t) => ({ w: Number(t.slice(0, -1)), kind: t.slice(-1) }));
  const tokens = all.filter(({ w }) => w >= min);
  if (!tokens.length) tokens.push(all.at(-1));
  const file = (w, ext) => `${DIR}/${hash}-${entry.rev}-${w}.${ext}`;
  const list = (ext) => tokens.map(({ w, kind }) => `${file(w, ext(kind))} ${w}w`).join(", ");
  return { avif: list((k) => (k === "a" ? "avif" : "webp")), webp: list(() => "webp") };
}

// Each use's `sizes`: the photo's drawn width, from its box's CSS, measured
// in the browser (2026-12-03) at 1366 × 768, 1440 × 900 and 1920 × 1080, and
// at a phone's 392 × 751 (the media queries pick the smaller of each min()).
// - tile: the static strip's tile (components/Lens.jsx → TILE_W, min(26vw,
//   58svh × 0.75) from md, min(64vw, …) below) less its 8 px mat and 1 px
//   border each side.
// - viewfinder: min(76vw, 56svh × 0.75) (Viewfinder.jsx → PHOTO_STYLE).
// - viewer: 3:4 at min(82vh, 92vw × 4/3) tall (Viewer.jsx).
export const PHOTO_SIZES = {
  tile: "(min-width: 48rem) and (min-aspect-ratio: 87/52) calc(43.5vh - 18px), (min-width: 48rem) calc(26vw - 18px), (min-aspect-ratio: 87/128) calc(43.5vh - 18px), calc(64vw - 18px)",
  viewfinder: "(min-aspect-ratio: 21/38) 42vh, 76vw",
  viewer: "(min-aspect-ratio: 123/184) 61.5vh, 92vw",
};

// The narrowest copy each use offers. The browser takes the narrowest copy at
// least as wide as the drawn width, and a copy drawn near 1:1 is much softer
// than one drawn at 1.5-2× (docs/v5/perf-2026-12.md, candidate 5: at 1366 ×
// 768 the viewfinder draws 322 px, where the 384w copy scores 0.60 of the
// 640w's sharpness). next/image never offered these uses less than 640 (its
// srcset starts at 640 × the sizes' smallest vw share), so they keep that
// floor: the desktop viewfinder and Viewer at 1× stay at 640w, and every
// other screen picks as before.
export const PHOTO_MIN = { tile: 0, viewfinder: 640, viewer: 640 };

// Fetches and decodes a photo as the <picture> with these sizes would, so the
// <picture> that shows it next finds it in the cache. Kept until the page
// changes. Resolves when decoded (or failed: it's only a head start).
const warm = new Map();
export function warmPhoto(url, sizes, min = 0) {
  const key = `${url}|${sizes}|${min}`;
  if (warm.has(key)) return warm.get(key).done;
  const set = photoSources(url, min);
  const picture = document.createElement("picture");
  const img = document.createElement("img");
  img.sizes = sizes;
  if (set) {
    const source = document.createElement("source");
    source.type = "image/avif";
    source.srcset = set.avif;
    source.sizes = sizes;
    picture.append(source);
    img.srcset = set.webp;
  }
  picture.append(img);
  img.decoding = "async";
  img.src = url;
  const done = img.decode().catch(() => {});
  warm.set(key, { picture, done });
  return done;
}
