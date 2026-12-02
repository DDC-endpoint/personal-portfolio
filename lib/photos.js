// The Lens photos' responsive sources (the image pass, 2026-12-03). Each
// photo under public/photography has a WebP at several widths, and an AVIF
// where that's smaller, in public/photography/sized/<hash>-<width>.<avif|webp>
// (scripts/optimize-photo-sizes.mjs), <hash> being the photo's own ?v=
// (lib/assets.js). lib/photos.json: { <hash>: "384a 640w 1600a" }, per width
// the file the AVIF <source> takes (a: the AVIF, w: the WebP, its AVIF wasn't
// smaller); the WebP list is every width's WebP.
//
// Without a hash (no asset map: unit tests) or an entry, photoSources
// returns null and the <img> keeps its one src.
import MANIFEST from "./photos.json";

const DIR = "/photography/sized";

export function photoSources(url) {
  const hash = /[?&]v=([0-9a-f]{8})/.exec(url ?? "")?.[1];
  const entry = hash && MANIFEST[hash];
  if (!entry) return null;
  const tokens = entry.split(" ").map((t) => ({ w: Number(t.slice(0, -1)), kind: t.slice(-1) }));
  const list = (ext) => tokens.map(({ w, kind }) => `${DIR}/${hash}-${w}.${ext(kind)} ${w}w`).join(", ");
  return { avif: list((k) => (k === "a" ? "avif" : "webp")), webp: list(() => "webp") };
}

// Each use's `sizes` (the drawn width, hover and pin included).
export const PHOTO_SIZES = {
  tile: "(min-width: 768px) 26vw, 64vw",
  viewfinder: "(min-width: 768px) 42vh, 76vw",
  viewer: "(min-aspect-ratio: 2/3) 62vh, 92vw",
};

// Fetches and decodes a photo as the <picture> with these sizes would, so the
// <picture> that shows it next finds it in the cache. Kept until the page
// changes. Resolves when decoded (or failed: it's only a head start).
const warm = new Map();
export function warmPhoto(url, sizes) {
  const key = url + sizes;
  if (warm.has(key)) return warm.get(key).done;
  const set = photoSources(url);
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
