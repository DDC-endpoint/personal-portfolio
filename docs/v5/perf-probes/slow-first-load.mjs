// A cold first load per page on a slow link, at a phone viewport, against a
// local production build: LCP (and its element), FCP, when the curtain
// lifts, and the bytes and requests by type.
//
// usage: node slow-first-load.mjs <base-url> [paths=/,/portfolio,/services,/privacy] [cpu=4]
// The link is Chrome DevTools' "Slow 4G" preset (the old "Fast 3G"): 562.5 ms
// latency, 1.44 Mbps down, 675 kbps up. LINK="kbps,rttMs" overrides it.
// The viewport is the Redmi Note 8 Pro's (392 × 751 CSS px at 2.75×, touch).
// Each load is a fresh context (empty cache, no ddc-loaded flag).
import { chromium } from "@playwright/test";

const [baseA, pathsA = "/,/portfolio,/services,/privacy", cpuA = "4"] = process.argv.slice(2);
const base = baseA.replace(/\/$/, "");
const [kbps, rtt] = process.env.LINK ? process.env.LINK.split(",").map(Number) : [1440, 562.5];
const RUNS = +(process.env.RUNS || 1);
const browser = await chromium.launch({ channel: "chromium", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11"] });

const UA = "Mozilla/5.0 (Linux; Android 11; Redmi Note 8 Pro) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36";
for (const path of pathsA.split(",")) for (let run = 1; run <= RUNS; run++) {
  const ctx = await browser.newContext({ viewport: { width: 392, height: 751 }, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true, userAgent: UA });
  // CSS="…": overrides, for isolating an LCP fix.
  if (process.env.CSS) await ctx.addInitScript((css) => { const add = () => { const st = document.createElement("style"); st.textContent = css; (document.head || document.documentElement).appendChild(st); }; if (document.readyState !== "loading") add(); else document.addEventListener("DOMContentLoaded", add); }, process.env.CSS);
  await ctx.addInitScript(() => {
    window.__lcp = []; window.__cls = 0; window.__t = [];
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp.push({ t: e.startTime, size: e.size, el: e.element ? `${e.element.tagName.toLowerCase()}${e.element.id ? "#" + e.element.id : ""}${e.element.className && typeof e.element.className === "string" ? "." + e.element.className.trim().split(/\s+/).slice(0, 3).join(".") : ""}` : "?", url: (e.url || "").replace(location.origin, "").slice(0, 90), text: e.element?.textContent?.trim().slice(0, 40) || "" }); }).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: "layout-shift", buffered: true });
    new MutationObserver((ms) => { for (const m of ms) if (m.target.matches?.("[data-curtain]")) window.__t.push([Math.round(performance.now()), m.target.dataset.curtain]); }).observe(document, { attributes: true, subtree: true, attributeFilter: ["data-curtain"] });
  });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: rtt, downloadThroughput: (kbps * 1000) / 8, uploadThroughput: (675 * 1000) / 8 });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: +cpuA });
  const bytes = new Map(); // requestId -> {type, url, size}
  cdp.on("Network.responseReceived", (e) => bytes.set(e.requestId, { type: e.type, url: e.response.url, size: 0 }));
  cdp.on("Network.loadingFinished", (e) => { const b = bytes.get(e.requestId); if (b) b.size = e.encodedDataLength; });
  await page.goto(base + path, { waitUntil: "commit", timeout: 120000 });
  // Until the curtain is idle and the network has been quiet a while (or 40 s).
  const t0 = Date.now();
  await page.waitForFunction(() => document.querySelector("[data-curtain]")?.dataset.curtain === "idle", null, { timeout: 60000 }).catch(() => {});
  await page.waitForLoadState("networkidle", { timeout: Math.max(1000, 40000 - (Date.now() - t0)) }).catch(() => {});
  await page.waitForTimeout(1500);
  const r = await page.evaluate(() => {
    const n = performance.getEntriesByType("navigation")[0];
    const fcp = performance.getEntriesByName("first-contentful-paint")[0]?.startTime;
    return { ttfb: n.responseStart, dcl: n.domContentLoadedEventEnd, load: n.loadEventEnd, fcp, lcp: window.__lcp, cls: window.__cls, curtain: window.__t };
  });
  const last = r.lcp.at(-1) || {};
  const by = {};
  let total = 0;
  for (const b of bytes.values()) { const k = b.type || "Other"; by[k] = by[k] || { n: 0, kb: 0 }; by[k].n++; by[k].kb += b.size / 1024; total += b.size; }
  const lift = r.curtain.find(([, s]) => s === "idle")?.[0];
  console.log(`\n${path}${RUNS > 1 ? ` #${run}` : ""}: TTFB ${Math.round(r.ttfb)} · FCP ${Math.round(r.fcp ?? -1)} · LCP ${Math.round(last.t ?? -1)} ms · curtain idle ${lift ?? "?"} ms · load ${Math.round(r.load)} · CLS ${r.cls.toFixed(3)}`);
  console.log(`   LCP element: ${last.el} ${last.url ? "url " + last.url : ""} ${last.text ? `"${last.text}"` : ""} (size ${last.size})`);
  if (r.lcp.length > 1) console.log(`   LCP candidates: ${r.lcp.map((e) => `${Math.round(e.t)} ${e.el}`).join(" → ")}`);
  console.log(`   bytes ${Math.round(total / 1024)} KiB over ${bytes.size} requests: ${Object.entries(by).sort((a, b) => b[1].kb - a[1].kb).map(([k, v]) => `${k} ${Math.round(v.kb)} KiB/${v.n}`).join(", ")}`);
  if (process.env.LIST) for (const b of [...bytes.values()].sort((a, c) => c.size - a.size).slice(0, 12)) console.log(`      ${Math.round(b.size / 1024)} KiB ${b.type} ${b.url.replace(base, "").slice(0, 100)}`);
  await ctx.close();
}
await browser.close();
