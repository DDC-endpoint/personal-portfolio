// Responsive variants of the project shots (the image pass, 2026-12-02).
// Every shot under public/projects (the cards' <slug>.webp and each case
// study's hero, page-N and phone, made by scripts/capture-projects.mjs) gets
// smaller copies and an AVIF, all visually lossless against it, in
// public/projects/sized/<hash>-<width>.<avif|webp>. <hash> is the first 8 hex
// of the source's md5, the same as its ?v= in lib/assets.js, so a shot that
// changes gets new names and an old variant can never stand in for it.
// lib/shots.json lists what was made; lib/shots.js builds the srcsets.
//
// Each variant is the source resized (lanczos3) to that width, then encoded
// at the lowest quality (a binary search over QUALITIES) whose SSIM against
// the resized source (lib/imageDiff.mjs: luma, 11×11 Gaussian window) is at
// least 0.99. The WebP at every width below the source's is the fallback; the
// AVIF at each width (the source's own included) is kept only when it's
// smaller than the WebP it would replace (the original, at full width).
// Photographic shots (aloys-travels) often aren't: there the AVIF browser
// gets the WebP. Then each list (the AVIF <source>'s and the WebP fallback's)
// drops any width whose file isn't smaller than a wider one's (a photo's
// visually lossless WebP at 1200 can outweigh its 1440 original): the browser
// takes the wider, lighter file instead. sharp writes no metadata unless
// asked (no EXIF, no ICC); check() reads every output back to prove it.
//
// lib/shots.json: { <hash>: [<AVIF source list>, <WebP list>] }, e.g.
// ["480a 640a 1000w 1440o", "480 640 1000 1440"]: per width the AVIF (a), the
// WebP copy (w) or the original (o); the WebP list's last width is the
// original's.
//
// usage: npm run optimize-shots [-- --force] [--report=<file.json>] [slug…]
//   Only sources without an entry in lib/shots.json are encoded (or the
//   slugs named, or all with --force). Variants no source names any more are
//   deleted. --report writes each encode's sizes, qualities and scores
//   (luma SSIM, the lowest of R/G/B SSIM, max and mean channel difference).
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { pixelDiff, ssim } from "./lib/imageDiff.mjs";
import { WIDTHS } from "../lib/shotWidths.js";

const ROOT = "public/projects";
const OUT = `${ROOT}/sized`;
const MANIFEST = "lib/shots.json";
const MIN_SSIM = 0.99;
const QUALITIES = {
  avif: [50, 55, 60, 65, 70, 75, 80, 85, 90, 95],
  webp: [80, 84, 88, 90, 92, 94, 96, 98],
};
const ENCODE = {
  // 4:4:4 (sharp's default for AVIF): the screenshots are mostly text.
  avif: (img, q) => img.avif({ quality: q, effort: 5, chromaSubsampling: "4:4:4" }),
  // WebP is always 4:2:0; smartSubsample keeps coloured edges sharper.
  webp: (img, q) => img.webp({ quality: q, effort: 6, smartSubsample: true }),
};
const JOBS = 4; // sources encoded at once

const args = process.argv.slice(2);
const force = args.includes("--force");
const reportTo = args.find((a) => a.startsWith("--report="))?.slice(9);
const wanted = args.filter((a) => !a.startsWith("--"));

const sources = [];
const walk = (dir) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) {
      if (p !== OUT) walk(p);
    } else if (p.endsWith(".webp")) sources.push(p);
  }
};
walk(ROOT);

const md5 = (file) => createHash("md5").update(readFileSync(file)).digest("hex").slice(0, 8);
const rgb = (input) => sharp(input).removeAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });

// The scores of an encode against the reference pixels.
async function score(buf, ref) {
  const dec = await rgb(buf);
  const { width: w, height: h } = ref.info;
  return {
    ssim: ssim(ref.data, dec.data, w, h),
    ssimRGB: Math.min(...[0, 1, 2].map((c) => ssim(ref.data, dec.data, w, h, c))),
    ...pixelDiff(ref.data, dec.data),
  };
}

// The lowest quality in QUALITIES[format] whose luma SSIM passes (a binary
// search: SSIM rises with quality), or the highest, flagged, if none does.
async function encode(format, base, ref) {
  const qs = QUALITIES[format];
  const tried = new Map();
  const at = async (i) => {
    if (!tried.has(i)) {
      const buf = await ENCODE[format](sharp(base), qs[i]).toBuffer();
      const dec = await rgb(buf);
      tried.set(i, { buf, q: qs[i], ssim: ssim(ref.data, dec.data, ref.info.width, ref.info.height) });
    }
    return tried.get(i);
  };
  let lo = 0;
  let hi = qs.length - 1;
  if ((await at(hi)).ssim < MIN_SSIM) return { ...(await at(hi)), ...(await score((await at(hi)).buf, ref)), failed: true };
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((await at(mid)).ssim >= MIN_SSIM) hi = mid;
    else lo = mid + 1;
  }
  const pick = await at(lo);
  return { ...pick, ...(await score(pick.buf, ref)) };
}

const manifest = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, "utf8")) : {};
const next = {};
const report = [];
mkdirSync(OUT, { recursive: true });

