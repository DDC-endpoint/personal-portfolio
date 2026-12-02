import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import sharp from "sharp";
import { expect, test } from "vitest";
import MANIFEST from "../../lib/photos.json";
import { PHOTO_WIDTHS } from "../../lib/photoWidths.js";
import { photoSources } from "../../lib/photos.js";

// The Lens photos' sized copies (scripts/optimize-photo-sizes.mjs →
// lib/photos.json, public/photography/sized).
const DIR = "public/photography";
const sources = readdirSync(DIR).filter((f) => f.endsWith(".jpg"));
const hashOf = (f) => createHash("md5").update(readFileSync(`${DIR}/${f}`)).digest("hex").slice(0, 8);

test("every photo has an entry; each width is on disk, its AVIF where marked", () => {
  expect(sources.length).toBe(10);
  for (const f of sources) {
    const hash = hashOf(f);
    const entry = MANIFEST[hash];
    expect(entry, `${f}: run npm run optimize-photo-sizes`).toBeTruthy();
    const tokens = entry.split(" ");
    const ws = tokens.map((t) => Number(t.slice(0, -1)));
    expect(ws.every((w) => PHOTO_WIDTHS.includes(w))).toBe(true);
    expect([...ws].sort((a, b) => a - b)).toEqual(ws);
    expect(ws.at(-1)).toBe(1600);
    for (const t of tokens) {
      const w = t.slice(0, -1);
      expect(existsSync(`${DIR}/sized/${hash}-${w}.webp`), `${hash}-${w}.webp`).toBe(true);
      expect(existsSync(`${DIR}/sized/${hash}-${w}.avif`), `${hash}-${w}.avif`).toBe(t.endsWith("a"));
    }
  }
});

test("nothing in sized/ that no photo names", () => {
  const live = new Set(Object.keys(MANIFEST));
  for (const f of readdirSync(`${DIR}/sized`)) expect(live.has(f.split("-")[0]), f).toBe(true);
});

test("the copies are the width their name says and carry no metadata", async () => {
  for (const f of readdirSync(`${DIR}/sized`)) {
    const m = await sharp(`${DIR}/sized/${f}`).metadata();
    expect(m.width, f).toBe(Number(f.split("-")[1].split(".")[0]));
    expect(m.exif || m.icc || m.xmp || m.iptc, f).toBeFalsy();
  }
});

test("srcsets: the AVIF source takes each width's marked file, the img every WebP; none without an entry", () => {
  for (const [hash, entry] of Object.entries(MANIFEST)) {
    const { avif, webp } = photoSources(`/photography/x.jpg?v=${hash}`);
    const tokens = entry.split(" ");
    expect(avif.split(", ")).toEqual(tokens.map((t) => `/photography/sized/${hash}-${t.slice(0, -1)}.${t.endsWith("a") ? "avif" : "webp"} ${t.slice(0, -1)}w`));
    expect(webp.split(", ")).toEqual(tokens.map((t) => `/photography/sized/${hash}-${t.slice(0, -1)}.webp ${t.slice(0, -1)}w`));
  }
  expect(photoSources("/photography/x.jpg")).toBeNull();
});
