// The Home share card, public/og.jpg (lib/shareImages.js): the V5 hero
// itself, captured at 1200×630 (at DPR 2, then scaled down, so the type stays
// crisp). The nav and the cursor are hidden; the HUD, the name, the hoodie
// and the 3D headset (?tier=full) stay. The viewport is 70 px taller than
// the card and the top 70 px (the nav's room) are cropped, so the HUD
// brackets sit evenly in the frame. sharp writes no metadata.
//
// Usage: node scripts/capture-og.mjs [origin]   (default https://damiandc.com;
//   e.g. http://localhost:4224 with `npm run dev` running)
// After a new card, bump the ?v= in lib/shareImages.js: social sites cache a
// share image by its URL.
//
// /services keeps its own card (public/og-services.jpg, from
// docs/v3/spike/og-cards.html by og-cards.cjs).
import { chromium } from "@playwright/test";
import sharp from "sharp";

const origin = (process.argv[2] || "https://damiandc.com").replace(/\/$/, "");
const W = 1200, H = 630, CROP = 70;

const browser = await chromium.launch({ args: ["--enable-gpu", "--ignore-gpu-blocklist"] });
try {
  const page = await browser.newPage({ viewport: { width: W, height: H + CROP }, deviceScaleFactor: 2, colorScheme: "light" });
  await page.goto(`${origin}/?tier=full`, { waitUntil: "networkidle", timeout: 60000 });
  await page.addStyleTag({
    content: "header, nav, .cursor-ring, .cursor-dot, [data-scroll-progress], nextjs-portal { display: none !important; } html, body { scrollbar-gutter: auto !important; }",
  });
  await page.waitForSelector('#top[data-arrival="done"]', { timeout: 30000 });
  await page.waitForTimeout(1500);
  const png = await page.screenshot({ clip: { x: 0, y: CROP, width: W, height: H } });
  const info = await sharp(png).resize(W, H).jpeg({ quality: 86, mozjpeg: true }).toFile("public/og.jpg");
  console.log(`public/og.jpg  ${info.width}×${info.height}  ${(info.size / 1024).toFixed(0)} KB`);
} finally {
  await browser.close();
}
