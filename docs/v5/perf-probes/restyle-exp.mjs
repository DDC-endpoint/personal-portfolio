// Trace one page.evaluate(expr) on a loaded page and list the style recalcs that follow (1 s).


import { chromium } from "@playwright/test";
const [base, path, ...exprs] = process.argv.slice(2);
const browser = await chromium.launch({ channel: "chromium", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11"] });
const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
await page.goto(base + path, { waitUntil: "load" });
await page.waitForFunction(() => document.querySelector("[data-curtain]")?.dataset.curtain === "idle", null, { timeout: 60000 });
await page.waitForTimeout(4000);
const bs = await browser.newBrowserCDPSession();
for (const expr of exprs) {
  const chunks = [];
  const on = (e) => chunks.push(...e.value);
  bs.on("Tracing.dataCollected", on);
  const done = new Promise((r) => bs.once("Tracing.tracingComplete", r));
  await bs.send("Tracing.start", { traceConfig: { includedCategories: ["devtools.timeline", "blink.user_timing", "disabled-by-default-devtools.timeline.invalidationTracking"], excludedCategories: ["*"] }, transferMode: "ReportEvents" });
  await page.waitForTimeout(200);
  await page.evaluate(() => performance.mark("x0"));
  await page.evaluate(expr).catch((e) => console.log("err", e.message));
  await page.waitForTimeout(1200);
  await bs.send("Tracing.end"); await done; bs.off("Tracing.dataCollected", on);
  const t0 = chunks.find((e) => e.name === "x0")?.ts;
  const ult = chunks.filter((e) => e.name === "UpdateLayoutTree" && e.ts >= t0 && e.dur > 300).map((e) => `@${((e.ts - t0) / 1000).toFixed(0)} ${(e.dur / 1000).toFixed(1)}ms/${e.args?.elementCount}el`);
  const inv = {};
  for (const e of chunks) if (e.ts >= t0 && (e.name === "StyleRecalcInvalidationTracking" || e.name === "StyleInvalidatorInvalidationTracking")) { const d = e.args?.data || {}; const k = `${e.name.slice(0, 12)} ${d.reason || ""} ${d.invalidationSet ? "" : ""}${d.nodeName || ""} ${d.changedClass || d.changedAttribute || d.changedPseudo || d.changedId || ""} ${d.extraData || ""}`; inv[k] = (inv[k] || 0) + 1; }
  console.log(expr.slice(0, 80), "=>", ult.join(", "));
  console.log("   inv:", Object.entries(inv).sort((a, c) => c[1] - a[1]).slice(0, 8).map(([k, n]) => `${k} x${n}`).join(" | "));
  await page.waitForTimeout(1500);
}
await browser.close();
