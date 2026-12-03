// Trace attribution of a zoom. usage: node zoom-trace.mjs <base> <desktop|phone> <scenario> [outJson]
//   scenarios: back-arc (desktop: arc card -> case study, then the traced Back to Home's arc)
//              deck (phone: tap the deck card -> case study, traced)
//              arc-in (desktop: the traced arc card -> case study)
//   CPU=4, INIT=a.js,b.js, N=1
// Since 84affbd the zoom is a compositor flight (components/transition/zoomFlight.js),
// not a view transition: the vt-* marks come from flight-marks.mjs → zoomHook
// (vt-call = the overlay launches, vt-update = the URL changes, vt-update-end =
// the next page's commit hides the landing shot, vt-ready = the flight moves,
// fly-end = its animation ends, vt-end = the overlay goes and the real shot shows).

import { readFileSync, writeFileSync } from "node:fs";
import { summarise } from "./trace-sum.mjs";
import { zoomHook, ZOOM_MARKS } from "./flight-marks.mjs";

import { chromium } from "@playwright/test";

const [base0, device = "desktop", scen = "back-arc", outJson] = process.argv.slice(2);
const base = base0.replace(/\/$/, "");
const PHONE = device === "phone";
const CPU = +(process.env.CPU || 4);
const N = +(process.env.N || 1);
const WIN = +(process.env.WIN || 2000);
const hook = zoomHook;
const inits = [hook, ...(process.env.INIT || "").split(",").filter(Boolean).map((f) => readFileSync(f, "utf8"))];

const browser = PHONE ? await chromium.connectOverCDP("http://localhost:9222") : await chromium.launch({ channel: "chromium", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11"] });
const bs = await browser.newBrowserCDPSession();
const results = [];
const CATS = ["devtools.timeline", "disabled-by-default-devtools.timeline", "disabled-by-default-devtools.timeline.frame", "blink.user_timing", "v8.execute", "viz", "benchmark", "blink", "cc", "gpu", "disabled-by-default-devtools.timeline.stack", "loading"];
async function traced(page, label, act) {
  const chunks = [];
  const on = (e) => chunks.push(...e.value);
  bs.on("Tracing.dataCollected", on);
  const done = new Promise((r) => bs.once("Tracing.tracingComplete", r));
  await bs.send("Tracing.start", { traceConfig: { includedCategories: CATS, excludedCategories: ["*"] }, transferMode: "ReportEvents" });
  await page.waitForTimeout(300);
  await page.evaluate((ns) => { for (const n of ns) performance.clearMarks(n); performance.mark("flick-start"); }, ZOOM_MARKS);
  await act();
  await page.waitForTimeout(WIN);
  // A slow landing can end after WIN: trace on until vt-end (at most 6 s more).
  await page.waitForFunction(() => performance.getEntriesByName("vt-end").length > 0, null, { timeout: 6000, polling: 100 }).then(() => page.waitForTimeout(100), () => console.log("   (no vt-end)"));
  await bs.send("Tracing.end");
  await done;
  bs.off("Tracing.dataCollected", on);
  console.log("==", label);
  if (process.env.RAW) writeFileSync(`${process.env.RAW}-${results.length}.json`, JSON.stringify(chunks));
  results.push({ label, ...summarise(chunks, { window: WIN, extra: ["fly-start", "fly-end"] }) });
}
for (let k = 0; k < N; k++) {
  let page, cdp, ctx;
  if (PHONE) {
    ctx = browser.contexts()[0];
    page = ctx.pages().find((p) => p.url().startsWith("http://localhost")) || (await ctx.newPage());
    await page.bringToFront();
    cdp = await ctx.newCDPSession(page);
    if (!page.__inits) { page.__inits = true; await cdp.send("Page.enable"); /* the phone's Chrome ignores new-document scripts without it */ for (const s of inits) await cdp.send("Page.addScriptToEvaluateOnNewDocument", { source: s }); }
    await page.goto("about:blank").catch(() => {});
  } else {
    ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    for (const s of inits) await ctx.addInitScript(s);
    page = await ctx.newPage();
    cdp = await ctx.newCDPSession(page);
  }
  const tap = (x, y) => cdp.send("Input.synthesizeTapGesture", { x: Math.round(x), y: Math.round(y), gestureSourceType: "touch" });
  await page.goto(base + (PHONE ? "/" : "/?tier=full"), { waitUntil: "load", timeout: 120000 });
  await page.waitForFunction(() => !document.querySelector(".morph-loader") && document.querySelector("[data-curtain]")?.dataset.curtain === "idle", null, { timeout: 90000 });
  await page.waitForFunction(() => { const w = document.querySelector("#work")?.dataset.arcMode, l = document.querySelector("#lens")?.dataset.lensMode; return w && w !== "static" && l && l !== "static"; }, null, { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(1500);
  if (PHONE) {
    await page.evaluate(() => document.querySelector("#work [data-arc-deck]")?.scrollIntoView({ block: "center", behavior: "instant" }));
    await page.waitForTimeout(2000);
    const bb = await page.locator("#work [data-arc-deck]").boundingBox();
    await traced(page, "deck tap -> case study", async () => { await tap(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForURL(/\/work\//, { timeout: 20000 }).catch(() => {}); });
    await page.waitForTimeout(1500);
    await traced(page, "Back -> Home deck", async () => { await page.goBack(); });
  } else {
    await page.evaluate(() => { const t = document.querySelector("#work [data-arc-track]"); scrollTo({ top: Math.round(t.getBoundingClientRect().top + scrollY + 0.4 * (t.offsetHeight - innerHeight)), behavior: "instant" }); });
    await page.waitForFunction(() => document.querySelector("#work [data-scene]")?.dataset.scene === "live" && document.querySelector("#work")?.hasAttribute("data-arc-arrived"), null, { timeout: 30000 }).catch(() => console.log("   (arc not live)"));
    await page.waitForTimeout(1500);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU });
    await page.waitForTimeout(600);
    const fr = await page.locator("#work [data-arc-frame]").boundingBox();
    await page.mouse.move(fr.x + fr.width / 2, fr.y + fr.height / 2, { steps: 5 });
    await page.waitForTimeout(700);
    const click = async () => { await page.mouse.click(fr.x + fr.width / 2, fr.y + fr.height / 2); await page.waitForURL(/\/work\//, { timeout: 30000 }); };
    if (scen === "arc-in") await traced(page, "arc card -> case study", click);
    else { await click(); await page.waitForTimeout(1800); }
    await traced(page, "Back -> Home arc", async () => { await page.goBack(); await page.waitForURL(/tier=full/, { timeout: 30000 }); });
    await ctx.close();
  }
}
if (outJson) writeFileSync(outJson, JSON.stringify(results, null, 1));
await bs.detach().catch(() => {});
await browser.close().catch(() => {});
