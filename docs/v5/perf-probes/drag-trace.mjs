// Phone: trace the first drag (or a scroll-into-view region) of a page and attribute every presented-frame gap > 40 ms.
// usage: node drag-trace.mjs <base> <path> [drags=2] [outRawPrefix]
//   AT=<selector>: scroll that element to 1.2 screens below the viewport first (FAQ entrance)

import { readFileSync, writeFileSync } from "node:fs";

import { chromium } from "@playwright/test";
const [base0, path = "/privacy", dragsA = "2", raw] = process.argv.slice(2);
const base = base0.replace(/\/$/, "");
const browser = await chromium.connectOverCDP("http://localhost:9222");
const ctx = browser.contexts()[0];
const page = ctx.pages().find((p) => p.url().startsWith("http://localhost")) || (await ctx.newPage());
await page.bringToFront();
const cdp = await ctx.newCDPSession(page);
if (process.env.INIT) await cdp.send("Page.enable"); // the phone's Chrome ignores new-document scripts without it
for (const f of (process.env.INIT || "").split(",").filter(Boolean)) await cdp.send("Page.addScriptToEvaluateOnNewDocument", { source: readFileSync(f, "utf8") });
await page.goto("about:blank").catch(() => {});
await page.goto(base + path, { waitUntil: "load", timeout: 90000 });
await page.waitForFunction(() => !document.querySelector(".morph-loader") && document.querySelector("[data-curtain]")?.dataset.curtain === "idle", null, { timeout: 90000 });
await page.waitForTimeout(2500);
if (process.env.AT) { await page.evaluate((s) => { const e = document.querySelector(s); scrollTo({ top: e.getBoundingClientRect().top + scrollY - innerHeight * 1.2, behavior: "instant" }); }, process.env.AT); await page.waitForTimeout(2000); }
if (process.env.LENS) { await page.evaluate(() => document.querySelector("#lens [data-viewfinder]")?.scrollIntoView({ block: "center", behavior: "instant" })); await page.waitForTimeout(3000); }
const vp = await page.evaluate(() => ({ w: innerWidth, h: innerHeight }));
const bs = await browser.newBrowserCDPSession();
const chunks = [];
bs.on("Tracing.dataCollected", (e) => chunks.push(...e.value));
const done = new Promise((r) => bs.once("Tracing.tracingComplete", r));
await bs.send("Tracing.start", { traceConfig: { includedCategories: ["devtools.timeline", "disabled-by-default-devtools.timeline", "blink.user_timing", "v8.execute", "viz", "benchmark", "cc", "gpu", "disabled-by-default-devtools.timeline.stack", "input", "latencyInfo", ...(process.env.INV ? ["disabled-by-default-devtools.timeline.invalidationTracking"] : [])], excludedCategories: ["*"] }, transferMode: "ReportEvents" });
await page.waitForTimeout(300);
await page.evaluate(() => performance.mark("flick-start"));
if (process.env.LENS) {
  for (let k = 0; k < +dragsA; k++) {
    const bb = await page.getByRole("button", { name: /next frame/i }).first().boundingBox();
    await cdp.send("Input.synthesizeTapGesture", { x: Math.round(bb.x + bb.width / 2), y: Math.round(bb.y + bb.height / 2), gestureSourceType: "touch" });
    await page.waitForTimeout(1600);
  }
} else for (let k = 0; k < +dragsA; k++) {
  await cdp.send("Input.synthesizeScrollGesture", { x: Math.round(vp.w * 0.06), y: Math.round(vp.h * 0.8), yDistance: -Math.round(vp.h * 0.45), speed: 900, gestureSourceType: "touch", preventFling: false, repeatCount: 0 });
  await page.waitForTimeout(1200);
}
await bs.send("Tracing.end");
await done;
if (raw) writeFileSync(raw, JSON.stringify(chunks));
const t0 = chunks.find((e) => e.name === "flick-start")?.ts;
const pid = chunks.find((e) => e.name === "flick-start")?.pid;
const names = {}; for (const e of chunks) if (e.name === "thread_name") names[e.pid + ":" + e.tid] = (e.pid === pid ? "R/" : e.pid + "/") + e.args?.name;
const disp = chunks.filter((e) => e.name === "Display::FrameDisplayed").map((e) => e.ts).filter((t) => t > t0).sort((a, b) => a - b);
const gaps = [];
for (let i = 1; i < disp.length; i++) if (disp[i] - disp[i - 1] > 40e3) gaps.push([disp[i - 1], disp[i]]);
console.log(path, "frames", disp.length, "gaps>40ms:", gaps.map(([a, b]) => `${((a - t0) / 1000).toFixed(0)}+${((b - a) / 1000).toFixed(0)}`).join(" "));
for (const [a, b] of gaps) {
  // per thread, the long top-level-ish events overlapping the gap
  const over = chunks.filter((e) => e.ph === "X" && e.dur > 8e3 && e.ts < b && e.ts + e.dur > a && /CrRendererMain|Compositor|CrGpuMain|VizCompositor|CompositorGpuThread|RasterWorker|ThreadPoolForeground/.test(names[e.pid + ":" + e.tid] || ""));
  const seen = new Set();
  const lines = over.sort((x, y) => x.ts - y.ts).filter((e) => !["RunTask", "ThreadControllerImpl::RunTask", "ThreadPool_RunTask", "Scheduler::RunTask"].includes(e.name) || e.dur > 30e3).map((e) => {
    const d = e.args?.data || {}; const extra = e.name === "FunctionCall" ? ` ${(d.url || "").split("/").pop()}:${d.lineNumber}:${d.columnNumber} ${d.functionName || ""}` : e.name === "EventDispatch" ? ` ${d.type}` : e.name === "UpdateLayoutTree" ? ` ${e.args?.elementCount}el` : e.name === "Layout" ? ` ${e.args?.beginData?.dirtyObjects}dirty` : "";
    return `${names[e.pid + ":" + e.tid]} ${e.name}${extra} @${((e.ts - t0) / 1000).toFixed(0)} ${(e.dur / 1000).toFixed(1)}ms`;
  }).filter((l) => (seen.has(l) ? false : seen.add(l)));
  console.log(` gap @${((a - t0) / 1000).toFixed(0)} ${((b - a) / 1000).toFixed(0)}ms:\n   ` + lines.slice(0, 18).join("\n   "));
}
await bs.detach().catch(() => {});
await browser.close().catch(() => {});
