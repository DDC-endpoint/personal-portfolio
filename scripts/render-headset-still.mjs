// V5 hero: renders the headset's still (public/hero/headset-still.webp), the
// fallback that every visitor without the live 3D gets (no WebGL, reduced
// motion, a weak device, no JS): the wireframe at rest, alone, on a
// transparent background, framed exactly like the photo stage (4:5).
//
// Usage: start `npm run dev`, then `npm run headset-still`
// (BASE_URL overrides http://localhost:4224). ?still=1 is development-only
// (lib/headsetFit.js → sceneFlags): it hides the photo and the HUD and draws
// the headset whole at once, with no scan and an empty trail.
//
// The window is sized so the stage is 1000 × 1250 CSS px at a pixel ratio of
// 1 (desktop layout: the stage is min(100svh − 104px, 57.5vw) tall), in the
// light theme; the dark theme brightens the still with a CSS filter
// (components/Hero.jsx). sharp writes no metadata unless asked to.

import sharp from "sharp";
import { chromium } from "@playwright/test";
import { fileURLToPath } from "node:url";

const BASE = process.env.BASE_URL || "http://localhost:4224";
const OUT = fileURLToPath(new URL("../public/hero/headset-still.webp", import.meta.url));
const STAGE = { width: 1000, height: 1250 };
const VIEWPORT = { width: 2200, height: STAGE.height + 104 };

const browser = await chromium.launch({ headless: true });
try {
  const ctx = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1, colorScheme: "light" });
  const page = await ctx.newPage();
  await page.addInitScript(() => localStorage.setItem("theme", "light"));
  await page.goto(`${BASE}/?tier=full&still=1`);
  await page.waitForSelector("[data-hero][data-still] [data-hero-stage][data-headset=drawn]", { timeout: 60_000 });
  // Only the stage's canvas paints: no page background, nothing else.
  await page.addStyleTag({
    content: `html, body { background: transparent !important; transition: none !important; }
      body * { visibility: hidden !important; }
      [data-stage], [data-stage] * { visibility: visible !important; }`,
  });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const clip = await page.locator("[data-hero-stage]").boundingBox();
  if (Math.round(clip.width) !== STAGE.width || Math.round(clip.height) !== STAGE.height) {
    throw new Error(`stage is ${clip.width} × ${clip.height}, expected ${STAGE.width} × ${STAGE.height}`);
  }
  const png = await page.screenshot({ omitBackground: true, clip });
  const info = await sharp(png).webp({ lossless: true, effort: 6 }).toFile(OUT);
  console.log(`wrote ${OUT} (${info.width} × ${info.height}, ${info.size} bytes)`);
} finally {
  await browser.close();
}
