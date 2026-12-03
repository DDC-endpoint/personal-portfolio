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
    expect(entry?.rev, `${f}: run npm run optimize-photo-sizes`).toMatch(/^[0-9a-f]{6}$/);
    const tokens = entry.widths.split(" ");
    const ws = tokens.map((t) => Number(t.slice(0, -1)));
    expect(ws.every((w) => PHOTO_WIDTHS.includes(w))).toBe(true);
    expect([...ws].sort((a, b) => a - b)).toEqual(ws);
    expect(ws.at(-1)).toBe(1600);
    for (const t of tokens) {
      const w = t.slice(0, -1);
      const name = `${hash}-${entry.rev}-${w}`;
      expect(existsSync(`${DIR}/sized/${name}.webp`), `${name}.webp`).toBe(true);
      expect(existsSync(`${DIR}/sized/${name}.avif`), `${name}.avif`).toBe(t.endsWith("a"));
    }
  }
});

test("nothing in sized/ that no photo names (an old encode's copies included)", () => {
  const live = new Set(Object.entries(MANIFEST).map(([hash, { rev }]) => `${hash}-${rev}`));
  for (const f of readdirSync(`${DIR}/sized`)) expect(live.has(f.split("-").slice(0, 2).join("-")), f).toBe(true);
});

test("the copies are the width their name says and carry no metadata", async () => {
  for (const f of readdirSync(`${DIR}/sized`)) {
    const m = await sharp(`${DIR}/sized/${f}`).metadata();
    expect(m.width, f).toBe(Number(f.split("-")[2].split(".")[0]));
    expect(m.exif || m.icc || m.xmp || m.iptc || m.orientation, f).toBeFalsy();
  }
});

test("srcsets: the AVIF source takes each width's marked file, the img every WebP; none without an entry", () => {
  for (const [hash, { rev, widths }] of Object.entries(MANIFEST)) {
    const { avif, webp } = photoSources(`/photography/x.jpg?v=${hash}`);
    const tokens = widths.split(" ");
    expect(avif.split(", ")).toEqual(tokens.map((t) => `/photography/sized/${hash}-${rev}-${t.slice(0, -1)}.${t.endsWith("a") ? "avif" : "webp"} ${t.slice(0, -1)}w`));
    expect(webp.split(", ")).toEqual(tokens.map((t) => `/photography/sized/${hash}-${rev}-${t.slice(0, -1)}.webp ${t.slice(0, -1)}w`));
  }
  expect(photoSources("/photography/x.jpg")).toBeNull();
});

test("a use's floor drops the narrower copies, never the widest", () => {
  const [hash, { widths }] = Object.entries(MANIFEST)[0];
  const ws = widths.split(" ").map((t) => Number(t.slice(0, -1)));
  const at = (min) => photoSources(`/photography/x.jpg?v=${hash}`, min).webp.split(", ").map((c) => Number(/ (\d+)w$/.exec(c)[1]));
  expect(at(0)).toEqual(ws);
  expect(at(640)).toEqual(ws.filter((w) => w >= 640));
  expect(at(99999)).toEqual([ws.at(-1)]);
});
