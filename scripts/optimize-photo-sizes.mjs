// Sized copies of the Lens photos (the image pass, 2026-12-03). Every JPEG
// under public/photography (made EXIF-free by scripts/optimize-photos.mjs)
// gets a WebP at each width in WIDTHS and, where it's smaller, an AVIF, in
// public/photography/sized/<hash>-<width>.<avif|webp>. <hash> is the first 8
// hex of the source's md5, the same as its ?v= in lib/assets.js, so a photo
// that changes gets new names. They replace next/image's on-demand copies
// (quality 75, made on the first request). lib/photos.json lists what was
// made; lib/photos.js builds the srcsets.
//
// Same rule as the project shots (scripts/optimize-shots.mjs): the source
// resized (lanczos3) to the width, encoded at the lowest quality whose luma
// SSIM (lib/imageDiff.mjs) against it is at least 0.99. The WebP at every
// width is the fallback; the AVIF at a width is kept only when it is smaller
// than that WebP. A width whose WebP isn't smaller than a wider one's is
// dropped. sharp writes no metadata unless asked; check() reads every output
// back to prove it.
//
// lib/photos.json: { <hash>: "384a 640w 1080a 1600a" }, per width the AVIF
// (a) or the WebP (w) that the AVIF <source> takes; the WebP exists at every
// width.
//
// usage: npm run optimize-photo-sizes [-- --force] [--report=<file.json>]
//   Only sources without an entry in lib/photos.json are encoded (all with
//   --force). Variants no photo names any more are deleted.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { ssim } from "./lib/imageDiff.mjs";
import { PHOTO_WIDTHS as WIDTHS } from "../lib/photoWidths.js";

const ROOT = "public/photography";
const OUT = `${ROOT}/sized`;
const MANIFEST = "lib/photos.json";
const MIN_SSIM = 0.99;
const QUALITIES = {
  avif: [50, 55, 60, 65, 70, 75, 80, 85, 90, 95],
  webp: [80, 84, 88, 90, 92, 94, 96, 98],
};
const ENCODE = {
  avif: (img, q) => img.avif({ quality: q, effort: 5, chromaSubsampling: "4:2:0" }),
  webp: (img, q) => img.webp({ quality: q, effort: 6, smartSubsample: true }),
};
const JOBS = 3;

const args = process.argv.slice(2);
const force = args.includes("--force");
const reportTo = args.find((a) => a.startsWith("--report="))?.slice(9);

const sources = readdirSync(ROOT).filter((f) => f.endsWith(".jpg")).map((f) => `${ROOT}/${f}`);
const md5 = (file) => createHash("md5").update(readFileSync(file)).digest("hex").slice(0, 8);
const rgb = (input) => sharp(input).removeAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });

// The lowest quality whose luma SSIM passes (a binary search: it rises with
// quality), or the highest, flagged, if none does.
async function encode(format, base, ref) {
  const qs = QUALITIES[format];
  const tried = new Map();
  const at = async (i) => {
    if (!tried.has(i)) {
      const buf = await ENCODE[format](sharp(base), qs[i]).toBuffer();
      const dec = await rgb(buf);
      const s = ssim(ref.data, dec.data, ref.info.width, ref.info.height);
      tried.set(i, { buf, q: qs[i], ssim: s, ok: s >= MIN_SSIM });
    }
    return tried.get(i);
  };
  let lo = 0;
  let hi = qs.length - 1;
  if (!(await at(hi)).ok) return { ...(await at(hi)), failed: true };
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((await at(mid)).ok) hi = mid;
    else lo = mid + 1;
  }
  return at(lo);
}

const manifest = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, "utf8")) : {};
const next = {};
const report = [];
mkdirSync(OUT, { recursive: true });

async function run(file) {
  const hash = md5(file);
  if (manifest[hash] && !force) {
    next[hash] = manifest[hash];
    return;
  }
  const meta = await sharp(file).metadata();
  const items = [];
  for (const w of WIDTHS.filter((x) => x <= meta.width)) {
    const base = await sharp(file).resize(w === meta.width ? {} : { width: w, kernel: "lanczos3" }).png().toBuffer();
    const ref = await rgb(base);
    const webp = await encode("webp", base, ref);
    const avif = await encode("avif", base, ref);
    if (webp.failed) console.warn(`${file} @${w}: no WebP quality reaches SSIM ${MIN_SSIM} (q${webp.q}: ${webp.ssim.toFixed(4)})`);
    const useAvif = !avif.failed && avif.buf.length < webp.buf.length;
    items.push({ w, webp, avif, useAvif });
    report.push({ file: file.slice(ROOT.length + 1), hash, w, webp: { bytes: webp.buf.length, q: webp.q, ssim: webp.ssim }, avif: { bytes: avif.buf.length, q: avif.q, ssim: avif.ssim, failed: !!avif.failed }, served: useAvif ? "avif" : "webp" });
    console.log(`${file.slice(ROOT.length + 1).padEnd(34)} ${String(w).padStart(4)}  webp q${webp.q} ${(webp.buf.length / 1024).toFixed(1)} KB  avif q${avif.q} ${(avif.buf.length / 1024).toFixed(1)} KB${avif.failed ? " FAILED" : ""}  -> ${useAvif ? "avif" : "webp"}`);
  }
  // Drop a width whose WebP isn't smaller than every wider one's.
  const kept = [];
  let lightest = Infinity;
  for (const it of [...items].reverse()) {
    if (it.webp.buf.length < lightest) {
      kept.unshift(it);
      lightest = it.webp.buf.length;
    }
  }
  for (const it of kept) {
    writeFileSync(`${OUT}/${hash}-${it.w}.webp`, it.webp.buf);
    const avifPath = `${OUT}/${hash}-${it.w}.avif`;
    if (it.useAvif) writeFileSync(avifPath, it.avif.buf);
    else if (existsSync(avifPath)) unlinkSync(avifPath);
  }
  next[hash] = kept.map((it) => `${it.w}${it.useAvif ? "a" : "w"}`).join(" ");
}

const queue = [...sources];
await Promise.all(Array.from({ length: JOBS }, async () => {
  while (queue.length) await run(queue.shift());
}));

// Files no entry names: a photo's that's gone, or a width pruned.
const named = new Set();
for (const [hash, entry] of Object.entries(next)) {
  for (const t of entry.split(" ")) {
    named.add(`${hash}-${t.slice(0, -1)}.webp`);
    if (t.endsWith("a")) named.add(`${hash}-${t.slice(0, -1)}.avif`);
  }
}
for (const f of readdirSync(OUT)) if (!named.has(f)) unlinkSync(`${OUT}/${f}`);

writeFileSync(MANIFEST, `${JSON.stringify(Object.fromEntries(Object.entries(next).sort()), null, 1)}\n`);
if (reportTo) writeFileSync(reportTo, JSON.stringify(report, null, 1));

// Every variant decodes, is the width its name says and carries no metadata.
const files = readdirSync(OUT);
for (const f of files) {
  const m = await sharp(`${OUT}/${f}`).metadata();
  if (m.width !== Number(f.split("-")[1].split(".")[0])) throw new Error(`${f}: ${m.width} px wide`);
  if (m.exif || m.icc || m.xmp || m.iptc) throw new Error(`${f}: carries metadata`);
}
console.log(`${files.length} variants, ${(files.reduce((s, f) => s + statSync(`${OUT}/${f}`).size, 0) / 1024).toFixed(0)} KB, no metadata`);
