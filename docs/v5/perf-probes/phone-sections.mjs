// The USB phone, per section: presented frames (Chrome trace,
// Display::FrameDisplayed) during browser-synthesised touch drags that may
// fling, as docs/v3/perf-probes/drag-fps.mjs, but each drag is labelled with
// the section at the screen's centre when it starts, so Home reads section by
// section. Also the main thread's rAF rate per drag, and a thermal read (big
// core clock, battery temperature) before each page.
//
// usage: node phone-sections.mjs <base-url> [paths=/] [drags=auto]
//   ADB=<path to adb.exe>   for the thermal reads (optional)
//   SERIAL=<device serial>  if more than one device is attached
//   ACTIONS=theme,deck,lens,zoom  interactions on Home after the scroll:
//     theme: open the menu, tap its theme switch (the CRT flick), close it; twice, 1.4 s windows
//     deck:  6 sideways swipes on the Selected Work deck
//     lens:  6 taps on "Next frame" (the shutter and the develop)
//     zoom:  tap the deck's card → case study, 2 s window
//   CSS="…" injects overrides, INIT=a.js,b.js scripts (isolation); TIER=full|lite appends ?tier=
// Needs: adb forward tcp:9222 localabstract:chrome_devtools_remote, and
// adb reverse tcp:<port> tcp:<port> for the local build. The phone must be
// awake, unlocked, upright, with Chrome in front.
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";

const [baseA, pathsA = "/", dragsA = "auto"] = process.argv.slice(2);
const base = baseA.replace(/\/$/, "");
const SPEED = 900;
const HOME = ["top", "about", "work", "skills", "timeline", "lens", "footer"];
const adb = (args) => { if (!process.env.ADB) return ""; try { return execFileSync(process.env.ADB, [...(process.env.SERIAL ? ["-s", process.env.SERIAL] : []), "shell", ...args], { encoding: "utf8" }).trim(); } catch { return "?"; } };
const thermal = () => {
  if (!process.env.ADB) return "";
  const f = adb(["cat", "/sys/devices/system/cpu/cpu7/cpufreq/scaling_cur_freq", "/sys/devices/system/cpu/cpu7/cpufreq/scaling_max_freq"]).split(/\s+/);
  const t = adb(["dumpsys", "battery"]).match(/temperature: (\d+)/)?.[1];
  return `big core ${(+f[0] / 1e6).toFixed(2)}/${(+f[1] / 1e6).toFixed(2)} GHz, battery ${t ? (+t / 10).toFixed(1) : "?"} °C`;
};

const browser = await chromium.connectOverCDP("http://localhost:9222");
const ctx = browser.contexts()[0];
const page = ctx.pages().find((p) => p.url().startsWith("http://localhost")) || (await ctx.newPage());
await page.bringToFront();
if (process.env.CSS) await page.addInitScript((css) => { const add = () => { const st = document.createElement("style"); st.textContent = css; (document.head || document.documentElement).appendChild(st); }; if (document.readyState !== "loading") add(); else document.addEventListener("DOMContentLoaded", add); }, process.env.CSS);
// INIT=a.js,b.js: scripts injected before the page's own (isolation by a toggled behaviour).
if (process.env.INIT) for (const f of process.env.INIT.split(",")) await page.addInitScript({ path: f });
const cdp = await ctx.newCDPSession(page);

