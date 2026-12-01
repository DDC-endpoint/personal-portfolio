// The image pass's visual check (2026-12-02): screenshots of /portfolio, a
// case study and /services, desktop (1440×900, dpr 1) and phone (390×844,
// dpr 2.75), at five scroll stops, with reduced motion so nothing moves
// between runs; every image loaded before each shot. Run it on the tree
// before and after, then diff: per shot the max and mean channel difference
// and the share of pixels off by more than 8 levels, plus a diff image.
//
// usage: node shots-visual.mjs capture <base> <outdir>
//        node shots-visual.mjs diff <dirA> <dirB> <outdir>
import { chromium } from "@playwright/test";
import { createRequire } from "node:module";
import { mkdirSync, readdirSync } from "node:fs";
const sharp = createRequire(import.meta.url)("sharp");

const [mode, ...rest] = process.argv.slice(2);
const PAGES = ["/portfolio", "/work/aloys-travels", "/services"];
const CONFIGS = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true },
};
const STOPS = [0, 0.25, 0.5, 0.75, 1];
const name = (config, path, k) => `${config}${path.replace(/\//g, "_")}_${k}.png`;

if (mode === "capture") {
  const [base, out] = rest;
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  for (const [config, opts] of Object.entries(CONFIGS)) {
    for (const path of PAGES) {
      const ctx = await browser.newContext({ colorScheme: "light", reducedMotion: "reduce", ...opts });
      const page = await ctx.newPage();
      await page.goto(base + path, { waitUntil: "load", timeout: 90000 });
      await page.waitForFunction(() => document.querySelector("[data-curtain]")?.dataset.curtain === "idle", null, { timeout: 90000 });
      // Load every lazy image first (down the page and back).
      for (let i = 0; i < 200; i++) {
        const done = await page.evaluate(() => {
          const y = scrollY;
          scrollBy({ top: innerHeight * 0.6, behavior: "instant" });
          return scrollY === y;
        });
        await page.waitForTimeout(150);
        if (done) break;
      }
      await page.waitForFunction(() => [...document.querySelectorAll("img")].every((i) => i.complete), null, { timeout: 30000 });
      for (const k of STOPS) {
        await page.evaluate((k) => scrollTo({ top: Math.round(k * (document.documentElement.scrollHeight - innerHeight)), behavior: "instant" }), k);
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${out}/${name(config, path, k)}`, caret: "hide" });
      }
      await ctx.close();
    }
  }
  await browser.close();
} else if (mode === "diff") {
  const [a, b, out] = rest;
  mkdirSync(out, { recursive: true });
  let worst = 0;
  for (const f of readdirSync(a).filter((f) => f.endsWith(".png"))) {
    const [A, B] = await Promise.all([a, b].map((d) => sharp(`${d}/${f}`).removeAlpha().raw().toBuffer({ resolveWithObject: true })));
    if (A.info.width !== B.info.width || A.info.height !== B.info.height) {
      console.log(`${f}: sizes differ ${A.info.width}×${A.info.height} vs ${B.info.width}×${B.info.height}`);
      continue;
    }
    const d = Buffer.alloc(A.data.length);
    let max = 0, sum = 0, off = 0;
    for (let i = 0; i < A.data.length; i += 3) {
      let px = 0;
      for (let c = 0; c < 3; c++) {
        const v = Math.abs(A.data[i + c] - B.data[i + c]);
        sum += v;
        if (v > px) px = v;
      }
      if (px > max) max = px;
      if (px > 8) off++;
      d[i] = d[i + 1] = d[i + 2] = Math.min(255, px * 8);
    }
    worst = Math.max(worst, max);
    const n = A.data.length / 3;
    console.log(`${f.padEnd(40)} max ${String(max).padStart(3)}  mean ${(sum / A.data.length).toFixed(3)}  >8: ${((off / n) * 100).toFixed(3)}%`);
    if (max) await sharp(d, { raw: A.info }).png().toFile(`${out}/diff-${f}`);
  }
  console.log(`worst max ${worst}`);
}
