// CPU profile (CDP Profiler) of an action; prints self and total time by function (url:line:col name).
// usage: node cpu-prof.mjs <base> <desktop|phone> <action> [msWindow=1500]
//   actions: deck-zoom (phone), arc-zoom-back (desktop), arc-zoom (desktop), theme (either), lens (phone)

import { readFileSync } from "node:fs";

import { chromium } from "@playwright/test";
const [base0, device, action, winA = "1500"] = process.argv.slice(2);
const base = base0.replace(/\/$/, "");
const PHONE = device === "phone";
const CPU = +(process.env.CPU || 4);
const browser = PHONE ? await chromium.connectOverCDP("http://localhost:9222") : await chromium.launch({ channel: "chromium", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11"] });
let page, cdp, ctx;
if (PHONE) { ctx = browser.contexts()[0]; page = ctx.pages().find((p) => p.url().startsWith("http://localhost")) || (await ctx.newPage()); await page.bringToFront(); cdp = await ctx.newCDPSession(page); await page.goto("about:blank").catch(() => {}); }
else { ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } }); page = await ctx.newPage(); cdp = await ctx.newCDPSession(page); }
if (PHONE && process.env.INIT) await cdp.send("Page.enable"); // the phone's Chrome ignores new-document scripts without it
for (const f of (process.env.INIT || "").split(",").filter(Boolean)) { const s = readFileSync(f, "utf8"); if (PHONE) await cdp.send("Page.addScriptToEvaluateOnNewDocument", { source: s }); else await ctx.addInitScript(s); }
const tap = (x, y) => cdp.send("Input.synthesizeTapGesture", { x: Math.round(x), y: Math.round(y), gestureSourceType: "touch" });
const path = action === "lens" || action === "deck-zoom" || PHONE ? "/" : "/?tier=full";
await page.goto(base + path, { waitUntil: "load", timeout: 120000 });
await page.waitForFunction(() => !document.querySelector(".morph-loader") && document.querySelector("[data-curtain]")?.dataset.curtain === "idle", null, { timeout: 90000 });
await page.waitForFunction(() => { const w = document.querySelector("#work")?.dataset.arcMode, l = document.querySelector("#lens")?.dataset.lensMode; return w && w !== "static" && l && l !== "static"; }, null, { timeout: 60000 }).catch(() => {});
await page.waitForTimeout(1500);
let act;
if (action === "deck-zoom") {
  await page.evaluate(() => document.querySelector("#work [data-arc-deck]")?.scrollIntoView({ block: "center", behavior: "instant" }));
  await page.waitForTimeout(2000);
  const bb = await page.locator("#work [data-arc-deck]").boundingBox();
  act = () => tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
} else if (action === "lens") {
  await page.evaluate(() => document.querySelector("#lens [data-viewfinder]")?.scrollIntoView({ block: "center", behavior: "instant" }));
  await page.waitForTimeout(2500);
  const bb = await page.getByRole("button", { name: /next frame/i }).first().boundingBox();
  act = () => tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
} else if (action.startsWith("arc-zoom")) {
  await page.evaluate(() => { const t = document.querySelector("#work [data-arc-track]"); scrollTo({ top: Math.round(t.getBoundingClientRect().top + scrollY + 0.4 * (t.offsetHeight - innerHeight)), behavior: "instant" }); });
  await page.waitForFunction(() => document.querySelector("#work [data-scene]")?.dataset.scene === "live" && document.querySelector("#work")?.hasAttribute("data-arc-arrived"), null, { timeout: 30000 }).catch(() => console.log("(arc not live)"));
  await page.waitForTimeout(1500);
  const fr = await page.locator("#work [data-arc-frame]").boundingBox();
  await page.mouse.move(fr.x + fr.width / 2, fr.y + fr.height / 2, { steps: 5 });
  await page.waitForTimeout(700);
  const click = async () => { await page.mouse.click(fr.x + fr.width / 2, fr.y + fr.height / 2); };
  if (action === "arc-zoom-back") { await click(); await page.waitForURL(/\/work\//, { timeout: 30000 }); await page.waitForTimeout(2500); act = () => page.goBack(); }
  else act = click;
}
if (!PHONE) await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU });
await page.waitForTimeout(500);
await cdp.send("Profiler.enable");
await cdp.send("Profiler.setSamplingInterval", { interval: 200 });
await cdp.send("Profiler.start");
await act();
await page.waitForTimeout(+winA);
const { profile } = await cdp.send("Profiler.stop");
if (!PHONE) await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
const byId = new Map(profile.nodes.map((n) => [n.id, n]));
const parent = new Map(); for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id);
const self = new Map(), total = new Map();
const key = (n) => { const f = n.callFrame; return `${f.functionName || "(anon)"} ${(f.url || "").split("/").pop()}:${f.lineNumber + 1}:${f.columnNumber + 1}`; };
const dts = profile.timeDeltas;
for (let i = 0; i < profile.samples.length; i++) {
  const dt = (dts[i + 1] ?? 0) / 1000;
  let n = byId.get(profile.samples[i]);
  self.set(key(n), (self.get(key(n)) || 0) + dt);
  const seen = new Set();
  while (n) { const k = key(n); if (!seen.has(k)) { total.set(k, (total.get(k) || 0) + dt); seen.add(k); } n = byId.get(parent.get(n.id)); }
}
const top = (m, k = 30) => [...m].filter(([k]) => !/^\((idle|program|root)\)/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, k).map(([k, v]) => `${v.toFixed(1)}  ${k}`).join("\n  ");
console.log("SELF:\n  " + top(self, 25));
console.log("TOTAL:\n  " + top(total, 40));
await browser.close().catch(() => {});
