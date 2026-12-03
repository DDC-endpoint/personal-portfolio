// The image pass's sharpness check (2026-12-02), on two capture folders from
// shots-visual.mjs (A: the tree with the original shots, B: the sized
// copies). It opens each view again on <base> at the same scroll stops to
// find every shot's box, then reports:
// - per use (card, hero, wide, frame, phone, mosaic, more, row), B's
//   sharpness inside the boxes as a share of A's: the RMS of the luma's
//   Laplacian, area-weighted over every box at every stop (min is the worst
//   single box);
// - the largest channel difference outside every box (a layout or box shift
//   shows here; it must stay ≤ 1 level).
//
// usage: node shots-sharpness.mjs <base> <dirA> <dirB>
import { chromium } from "@playwright/test";
import { createRequire } from "node:module";
const sharp = createRequire(import.meta.url)("sharp");

const [base, A, B] = process.argv.slice(2);
const PAGES = ["/portfolio", "/work/aloys-travels", "/services"];
const CONFIGS = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true },
};
const STOPS = [0, 0.25, 0.5, 0.75, 1];

// In the page: each shot's use and on-screen box (CSS px, clipped to the
// viewport). The mosaic is one box, its window's.
const BOXES = () => {
  const use = (i) =>
    i.closest("[data-work-card]") ? "card"
    : i.matches("[data-zoom-target]") ? "hero"
    : i.closest("[data-wide-shot]") ? "wide"
    : i.closest("[data-phone-frame]") ? "phone"
    : i.closest("[data-mosaic]") ? "mosaic"
    : i.closest("[data-more-projects]") ? "more"
    : i.closest("[data-row-frame]") ? "row"
    : i.closest("[data-case-media]") ? "frame"
    : "other";
  const seen = new Set();
  const out = [];
  for (const i of document.querySelectorAll("img")) {
    if (!/\/projects\//.test(i.currentSrc)) continue;
    const el = i.closest("[data-mosaic] [class*='perspective']") ?? i;
    if (seen.has(el)) continue;
    seen.add(el);
    const r = el.getBoundingClientRect();
    out.push({ use: use(i), box: [r.left, r.top, r.right, r.bottom] });
  }
  return out;
};

const lap = (g, W, [x0, y0, x1, y1]) => {
  let s = 0, n = 0;
  for (let y = y0 + 1; y < y1 - 1; y++)
    for (let x = x0 + 1; x < x1 - 1; x++) {
      const i = y * W + x;
      const l = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - W] - g[i + W];
      s += l * l;
      n++;
    }
  return { s, n };
};

const browser = await chromium.launch();
const totals = {};
let outside = 0;
for (const [config, opts] of Object.entries(CONFIGS)) {
  for (const path of PAGES) {
    const ctx = await browser.newContext({ colorScheme: "light", reducedMotion: "reduce", ...opts });
    const page = await ctx.newPage();
    await page.goto(base + path, { waitUntil: "load", timeout: 90000 });
    await page.waitForFunction(() => document.querySelector("[data-curtain]")?.dataset.curtain === "idle", null, { timeout: 90000 });
    for (let i = 0; i < 200; i++) {
      const done = await page.evaluate(() => {
        const y = scrollY;
        scrollBy({ top: innerHeight * 0.6, behavior: "instant" });
        return scrollY === y;
      });
      await page.waitForTimeout(150);
      if (done) break;
    }
    for (const k of STOPS) {
      await page.evaluate((k) => scrollTo({ top: Math.round(k * (document.documentElement.scrollHeight - innerHeight)), behavior: "instant" }), k);
      await page.waitForTimeout(1500);
      const boxes = await page.evaluate(BOXES);
      const f = `${config}${path.replace(/\//g, "_")}_${k}.png`;
      const [a, b] = await Promise.all([A, B].map((d) => sharp(`${d}/${f}`).removeAlpha().raw().toBuffer({ resolveWithObject: true })));
      const [ga, gb] = await Promise.all([A, B].map((d) => sharp(`${d}/${f}`).greyscale().raw().toBuffer()));
      const { width: W, height: H } = a.info;
      const dpr = opts.deviceScaleFactor;
      // Device-pixel boxes, clipped to the screenshot.
      const px = boxes.map(({ use, box }) => ({
        use,
        box: [Math.max(0, Math.ceil(box[0] * dpr)), Math.max(0, Math.ceil(box[1] * dpr)), Math.min(W, Math.floor(box[2] * dpr)), Math.min(H, Math.floor(box[3] * dpr))],
      }));
      for (const { use, box } of px) {
        // Inset 3 px from the box's edges (the frame's border and rounding).
        const inner = [box[0] + 3, box[1] + 3, box[2] - 3, box[3] - 3];
        if ((inner[2] - inner[0]) * (inner[3] - inner[1]) < 4000 * dpr * dpr) continue;
        const la = lap(ga, W, inner);
        const lb = lap(gb, W, inner);
        const r = Math.sqrt(lb.s / lb.n) / Math.sqrt(la.s / la.n);
        const key = `${config} ${use}`;
        const t = (totals[key] ??= { a: 0, b: 0, min: Infinity, worst: "" });
        t.a += la.s;
        t.b += lb.s;
        if (r < t.min) Object.assign(t, { min: r, worst: `${path} @${k}` });
      }
      let max = 0;
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          if (px.some(({ box }) => x >= box[0] - 2 && x < box[2] + 2 && y >= box[1] - 2 && y < box[3] + 2)) continue;
          const o = (y * W + x) * 3;
          for (let c = 0; c < 3; c++) max = Math.max(max, Math.abs(a.data[o + c] - b.data[o + c]));
        }
      outside = Math.max(outside, max);
      if (max > 1) console.log(`${f}: ${max} levels outside the shots`);
    }
    await ctx.close();
  }
}
await browser.close();
for (const [key, t] of Object.entries(totals).sort()) console.log(`${key.padEnd(16)} sharpness ${Math.sqrt(t.b / t.a).toFixed(3)} of A (worst box ${t.min.toFixed(3)}, ${t.worst})`);
console.log(`outside the shots: max ${outside} levels`);
