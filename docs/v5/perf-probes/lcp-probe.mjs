// The LCP candidates of a cold first visit, in order, at a desktop viewport
// (Lighthouse's desktop size, unthrottled), and when the curtain went idle.
// For isolating LCP fixes with CSS overrides before building them.
// usage: node lcp-probe.mjs <base-url> [paths=/portfolio] [runs=3]
//   CSS="…" injects overrides; W,H the viewport (default 1350 × 940)
import { chromium } from "@playwright/test";

const [baseA, pathsA = "/portfolio", runsA = "3"] = process.argv.slice(2);
const base = baseA.replace(/\/$/, "");
const browser = await chromium.launch({ channel: "chromium", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11"] });
for (const path of pathsA.split(",")) {
  const lcps = [];
  for (let i = 0; i < +runsA; i++) {
    const ctx = await browser.newContext({ viewport: { width: +(process.env.W || 1350), height: +(process.env.H || 940) } });
    if (process.env.CSS) await ctx.addInitScript((css) => { const add = () => { const st = document.createElement("style"); st.textContent = css; (document.head || document.documentElement).appendChild(st); }; if (document.readyState !== "loading") add(); else document.addEventListener("DOMContentLoaded", add); }, process.env.CSS);
    await ctx.addInitScript(() => {
      window.__lcp = []; window.__idle = null;
      new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp.push([Math.round(e.startTime), e.size, e.element ? e.element.tagName + (e.element.alt ? ` "${e.element.alt.slice(0, 40)}"` : ` "${(e.element.textContent || "").trim().slice(0, 40)}"`) : "?"]); }).observe({ type: "largest-contentful-paint", buffered: true });
      new MutationObserver(() => { const c = document.querySelector("[data-curtain]"); if (c?.dataset.curtain === "idle" && window.__idle === null) window.__idle = Math.round(performance.now()); }).observe(document, { attributes: true, subtree: true, attributeFilter: ["data-curtain"] });
    });
    const page = await ctx.newPage();
    await page.goto(base + path, { waitUntil: "load" });
    await page.waitForTimeout(5000);
    const r = await page.evaluate(() => ({ lcp: window.__lcp, idle: window.__idle }));
    lcps.push(r.lcp.at(-1)?.[0]);
    console.log(`${path} #${i + 1}: curtain idle ${r.idle} ms; LCP ${r.lcp.map(([t, s, el]) => `${t} ms ${s}px² ${el}`).join(" → ")}`);
    await ctx.close();
  }
  console.log(`${path}: final LCP ${lcps.join(", ")} ms`);
}
await browser.close();
