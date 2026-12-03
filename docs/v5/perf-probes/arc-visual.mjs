// Frame-matched screenshots of Home's Selected Work (the arc's textures, the
// DOM cards of the phone deck) at fixed scroll progress (reduced motion only on
// the lite deck: the arc is off under it), every
// texture decoded and faded in before each shot. Run it on the tree before and
// after a change, then diff: per shot the max and mean channel difference, and
// the share of pixels off by more than 8 levels.
//
// usage: node arc-visual.mjs capture <base> <outdir>
//        node arc-visual.mjs diff <dirA> <dirB>
import { chromium } from "@playwright/test";
import { createRequire } from "node:module";
import { mkdirSync, readdirSync } from "node:fs";
const sharp = createRequire(import.meta.url)("sharp");

const [mode, ...rest] = process.argv.slice(2);
const CONFIGS = {
  "desktop-full": { tier: "full", opts: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 } },
  "phone-lite": { tier: "lite", opts: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true } },
  "phone-full": { tier: "full", opts: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true } },
};
const STOPS = [0.05, 0.25, 0.45, 0.65, 0.85, 0.99];

if (mode === "capture") {
  const [base, out] = rest;
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ channel: "chromium", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11"] });
  for (const [name, { tier, opts }] of Object.entries(CONFIGS)) {
    const ctx = await browser.newContext({ colorScheme: "light", reducedMotion: tier === "full" ? "no-preference" : "reduce", ...opts });
    const page = await ctx.newPage();
    await page.goto(`${base}/?tier=${tier}`, { waitUntil: "load", timeout: 90000 });
    await page.waitForFunction(() => document.querySelector("[data-curtain]")?.dataset.curtain === "idle", null, { timeout: 90000 });
    for (const p of STOPS) {
      await page.evaluate((p) => {
        const t = document.querySelector("#work [data-arc-track]");
        const top = t.getBoundingClientRect().top + scrollY;
        scrollTo({ top: Math.round(top + p * (t.offsetHeight - innerHeight)), behavior: "instant" });
      }, p);
      await page.waitForTimeout(4000);
      await page.screenshot({ path: `${out}/${name}_${p}.png`, caret: "hide" });
    }
    await ctx.close();
  }
  await browser.close();
} else if (mode === "diff") {
  const [a, b] = rest;
  let worst = 0;
  for (const f of readdirSync(a).filter((f) => f.endsWith(".png"))) {
    const [A, B] = await Promise.all([a, b].map((d) => sharp(`${d}/${f}`).removeAlpha().raw().toBuffer({ resolveWithObject: true })));
    if (A.info.width !== B.info.width || A.info.height !== B.info.height) {
      console.log(`${f}: sizes differ`);
      worst = 255;
      continue;
    }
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
    }
    worst = Math.max(worst, max);
    console.log(`${f.padEnd(28)} max ${String(max).padStart(3)}  mean ${(sum / A.data.length).toFixed(3)}  >8: ${((off / (A.data.length / 3)) * 100).toFixed(3)}%`);
  }
  console.log(`worst max diff: ${worst}`);
}
