// Every image (and model) Home downloads over a full visit, by URL and bytes:
// a cold load, then a stepped scroll to the bottom, desktop and phone.
// usage: node home-image-bytes.mjs <base-url> [path=/]
import { chromium } from "@playwright/test";

const [baseA, path = "/"] = process.argv.slice(2);
const base = baseA.replace(/\/$/, "");
const browser = await chromium.launch({ channel: "chromium", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11"] });
for (const [label, opts] of [
  ["desktop 1366×768", { viewport: { width: 1366, height: 768 } }],
  ["phone 392×751 @2.75", { viewport: { width: 392, height: 751 }, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true }],
]) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Network.enable");
  const reqs = new Map();
  cdp.on("Network.responseReceived", (e) => reqs.set(e.requestId, { type: e.type, url: e.response.url.replace(base, ""), mime: e.response.mimeType, size: 0 }));
  cdp.on("Network.loadingFinished", (e) => { const r = reqs.get(e.requestId); if (r) r.size = e.encodedDataLength; });
  await page.goto(base + path, { waitUntil: "load" });
  await page.waitForFunction(() => document.querySelector("[data-curtain]")?.dataset.curtain === "idle", null, { timeout: 60000 });
  await page.waitForTimeout(2000);
  for (;;) {
    const done = await page.evaluate(() => { scrollBy(0, innerHeight * 0.6); return scrollY + innerHeight >= document.documentElement.scrollHeight - 2; });
    await page.waitForTimeout(350);
    if (done) break;
  }
  await page.waitForTimeout(3000);
  const imgs = [...reqs.values()].filter((r) => r.type === "Image" || /\.(glb|webp|avif|jpe?g|png)(\?|$)/.test(r.url));
  const total = imgs.reduce((s, r) => s + r.size, 0);
  console.log(`\n${label}: ${imgs.length} images/models, ${Math.round(total / 1024)} KiB`);
  for (const r of imgs.sort((a, b) => b.size - a.size)) console.log(`   ${String(Math.round(r.size / 1024)).padStart(4)} KiB ${r.mime.padEnd(11)} ${decodeURIComponent(r.url).slice(0, 110)}`);
  await ctx.close();
}
await browser.close();
