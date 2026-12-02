import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import MANIFEST from "../../lib/shots.json";
import { WIDTHS } from "../../lib/shotWidths.js";
import { FULL, SIZES, scaledSizes, shotAtLeast, shotSources } from "../../lib/shots.js";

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
    const wt = webp.split(" ");
    const ww = wt.map((t) => parseInt(t, 10));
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
    // Every WebP width is a copy on disk but the last, unless marked w.
    wt.forEach((t, i) => {
      const copy = i < wt.length - 1 || t.endsWith("w");
      expect(existsSync(`public/projects/sized/${hash}-${ww[i]}.webp`), `${hash}-${t}.webp`).toBe(copy);
    });
  }
});

test("nothing in sized/ that no shot names", () => {
  const live = new Set(Object.keys(MANIFEST));
  for (const f of readdirSync("public/projects/sized")) expect(live.has(f.split("-")[0]), f).toBe(true);
});

const file = (hash, w, ext) => `/projects/sized/${hash}-${w}.${ext}`;
const expected = (hash, url, [avifList, webpList]) => {
  const wt = webpList.split(" ");
  return {
    avif: avifList.split(" ").map((t) => {
      const w = t.slice(0, -1);
      return `${t.endsWith("a") ? file(hash, w, "avif") : t.endsWith("o") ? url : file(hash, w, "webp")} ${w}w`;
    }),
    webp: wt.map((t, i) => `${i < wt.length - 1 || t.endsWith("w") ? file(hash, parseInt(t, 10), "webp") : url} ${parseInt(t, 10)}w`),
  };
};

test("srcsets: the AVIF source takes each width's smaller file; the WebP ends on the original or its re-encode", () => {
  for (const [hash, entry] of Object.entries(MANIFEST)) {
    const url = `/projects/x.webp?v=${hash}`;
    const { avif, webp } = shotSources(url);
    const want = expected(hash, url, entry);
    expect(avif.split(", ")).toEqual(want.avif);
    expect(webp.split(", ")).toEqual(want.webp);
  }
});

test("FULL: the original alone, no AVIF (the hero, wide shot and frame)", () => {
  for (const [hash, [, webpList]] of Object.entries(MANIFEST)) {
    const url = `/projects/x.webp?v=${hash}`;
    const { avif, webp } = shotSources(url, FULL);
    expect(avif).toBeNull();
    expect(webp).toBe(`${url} ${parseInt(webpList.split(" ").at(-1), 10)}w`);
  }
  expect([SIZES.hero, SIZES.wide, SIZES.frame]).toEqual([FULL, FULL, FULL]);
});

test("scaledSizes: each rule's width times the factor, rounded up", () => {
  expect(scaledSizes([[1024, 34, -40], [null, 102, -48]], 1.5)).toBe("(min-width: 1024px) calc(51vw - 60px), calc(153vw - 72px)");
  expect(scaledSizes([[1580, 0, 336]], 1.25)).toBe("(min-width: 1580px) 420px");
  expect(scaledSizes([[null, 33.33, -45.5]], 1)).toBe("calc(33.4vw - 45px)");
});

test("no hash, or one with no entry: no srcsets, and shotAtLeast keeps the URL", () => {
  expect(shotSources("/projects/x.webp")).toBeNull();
  expect(shotSources("/projects/x.webp?v=00000000")).toBeNull();
  expect(shotAtLeast("/projects/x.webp", 300)).toBe("/projects/x.webp");
});

test("shotAtLeast: the smallest WebP at least that wide, else the widest", () => {
  const [hash, [, webpList]] = Object.entries(MANIFEST).find(([, [, w]]) => w.split(" ").length > 2);
  const wt = webpList.split(" ");
  const ww = wt.map((t) => parseInt(t, 10));
  const url = `/projects/x.webp?v=${hash}`;
  const widest = wt.at(-1).endsWith("w") ? file(hash, ww.at(-1), "webp") : url;
  expect(shotAtLeast(url, 1)).toBe(file(hash, ww[0], "webp"));
  expect(shotAtLeast(url, ww[0] + 1)).toBe(file(hash, ww[1], "webp"));
  expect(shotAtLeast(url, ww.at(-2) + 1)).toBe(widest);
  expect(shotAtLeast(url, 99999)).toBe(widest);
});
