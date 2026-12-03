// Image bytes per page (the image pass, 2026-12-02): every in-scope page on
// desktop (1440×900, dpr 1) and the Redmi's phone (390×844, dpr 2.75), each
// in a fresh context (no cache). It waits for the curtain, reads the LCP and
// the images above the fold, then scrolls the whole page (so every lazy image
// loads) and reads every image again: the source it chose, its intrinsic and
// rendered sizes, its loading/decoding/fetchpriority, and the bytes each
// image response carried (the encoded body).
//
// usage: node image-bytes.mjs <base> <out.json> [path…]
//   e.g. node image-bytes.mjs http://localhost:4224 before.json
import { chromium } from "@playwright/test";
import { writeFileSync } from "node:fs";

const [BASE, OUT, ...only] = process.argv.slice(2);
const SLUGS = ["interact-district-3220", "aloys-travels", "ai-studio", "spades-solutions", "kahatagaha-graphite", "danella-de-cruz", "personal-dashboard", "portfolio"];
const PAGES = only.length ? only : ["/", "/portfolio", ...SLUGS.map((s) => `/work/${s}`), "/services", "/privacy"];
const CONFIGS = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true },
};

// In the page: every <img> with its source, sizes and attributes.
const READ = () =>
  [...document.querySelectorAll("img")].map((img) => {
    const r = img.getBoundingClientRect();
    const src = img.currentSrc || img.src;
    // The intrinsic width: a sized variant names it (…-640.avif), else the
    // decoded width (a plain src has no density correction).
    const m = /\/sized\/[0-9a-f]{8}-(\d+)\.(avif|webp)$/.exec(src.split("?")[0]);
    return {
      src: src.replace(location.origin, ""),
      intrinsic: m ? Number(m[1]) : img.naturalWidth,
      natural: [img.naturalWidth, img.naturalHeight],
      css: [img.offsetWidth, img.offsetHeight],
      box: [Math.round(r.width), Math.round(r.height)],
      top: Math.round(r.top + scrollY),
      fold: r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && r.width > 2,
      loading: img.getAttribute("loading"),
      decoding: img.getAttribute("decoding"),
      fetchpriority: img.getAttribute("fetchpriority"),
      sizes: img.getAttribute("sizes"),
      picture: img.parentElement?.tagName === "PICTURE",
      complete: img.complete,
    };
  });

const browser = await chromium.launch();
const result = {};
for (const [config, opts] of Object.entries(CONFIGS)) {
  for (const path of PAGES) {
    const ctx = await browser.newContext({ colorScheme: "light", ...opts });
    const page = await ctx.newPage();
    await page.addInitScript(() => {
      window.__lcp = [];
      new PerformanceObserver((l) => {
        for (const e of l.getEntries()) {
          const el = e.element;
          window.__lcp.push({ t: Math.round(e.startTime), size: e.size, url: e.url.replace(location.origin, ""), tag: el?.tagName, id: el?.id || el?.getAttribute?.("data-zoom-target") || el?.className?.toString().slice(0, 60) });
        }
      }).observe({ type: "largest-contentful-paint", buffered: true });
    });
    const images = new Map(); // url → { bytes, phase }
    let phase = "load";
    page.on("requestfinished", async (req) => {
      try {
        const res = await req.response();
        const type = res?.headers()["content-type"] ?? "";
        if (!type.startsWith("image/")) return;
        const { responseBodySize } = await req.sizes();
        const url = req.url().replace(BASE, "");
        if (!images.has(url)) images.set(url, { bytes: responseBodySize, type, phase });
      } catch {}
    });
    await page.goto(BASE + path, { waitUntil: "load", timeout: 90000 });
    await page.waitForFunction(() => document.querySelector("[data-curtain]")?.dataset.curtain === "idle", null, { timeout: 90000 });
    await page.waitForTimeout(2500);
    const lcp = await page.evaluate(() => window.__lcp.at(-1));
    const fold = (await page.evaluate(READ)).filter((i) => i.fold);
    const foldBytes = [...images.values()].reduce((s, i) => s + i.bytes, 0);
    phase = "scroll";
    // Down the whole page in steps (pins included), then settle.
    for (let i = 0; i < 400; i++) {
      const done = await page.evaluate(() => {
        const before = scrollY;
        scrollBy({ top: innerHeight * 0.6, behavior: "instant" });
        return scrollY === before;
      });
      await page.waitForTimeout(250);
      if (done) break;
    }
    await page.waitForTimeout(2000);
    const all = await page.evaluate(READ);
    await page.waitForTimeout(500);
    const list = [...images.entries()].map(([url, v]) => ({ url, ...v }));
    const total = list.reduce((s, i) => s + i.bytes, 0);
    result[`${config} ${path}`] = { config, path, total, foldBytes, lcp, lcpBytes: images.get(lcp?.url)?.bytes ?? null, fold, all, requests: list };
    console.log(`${config.padEnd(7)} ${path.padEnd(32)} total ${(total / 1024).toFixed(0).padStart(5)} KB  load ${(foldBytes / 1024).toFixed(0).padStart(5)} KB  ${list.length} imgs  LCP ${lcp?.tag ?? "-"} ${lcp?.url || lcp?.id || ""} ${lcp?.t ?? ""}ms ${images.get(lcp?.url)?.bytes ?? ""}`);
    await ctx.close();
  }
}
await browser.close();
writeFileSync(OUT, JSON.stringify(result, null, 1));
