// The Lens viewfinder photos' sharpness by served width (2026-12). For each
// viewport, every photo is drawn in the viewfinder's own <img> at each width
// of next's image list (the same /_next/image URLs next/image would ask for),
// then the photo's box is screenshotted at the drawn size and scored: the RMS
// of the luma's Laplacian (as shots-sharpness.mjs), as a share of what the
// page serves today (`auto`: the browser's own pick from the img's srcset
// and sizes). Also the bytes of each width, summed over the ten photos.
//
// `today` is the width the page served before the change (the reference):
// desktop,phone, default 640,828. After a change, the page's own pick is
// listed as "serves" and scored like any width.
//
// usage: node lens-sharpness.mjs <base> [widths=384,640,750,828,1080] [today=640,828]
import { chromium } from "@playwright/test";
import { createRequire } from "node:module";
const sharp = createRequire(import.meta.url)("sharp");

const [baseA, widthsArg = "384,640,750,828,1080", todayArg = "640,828"] = process.argv.slice(2);
const [TODAY_DESKTOP, TODAY_PHONE] = todayArg.split(",").map(Number);
const base = baseA.replace(/\/$/, "");
const WIDTHS = widthsArg.split(",").map(Number);
const CONFIGS = {
  "desktop 1440x900": { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  "desktop 1366x768": { viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 },
  "desktop 1920x1080 @1.25": { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1.25 },
  "desktop 1280x720": { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
  "desktop 1920x1080": { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 },
  "desktop 2560x1440": { viewport: { width: 2560, height: 1440 }, deviceScaleFactor: 1 },
  "phone 390x844 @2": { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  "phone 360x800 @3": { viewport: { width: 360, height: 800 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  "phone 390x844 @2.75": { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true },
};

const rms = async (buf) => {
  const { data, info } = await sharp(buf).removeAlpha().greyscale().raw().toBuffer({ resolveWithObject: true });
  const W = info.width;
  let s = 0, n = 0;
  for (let y = 1; y < info.height - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      const l = 4 * data[i] - data[i - 1] - data[i + 1] - data[i - W] - data[i + W];
      s += l * l;
      n++;
    }
  return Math.sqrt(s / n);
};

const browser = await chromium.launch();
for (const [label, opts] of Object.entries(CONFIGS)) {
  const ctx = await browser.newContext({ colorScheme: "light", ...opts });
  const page = await ctx.newPage();
  await page.goto(`${base}/?tier=lite`, { waitUntil: "load", timeout: 90000 });
  await page.waitForFunction(() => document.querySelector("[data-curtain]")?.dataset.curtain === "idle", null, { timeout: 90000 });
  await page.evaluate(() => document.querySelector("#lens").scrollIntoView({ block: "center", behavior: "instant" }));
  await page.waitForSelector("#lens[data-lens-mode=viewfinder] [data-photo] img", { state: "attached", timeout: 30000 });
  await page.waitForTimeout(2500);
  // The photos' original URLs (the hidden cache <img>s carry all ten).
  const photos = await page.evaluate(() => {
    const u = (s) => decodeURIComponent(new URL(s, location.href).searchParams.get("url"));
    const own = document.querySelector("#lens [data-photo] img");
    return { urls: [...document.querySelectorAll("#lens [hidden] img")].map((i) => u(i.currentSrc || i.src)), served: own.currentSrc, srcset: own.srcset, sizes: own.sizes };
  });
  const pick = Number(new URL(photos.served).searchParams.get("w"));
  const served = label.startsWith("phone") ? TODAY_PHONE : TODAY_DESKTOP;
  console.log(`\n${label}: serves w=${pick} (reference today: ${served}); sizes="${photos.sizes}"`);
  const box = async () => (await page.locator("#lens [data-photo]").boundingBox());
  const b = await box();
  console.log(`   photo box ${b.width.toFixed(0)}x${b.height.toFixed(0)} css px`);
  const score = {};
  const bytes = {};
  for (const w of [...new Set([served, pick, ...WIDTHS])]) {
    score[w] = [];
    bytes[w] = 0;
    for (const url of photos.urls) {
      const src = `/_next/image?url=${encodeURIComponent(url)}&w=${w}&q=75`;
      const size = await page.evaluate(async (src) => {
        const r = await fetch(src, { headers: { Accept: "image/avif,image/webp,image/*" } });
        return (await r.arrayBuffer()).byteLength;
      }, src);
      bytes[w] += size;
      await page.evaluate(async (src) => {
        const img = document.querySelector("#lens [data-photo] img");
        img.srcset = "";
        img.src = src;
        await img.decode();
      }, src);
      await page.waitForTimeout(250);
      const buf = await page.screenshot({ clip: await box(), animations: "disabled" });
      score[w].push(await rms(buf));
    }
  }
  for (const w of Object.keys(score).map(Number).sort((a, b) => a - b)) {
    const ratios = score[w].map((v, i) => v / score[served][i]);
    const mean = ratios.reduce((a, c) => a + c, 0) / ratios.length;
    console.log(`   w=${String(w).padStart(4)}${w === served ? " (today)" : w === pick ? " (serves)" : "         "}  sharpness ${mean.toFixed(3)} of today (min ${Math.min(...ratios).toFixed(3)})  ${(bytes[w] / 1024).toFixed(0)} KiB / 10 photos`);
  }
  await ctx.close();
}
await browser.close();