async function traced(fn) {
  const b = await browser.newBrowserCDPSession();
  const chunks = [];
  b.on("Tracing.dataCollected", (e) => chunks.push(...e.value));
  const done = new Promise((r) => b.on("Tracing.tracingComplete", r));
  await b.send("Tracing.start", { traceConfig: { includedCategories: ["viz", "benchmark", "blink.user_timing"], excludedCategories: ["*"] }, transferMode: "ReportEvents" });
  await page.evaluate(() => { window.__raf = []; window.__rafOn = true; const f = (t) => { window.__raf.push(t); if (window.__rafOn) requestAnimationFrame(f); }; requestAnimationFrame(f); });
  await page.waitForTimeout(300);
  const out = await fn();
  await b.send("Tracing.end");
  await done;
  await b.detach().catch(() => {});
  const fr = chunks.filter((e) => e.name === "Display::FrameDisplayed").map((e) => e.ts / 1000).sort((a, c) => a - c);
  const marks = chunks.filter((e) => /^w-(start|end)-\d+$/.test(e.name)).sort((a, c) => a.ts - c.ts);
  const win = new Map();
  for (const m of marks) { const [, kind, i] = m.name.split("-"); (win.get(i) || win.set(i, {}).get(i))[kind] = m.ts / 1000; }
  const raf = await page.evaluate(() => { window.__rafOn = false; const r = window.__raf; const m = {}; for (const e of performance.getEntriesByType("mark")) if (/^w-(start|end)-\d+$/.test(e.name)) m[e.name] = e.startTime; performance.clearMarks(); return { r, m }; });
  return { out, fr, win, raf };
}
// Presented fps over a window: first presented frame to last, as drag-fps.mjs.
function windowStats(fr, a, c) {
  const f = fr.filter((t) => t >= a && t <= c);
  if (f.length < 2) return null;
  const gaps = f.slice(1).map((t, i) => t - f[i]);
  return { n: f.length - 1, ms: f.at(-1) - f[0], gaps };
}
function rafFps(raf, i) {
  const s = raf.m[`w-start-${i}`], e = raf.m[`w-end-${i}`];
  if (s === undefined || e === undefined) return null;
  const r = raf.r.filter((t) => t >= s && t <= e);
  return r.length > 1 ? (1000 * (r.length - 1)) / (r.at(-1) - r[0]) : null;
}
function report(title, groups) {
  console.log(title);
  const rows = [];
  for (const [k, g] of groups) {
    const n = g.reduce((s, x) => s + x.n, 0), ms = g.reduce((s, x) => s + x.ms, 0);
    const gaps = g.flatMap((x) => x.gaps).sort((a, b) => a - b);
    const p95 = gaps[Math.floor(gaps.length * 0.95)] ?? 0;
    const main = g.map((x) => x.main).filter((v) => v);
    const fps = (1000 * n) / ms;
    rows.push(fps);
    console.log(`   [${k}] ${g.length} windows, ${fps.toFixed(1)} fps shown (worst ${Math.min(...g.map((x) => (1000 * x.n) / x.ms)).toFixed(1)}), p95 gap ${p95.toFixed(1)} ms, >20 ms ${((100 * gaps.filter((d) => d > 20).length) / (gaps.length || 1)).toFixed(1)}%, >50 ms ${gaps.filter((d) => d > 50).length}, longest ${Math.round(gaps.at(-1) ?? 0)}; main thread ${main.length ? (main.reduce((s, v) => s + v, 0) / main.length).toFixed(1) : "?"} fps (worst ${main.length ? Math.min(...main).toFixed(1) : "?"})`);
  }
  return rows;
}
const settle = async () => {
  await page.waitForFunction(() => !document.querySelector(".morph-loader") && document.querySelector("[data-curtain]")?.dataset.curtain === "idle", null, { timeout: 90000 });
  await page.waitForTimeout(1500);
};
const tierState = () => page.evaluate(() => ({ frameProbe: document.documentElement.dataset.frameProbe ?? null, arcMode: document.querySelector("#work")?.dataset.arcMode ?? null, lensMode: document.querySelector("#lens")?.dataset.lensMode ?? null, scene: document.querySelector("#work [data-scene]")?.dataset.scene ?? null, mem: navigator.deviceMemory, cores: navigator.hardwareConcurrency, vp: `${innerWidth}x${innerHeight}@${devicePixelRatio}` }));