async function run(file) {
  const hash = md5(file);
  const meta = await sharp(file).metadata();
  const widths = WIDTHS[meta.width];
  if (!widths) throw new Error(`${file}: ${meta.width} px wide; lib/shotWidths.js has no widths for that`);
  const named = wanted.length && wanted.some((s) => file.includes(`/${s}`));
  if (manifest[hash] && !force && !named) {
    next[hash] = manifest[hash];
    return;
  }
  if (next[hash] !== undefined) return; // the same image under two names (a card shot that is also the hero)
  next[hash] = null;
  const entry = [];
  for (const w of widths) {
    const full = w === meta.width;
    const base = await sharp(file).resize(full ? {} : { width: w, kernel: "lanczos3" }).png().toBuffer();
    const ref = await rgb(base);
    const webp = full ? { buf: readFileSync(file), q: "source", ssim: 1, ssimRGB: 1, max: 0, mean: 0 } : await encode("webp", base, ref);
    const avif = await encode("avif", base, ref);
    const useAvif = !avif.failed && avif.buf.length < webp.buf.length;
    if (webp.failed) throw new Error(`${file} @${w}: no WebP quality reaches SSIM ${MIN_SSIM}`);
    if (!full) writeFileSync(`${OUT}/${hash}-${w}.webp`, webp.buf);
    const avifPath = `${OUT}/${hash}-${w}.avif`;
    if (useAvif) writeFileSync(avifPath, avif.buf);
    else if (existsSync(avifPath)) unlinkSync(avifPath);
    entry.push(`${w}${useAvif ? "a" : full ? "o" : "w"}`);
    const row = (x) => ({ bytes: x.buf.length, q: x.q, ssim: x.ssim, ssimRGB: x.ssimRGB, max: x.max, mean: x.mean, failed: !!x.failed });
    report.push({ file: file.slice(ROOT.length + 1), hash, w, source: statSync(file).size, webp: row(webp), avif: row(avif), served: useAvif ? "avif" : full ? "original" : "webp" });
    const kb = (b) => `${(b / 1024).toFixed(1)} KB`;
    console.log(
      `${file.slice(ROOT.length + 1).padEnd(40)} ${String(w).padStart(4)}  webp q${webp.q} ${kb(webp.buf.length)} ssim ${webp.ssim.toFixed(4)}  avif q${avif.q} ${kb(avif.buf.length)} ssim ${avif.ssim.toFixed(4)}${avif.failed ? " FAILED" : ""}  → ${useAvif ? "avif" : "webp"}`
    );
  }
  next[hash] = entry.join(" ");
}

const queue = [...sources];
await Promise.all(Array.from({ length: JOBS }, async () => {
  while (queue.length) await run(queue.shift());
}));

// The widths each list keeps: a file only if it's smaller than every wider
// one kept (widest first).
const prune = (items) => {
  const kept = [];
  let lightest = Infinity;
  for (const it of [...items].reverse()) {
    if (it.bytes < lightest) {
      kept.unshift(it);
      lightest = it.bytes;
    }
  }
  return kept;
};
const sourceOf = Object.fromEntries(sources.map((f) => [md5(f), f]));
for (const [hash, raw] of Object.entries(next)) {
  if (typeof raw !== "string") continue; // pruned on an earlier run
  const tokens = raw.split(" ").map((t) => ({ w: Number(t.slice(0, -1)), kind: t.slice(-1) }));
  const fileOf = ({ w, kind }) => (kind === "o" ? sourceOf[hash] : `${OUT}/${hash}-${w}.${kind === "a" ? "avif" : "webp"}`);
  const max = tokens.at(-1).w;
  const avif = prune(tokens.map((t) => ({ ...t, bytes: statSync(fileOf(t)).size })));
  const webp = prune(tokens.map(({ w }) => ({ w, kind: w === max ? "o" : "w", bytes: statSync(fileOf({ w, kind: w === max ? "o" : "w" })).size })));
  next[hash] = [avif.map((t) => `${t.w}${t.kind}`).join(" "), webp.map((t) => t.w).join(" ")];
}

// Files no list names: a shot's that's gone, or a width pruned.
const named = new Set();
for (const [hash, [avif, webp]] of Object.entries(next)) {
  for (const t of avif.split(" ")) if (!t.endsWith("o")) named.add(`${hash}-${t.slice(0, -1)}.${t.endsWith("a") ? "avif" : "webp"}`);
  const ws = webp.split(" ");
  for (const w of ws.slice(0, -1)) named.add(`${hash}-${w}.webp`);
}
for (const f of readdirSync(OUT)) if (!named.has(f)) unlinkSync(`${OUT}/${f}`);

writeFileSync(MANIFEST, `${JSON.stringify(Object.fromEntries(Object.entries(next).sort()), null, 1)}\n`);
if (reportTo) writeFileSync(reportTo, JSON.stringify(report, null, 1));
await check();

// Every variant decodes, is the width its name says and carries no metadata.
async function check() {
  const files = readdirSync(OUT);
  for (const f of files) {
    const m = await sharp(`${OUT}/${f}`).metadata();
    const w = Number(f.split("-")[1].split(".")[0]);
    if (m.width !== w) throw new Error(`${f}: ${m.width} px wide`);
    if (m.exif || m.icc || m.xmp || m.iptc) throw new Error(`${f}: carries metadata`);
  }
  const bytes = files.reduce((s, f) => s + statSync(join(OUT, f)).size, 0);
  console.log(`${files.length} variants, ${(bytes / 1024).toFixed(0)} KB, no metadata`);
}
