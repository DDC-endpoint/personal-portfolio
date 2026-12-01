import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import MANIFEST from "../../lib/shots.json";
import { WIDTHS } from "../../lib/shotWidths.js";
import { shotAtLeast, shotSources } from "../../lib/shots.js";

// The project shots' sized copies (scripts/optimize-shots.mjs → lib/shots.json,
// public/projects/sized). A shot changed without a re-run would have no entry,
// so its <picture> would quietly lose its srcset: this catches it.
const sources = [];
const walk = (dir) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) {
      if (e.name !== "sized") walk(p);
    } else if (p.endsWith(".webp")) sources.push(p);
  }
};
walk("public/projects");
const hashOf = (file) => createHash("md5").update(readFileSync(file)).digest("hex").slice(0, 8);

test("every shot has its sized copies, as its two lists name them, on disk", () => {
  expect(sources.length).toBeGreaterThan(40);
  for (const file of sources) {
    const hash = hashOf(file);
    const entry = MANIFEST[hash];
    expect(entry, `${file}: run npm run optimize-shots`).toBeTruthy();
    const [avif, webp] = entry;
    const aw = avif.split(" ").map((t) => Number(t.slice(0, -1)));
    const ww = webp.split(" ").map(Number);
    // Each list is some of the source's widths, ascending, ending on its own.
    const widths = Object.values(WIDTHS).find((list) => list.at(-1) === ww.at(-1));
    expect(widths, file).toBeTruthy();
    for (const list of [aw, ww]) {
      expect(list.every((w) => widths.includes(w)), file).toBe(true);
      expect([...list].sort((a, b) => a - b)).toEqual(list);
      expect(list.at(-1)).toBe(widths.at(-1));
    }
    for (const t of avif.split(" ")) {
      const w = t.slice(0, -1);
      expect("awo").toContain(t.slice(-1));
      if (t.endsWith("a")) expect(existsSync(`public/projects/sized/${hash}-${w}.avif`), `${hash}-${w}.avif`).toBe(true);
      if (t.endsWith("w")) expect(existsSync(`public/projects/sized/${hash}-${w}.webp`), `${hash}-${w}.webp`).toBe(true);
    }
    for (const w of ww.slice(0, -1)) expect(existsSync(`public/projects/sized/${hash}-${w}.webp`), `${hash}-${w}.webp`).toBe(true);
  }
});

test("nothing in sized/ that no shot names", () => {
  const live = new Set(Object.keys(MANIFEST));
  for (const f of readdirSync("public/projects/sized")) expect(live.has(f.split("-")[0]), f).toBe(true);
});

test("srcsets: the AVIF source takes each width's smaller file; the WebP ends on the original", () => {
  const [hash, [avifList, webpList]] = Object.entries(MANIFEST).find(([, [a]]) => /w( |$)/.test(a) || a.endsWith("o")) ?? Object.entries(MANIFEST)[0];
  const url = `/projects/x.webp?v=${hash}`;
  const { avif, webp } = shotSources(url);
  const file = (w, ext) => `/projects/sized/${hash}-${w}.${ext}`;
  expect(avif.split(", ")).toEqual(
    avifList.split(" ").map((t) => {
      const w = t.slice(0, -1);
      return `${t.endsWith("a") ? file(w, "avif") : t.endsWith("o") ? url : file(w, "webp")} ${w}w`;
    })
  );
  const ww = webpList.split(" ");
  expect(webp.split(", ")).toEqual(ww.map((w, i) => `${i === ww.length - 1 ? url : file(w, "webp")} ${w}w`));
});

test("no hash, or one with no entry: no srcsets, and shotAtLeast keeps the URL", () => {
  expect(shotSources("/projects/x.webp")).toBeNull();
  expect(shotSources("/projects/x.webp?v=00000000")).toBeNull();
  expect(shotAtLeast("/projects/x.webp", 300)).toBe("/projects/x.webp");
});

test("shotAtLeast: the smallest WebP at least that wide, else the original", () => {
  const [hash, [, webpList]] = Object.entries(MANIFEST).find(([, [, w]]) => w.split(" ").length > 2);
  const ww = webpList.split(" ").map(Number);
  const url = `/projects/x.webp?v=${hash}`;
  expect(shotAtLeast(url, 1)).toBe(`/projects/sized/${hash}-${ww[0]}.webp`);
  expect(shotAtLeast(url, ww[0] + 1)).toBe(`/projects/sized/${hash}-${ww[1]}.webp`);
  expect(shotAtLeast(url, ww.at(-2) + 1)).toBe(url);
});