// Taps through the browser (a Playwright tap needs a hasTouch context, which an
// attached phone browser is not).
const tapAt = (x, y) => cdp.send("Input.synthesizeTapGesture", { x: Math.round(x), y: Math.round(y), gestureSourceType: "touch" });
// A tap on the element if it is on screen, else a script click (same handler).
const tapOn = async (loc) => {
  const vp = await page.evaluate(() => ({ w: innerWidth, h: innerHeight }));
  const b = await loc.boundingBox();
  if (b && b.width && b.y >= 0 && b.y + b.height <= vp.h) return tapAt(b.x + b.width / 2, b.y + b.height / 2);
  await loc.evaluate((e) => e.click());
};
const tier = process.env.TIER ? `?tier=${process.env.TIER}` : "";
for (const path of pathsA.split(",")) {
  console.log(`\n${path}${tier} — ${thermal()}`);
  await page.goto(base + path + tier, { waitUntil: "load", timeout: 90000 });
  await settle();
  if (path === "/") {
    await page.waitForFunction(() => { const w = document.querySelector("#work")?.dataset.arcMode, l = document.querySelector("#lens")?.dataset.lensMode; return w && w !== "static" && l && l !== "static"; }, null, { timeout: 60000 }).catch(() => {});
    await page.waitForTimeout(2500);
    console.log(`   tier: ${JSON.stringify(await tierState())}`);
  }
  const vp = await page.evaluate(() => ({ w: innerWidth, h: innerHeight }));
  const ids = path === "/" ? HOME : await page.evaluate(() => [...document.querySelectorAll("main [id], #footer")].filter((e) => e.getBoundingClientRect().height > 200).map((e) => e.id));
  const tops = await page.evaluate((ids) => ids.map((id) => { const e = document.getElementById(id); return e ? [id, e.getBoundingClientRect().top + scrollY] : null; }).filter(Boolean).sort((a, b) => a[1] - b[1]), ids);
  const labelAt = (y) => { const c = y + vp.h / 2; let k = path === "/" ? "top" : "(top)"; for (const [id, t] of tops) if (c >= t) k = id; return k; };
  const total = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  const drags = dragsA === "auto" ? Math.min(60, Math.ceil(total / (vp.h * 0.45 * 1.6)) + 1) : +dragsA;
  const { out: labels, fr, win, raf } = await traced(async () => {
    const labels = [];
    for (let k = 0; k < drags; k++) {
      if (await page.evaluate(() => scrollY + innerHeight >= document.documentElement.scrollHeight - 4)) break;
      const y0 = await page.evaluate(() => scrollY);
      labels.push(labelAt(y0));
      const stopped = page.evaluate((i) => new Promise((r) => { let once = false; const end = () => { if (once) return; once = true; performance.mark(`w-end-${i}`); r(); }; addEventListener("scrollend", end, { once: true }); setTimeout(end, 4000); }), k);
      await page.evaluate((i) => performance.mark(`w-start-${i}`), k);
      await cdp.send("Input.synthesizeScrollGesture", { x: Math.round(vp.w * 0.06), y: Math.round(vp.h * 0.8), yDistance: -Math.round(vp.h * 0.45), speed: SPEED, gestureSourceType: "touch", preventFling: false, repeatCount: 0 });
      await stopped;
      await page.waitForTimeout(700);
    }
    return labels;
  });
  const groups = new Map();
  labels.forEach((lab, i) => {
    const w = win.get(String(i));
    if (!w?.start || !w?.end) return;
    const s = windowStats(fr, w.start, w.end);
    if (!s) return;
    s.main = rafFps(raf, i);
    (groups.get(lab) || groups.set(lab, []).get(lab)).push(s);
  });
  const all = [...groups.values()].flat();
  groups.set("ALL", all);
  report(`   scroll (${labels.length} drags)`, groups);

  if (path === "/" && process.env.ACTIONS) {
    for (const act of process.env.ACTIONS.split(",")) {
      console.log(`   ${act} — ${thermal()}`);
      const res = await traced(async () => {
        const mark = (n, i) => page.evaluate(([n, i]) => performance.mark(`w-${n}-${i}`), [n, i]);
        if (act === "theme") {
          await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" })); await page.waitForTimeout(1200);
          // The phone's toggle is in the menu (Menu → toggle → Close). The closed
          // menu is invisible but keeps its box, so a tap at the toggle's box with
          // the menu closed lands on the hero and switches nothing (the
          // 2026-12-02 baseline's "theme" row measured that; fixed in PROVE).
          const menu = page.locator('button[aria-controls="site-menu"]');
          for (let i = 0; i < 2; i++) {
            await tapOn(menu); await page.waitForTimeout(1200);
            const was = await page.evaluate(() => document.documentElement.classList.contains("dark"));
            await mark("start", i); await tapOn(page.locator('#site-menu button[aria-label^="Switch to"]')); await page.waitForTimeout(1400); await mark("end", i);
            if (was === (await page.evaluate(() => document.documentElement.classList.contains("dark")))) console.log("   WARNING: the theme did not switch");
            await tapOn(menu); await page.waitForTimeout(800);
          }
        } else if (act === "deck") {
          await page.evaluate(() => document.querySelector("#work [data-arc-deck]")?.scrollIntoView({ block: "center", behavior: "instant" })); await page.waitForTimeout(1500);
          const bb = await page.locator("#work [data-arc-deck]").boundingBox();
          for (let i = 0; i < 6; i++) { await mark("start", i); await cdp.send("Input.synthesizeScrollGesture", { x: Math.round(bb.x + bb.width * 0.8), y: Math.round(bb.y + bb.height / 2), xDistance: -Math.round(bb.width * 0.5) * (i < 3 ? 1 : -1), speed: 1200, gestureSourceType: "touch", preventFling: false }); await page.waitForTimeout(1200); await mark("end", i); }
        } else if (act === "lens") {
          await page.evaluate(() => document.querySelector("#lens [data-viewfinder]")?.scrollIntoView({ block: "center", behavior: "instant" })); await page.waitForTimeout(1500);
          for (let i = 0; i < 6; i++) { await mark("start", i); await tapOn(page.getByRole("button", { name: /next frame/i }).first()); await page.waitForTimeout(1600); await mark("end", i); }
        } else if (act === "zoom") {
          await page.evaluate(() => document.querySelector("#work [data-arc-deck]")?.scrollIntoView({ block: "center", behavior: "instant" })); await page.waitForTimeout(1500);
          const bb = await page.locator("#work [data-arc-deck]").boundingBox();
          await mark("start", 0); await tapAt(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForURL(/\/work\//, { timeout: 20000 }).catch(() => {}); await page.waitForTimeout(2000); await mark("end", 0);
          await page.goBack(); await settle();
        }
      });
      const g = new Map([[act, []]]);
      for (const [i, w] of res.win) { if (!w.start || !w.end) continue; const s = windowStats(res.fr, w.start, w.end); if (s) { s.main = rafFps(res.raf, +i); g.get(act).push(s); } }
      report(`   ${act}`, g);
    }
  }
}
await browser.close().catch(() => {});
