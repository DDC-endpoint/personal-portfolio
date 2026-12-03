// Desktop frame times at a throttled CPU, per section and per interaction,
// for the V5 perf pass (docs/v5/perf-2026-12.md).
//
// usage: node desk-frames.mjs <base-url> <scenario,...> [cpu=4]
// scenarios:
//   home         Home (?tier=full) scrolled top to bottom by the wheel, per section
//   home-default Home with no tier override, the CPU throttled from before the load
//                (what a slow desktop gets: the frame probe may drop it to "lite")
//   tier         what the default tier picks, unthrottled and at the throttle
//   pages        /portfolio (grid, then list), /services, /privacy, every /work/<slug>, scrolled
//   trail        the hero's pointer trail: the pointer circles the headset for 4 s
//   theme        the theme switch (CRT flick), at the hero and over the arc, there and back
//   arc          the arc glide: wheel bursts inside the #work pin (?tier=full)
//   pf-hover     /portfolio: the pointer visits each card (grid), then each row (list)
//   section      Home (?tier=full) from a screen above #SEC, the wheel through it
//   zoom         card → case-study zoom: /portfolio card 1, and the arc's card 3 (?tier=full)
// env:
//   TRACE=1   also record a Chrome trace per run and attribute each frame over
//             20 ms to scripts / style / layout / paint / composite / GPU
//   CSS="…"   CSS overrides injected into every page (isolation)
//   INIT=<file.js>  a script injected before the page's own (isolation by a
//             toggled behaviour, e.g. redirecting a style write)
//   SEC=<id>  the "section" scenario's section
//   HEADED=1  a visible window
//   W, H      the viewport (default 1366 × 768)
//   OUT       a JSON file for the raw per-run results
//   PATHS     the pages for "pages" (comma-separated), default all in scope
//
// Frame times are rAF intervals on the main thread. Headless Chromium on the
// test machine follows the monitor (240 Hz), so raw rates run to 240; "60Hz-eq"
// is the rate a 60 Hz display would show (16.7 ms slots that got a new
// frame), the number to hold against the bar. "Moving" frames are those whose
// scrollY changed.
import { chromium } from "@playwright/test";
import { writeFileSync } from "node:fs";

const [baseA, scenA = "home", cpuA = "4"] = process.argv.slice(2);
const base = baseA.replace(/\/$/, "");
const cpu = +cpuA;
const W = +(process.env.W || 1366), H = +(process.env.H || 768);
const TRACE = !!process.env.TRACE;
const SLUGS = ["interact-district-3220", "aloys-travels", "danella-de-cruz", "spades-solutions", "kahatagaha-graphite", "portfolio", "personal-dashboard", "ai-studio"];
const HOME_SECTIONS = ["top", "about", "work", "skills", "timeline", "lens", "footer"];

const browser = await chromium.launch({
  channel: "chromium",
  headless: !process.env.HEADED,
  args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11"],
});
const results = [];

// ---------- page set-up ----------
async function open(path, { throttleFirst = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H } });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  if (process.env.CSS) await page.addInitScript((css) => { const add = () => { const st = document.createElement("style"); st.textContent = css; (document.head || document.documentElement).appendChild(st); }; if (document.readyState !== "loading") add(); else document.addEventListener("DOMContentLoaded", add); }, process.env.CSS);
  if (process.env.INIT) for (const f of process.env.INIT.split(",")) await page.addInitScript({ path: f });
  await page.addInitScript(() => {
    window.__loaf = [];
    try {
      new PerformanceObserver((l) => {
        for (const e of l.getEntries()) window.__loaf.push({
          start: e.startTime, dur: e.duration, block: e.blockingDuration,
          render: e.renderStart ? e.startTime + e.duration - e.renderStart : 0,
          styleLayout: e.styleAndLayoutStart ? e.startTime + e.duration - e.styleAndLayoutStart : 0,
          scripts: e.scripts.map((s) => ({ d: s.duration, inv: s.invoker, fn: s.sourceFunctionName, url: (s.sourceURL || "").split("/").pop(), pos: s.sourceCharPosition, layout: s.forcedStyleAndLayoutDuration })),
        });
      }).observe({ type: "long-animation-frame", buffered: true });
    } catch {}
  });
  if (throttleFirst) await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
  await page.goto(base + path, { waitUntil: "load", timeout: 120000 });
  await settle(page);
  return { ctx, page, cdp };
}
async function settle(page) {
  await page.waitForFunction(() => !document.querySelector(".morph-loader") && document.querySelector("[data-curtain]")?.dataset.curtain === "idle", null, { timeout: 90000 });
  await page.waitForTimeout(1200);
}
async function homeLayout(page) {
  await page.waitForFunction(() => {
    const w = document.querySelector("#work")?.dataset.arcMode, l = document.querySelector("#lens")?.dataset.lensMode;
    return w && w !== "static" && l && l !== "static";
  }, null, { timeout: 60000 });
  await page.waitForTimeout(800);
}
const tierState = (page) => page.evaluate(() => ({
  frameProbe: document.documentElement.dataset.frameProbe ?? null,
  arcMode: document.querySelector("#work")?.dataset.arcMode ?? null,
  lensMode: document.querySelector("#lens")?.dataset.lensMode ?? null,
  stage: !!document.querySelector("[data-stage] canvas, canvas[data-stage]"),
  arcScene: document.querySelector("#work [data-scene]")?.dataset.scene ?? null,
  warm: !!document.querySelector("[data-headset-warm]"),
  mem: navigator.deviceMemory, cores: navigator.hardwareConcurrency,
}));
async function gpuName(page) {
  return page.evaluate(() => { try { const gl = document.createElement("canvas").getContext("webgl2"); const x = gl.getExtension("WEBGL_debug_renderer_info"); return gl.getParameter(x.UNMASKED_RENDERER_WEBGL); } catch { return "?"; } });
}

// ---------- recording ----------
async function startRec(page) {
  await page.evaluate(() => {
    window.__fr = []; window.__frOn = true; let last = 0, lastY = scrollY;
    const f = (t) => { if (last) window.__fr.push([t, t - last, scrollY, scrollY !== lastY ? 1 : 0]); last = t; lastY = scrollY; if (window.__frOn) requestAnimationFrame(f); };
    requestAnimationFrame(f);
    window.__recStart = performance.now();
    performance.mark("probe-sync");
  });
}
async function stopRec(page) {
  return page.evaluate(() => {
    window.__frOn = false;
    const sync = performance.getEntriesByName("probe-sync").at(-1)?.startTime ?? 0;
    performance.clearMarks("probe-sync");
    return { frames: window.__fr, loaf: window.__loaf.filter((l) => l.start >= window.__recStart), sync };
  });
}
async function startTrace() {
  const b = await browser.newBrowserCDPSession();
  const chunks = [];
  b.on("Tracing.dataCollected", (e) => chunks.push(...e.value));
  await b.send("Tracing.start", {
    traceConfig: { includedCategories: ["devtools.timeline", "disabled-by-default-devtools.timeline", "blink.user_timing", "gpu", "viz", "cc", "toplevel"], excludedCategories: ["*"] },
    transferMode: "ReportEvents",
  });
  return { b, chunks };
}
async function stopTrace(t) {
  const done = new Promise((r) => t.b.on("Tracing.tracingComplete", r));
  await t.b.send("Tracing.end");
  await done;
  return t.chunks;
}

// ---------- statistics ----------
const pct = (a, p) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]; };
// fps60: the rate a 60 Hz display would show. The run is cut into 16.7 ms
// vsync slots; a slot shows a new frame if a frame ended in it. (Headless
// Chromium here follows the monitor, 240 Hz, so raw rAF rates run to 240.)
function fps60(fr) {
  if (fr.length < 2) return 0;
  const slots = new Set(fr.map((f) => Math.floor(f[0] / (1000 / 60))));
  const span = (fr.at(-1)[0] - (fr[0][0] - fr[0][1])) / (1000 / 60);
  return Math.min(60, (60 * slots.size) / Math.max(1, span));
}
function stats(dts, fr) {
  const ms = dts.reduce((s, v) => s + v, 0);
  return {
    n: dts.length,
    fps: dts.length ? (1000 * dts.length) / ms : 0,
    fps60: fr ? fps60(fr) : null,
    p95: pct(dts, 95),
    over20: dts.length ? (100 * dts.filter((d) => d > 20).length) / dts.length : 0,
    over50: dts.filter((d) => d > 50).length,
    max: Math.max(0, ...dts),
  };
}
const fmt = (s) => `${s.n} fr, ${s.fps60 !== null ? `60Hz-eq ${s.fps60.toFixed(1)} fps, ` : ""}raw ${s.fps.toFixed(1)} fps, p95 ${s.p95.toFixed(1)} ms, >20 ms ${s.over20.toFixed(1)}%, >50 ms ${s.over50}, max ${Math.round(s.max)}`;

// Long animation frames: script time by source (file:char), and how much of the frames' time is style/layout/render.
function loafSummary(loaf) {
  const by = new Map();
  let script = 0, styleLayout = 0, render = 0, dur = 0, forced = 0;
  for (const l of loaf) {
    dur += l.dur; styleLayout += l.styleLayout; render += l.render;
    for (const s of l.scripts) {
      script += s.d; forced += s.layout || 0;
      const k = `${s.inv?.slice(0, 50)} ${s.url}:${s.pos}${s.fn ? " " + s.fn : ""}`;
      by.set(k, (by.get(k) || 0) + s.d);
    }
  }
  return { n: loaf.length, dur: Math.round(dur), script: Math.round(script), forced: Math.round(forced), styleLayout: Math.round(styleLayout), render: Math.round(render), top: [...by].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${Math.round(v)} ms ${k}`) };
}

// Trace attribution: self time of each event on the page's renderer main
// thread, its raster workers and the GPU process, bucketed, within windows.
const CLASS = [
  ["script", /^(FunctionCall|EvaluateScript|TimerFire|FireAnimationFrame|EventDispatch|RunMicrotasks|FireIdleCallback|V8\.|v8\.|ParseScriptOnBackground|CompileScript|CompileCode|IntersectionObserverCallback|ResizeObserverCallback|ScheduledAction)/],
  ["style", /^(UpdateLayoutTree|RecalculateStyles|ParseAuthorStyleSheet|StyleRecalc)/],
  ["layout", /^(Layout|UpdateLayout|IntersectionObserverController::computeIntersections|ComputeIntersections|HitTest|LocalFrameView::RunPostLifecycleSteps)/],
  ["paint", /^(Paint|PrePaint|PaintImage|Decode|ImageDecodeTask|RasterTask|Rasterize|Draw LazyPixelRef|GPUTask)/],
  ["composite", /^(Layerize|Commit|UpdateLayer|CompositeLayers|PaintArtifactCompositor|UpdateLayerTree|ProxyMain::BeginMainFrame::commit|Animation)/],
];
const classify = (n) => (CLASS.find(([, re]) => re.test(n)) || ["other"])[0];
function attribute(chunks, sync, windows) {
  const syncEv = chunks.find((e) => e.name === "probe-sync");
  if (!syncEv) return null;
  const off = syncEv.ts / 1000 - sync; // trace ms = perf ms + off
  const tn = new Map(), pn = new Map();
  for (const e of chunks) if (e.ph === "M") { if (e.name === "thread_name") tn.set(`${e.pid}:${e.tid}`, e.args.name); if (e.name === "process_name") pn.set(e.pid, e.args.name); }
  const rpid = syncEv.pid;
  const gpuPid = [...pn].find(([, n]) => /GPU/i.test(n))?.[0];
  const lane = (e) => {
    const t = tn.get(`${e.pid}:${e.tid}`) || "";
    if (e.pid === rpid && t === "CrRendererMain") return "main";
    if (e.pid === rpid && /Compositor(TileWorker|Thread)|Raster/i.test(t)) return t.includes("TileWorker") ? "raster" : "cc";
    if (e.pid === gpuPid) return "gpu";
    return null;
  };
  // Self times per lane: a stack per thread.
  const perThread = new Map();
  for (const e of chunks) if (e.ph === "X" && e.dur && lane(e)) { const k = `${e.pid}:${e.tid}`; (perThread.get(k) || perThread.set(k, []).get(k)).push(e); }
  const items = []; // [startMs, endMs, lane, class, name, label]
  for (const evs of perThread.values()) {
    evs.sort((a, b) => a.ts - b.ts || b.dur - a.dur);
    const stack = [];
    const segs = new Map(); // event -> list of self segments
    const push = (e, a, z) => { if (z > a) (segs.get(e) || segs.set(e, []).get(e)).push([a, z]); };
    // Walk: each event's self time = its span minus its children's spans.
    const ends = (e) => e.ts + e.dur;
    for (const e of evs) {
      while (stack.length && ends(stack.at(-1)) <= e.ts) { const top = stack.pop(); push(top, top.__c, ends(top)); if (stack.length) stack.at(-1).__c = ends(top); }
      if (stack.length) { const p = stack.at(-1); push(p, p.__c, e.ts); }
      e.__c = e.ts; stack.push(e);
    }
    while (stack.length) { const top = stack.pop(); push(top, top.__c, ends(top)); if (stack.length) stack.at(-1).__c = ends(top); }
    for (const [e, ss] of segs) {
      const ln = lane(e);
      const label = e.name === "FunctionCall" || e.name === "EvaluateScript" ? `${e.name} ${e.args?.data?.functionName || ""} ${(e.args?.data?.url || "").split("/").pop()}:${e.args?.data?.lineNumber ?? ""}:${e.args?.data?.columnNumber ?? ""}` : e.name;
      for (const [a, z] of ss) items.push([a / 1000 - off, z / 1000 - off, ln, ln === "gpu" ? "gpu" : ln === "raster" ? "paint" : classify(e.name), e.name, label]);
    }
  }
  items.sort((a, b) => a[0] - b[0]);
  return windows.map((ws) => {
    const sum = {}, names = new Map();
    for (const [a, z] of ws) {
      for (const it of items) {
        if (it[1] <= a) continue;
        if (it[0] >= z) break;
        const d = Math.min(z, it[1]) - Math.max(a, it[0]);
        const key = it[2] === "main" ? it[3] : `${it[2]}:${it[3]}`;
        sum[key] = (sum[key] || 0) + d;
        const nk = `${it[2]} ${it[5]}`;
        names.set(nk, (names.get(nk) || 0) + d);
      }
    }
    return { sum: Object.fromEntries(Object.entries(sum).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, Math.round(v)])), top: [...names].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${Math.round(v)} ms ${k}`) };
  });
}

// Runs fn while recording; splits frames by label(frame) (a section name).
async function measure(page, name, fn, { labelOf = () => "all", note = {} } = {}) {
  const tr = TRACE ? await startTrace() : null;
  await startRec(page);
  await fn();
  const rec = await stopRec(page);
  const chunks = tr ? await stopTrace(tr) : null;
  const groups = new Map();
  for (const f of rec.frames) { const k = labelOf(f); (groups.get(k) || groups.set(k, []).get(k)).push(f); }
  const out = { name, note, all: stats(rec.frames.map((f) => f[1]), rec.frames), moving: stats(rec.frames.filter((f) => f[3]).map((f) => f[1])), sections: {}, loaf: loafSummary(rec.loaf) };
  const labels = [...groups.keys()];
  for (const k of labels) {
    const fr = groups.get(k);
    out.sections[k] = { all: stats(fr.map((f) => f[1]), fr), loaf: loafSummary(rec.loaf.filter((l) => fr.some((f) => l.start >= f[0] - f[1] - 1 && l.start <= f[0]))) };
  }
  if (chunks) {
    const win = labels.map((k) => groups.get(k).filter((f) => f[1] > 20).map((f) => [f[0] - f[1], f[0]]));
    const winAll = labels.map((k) => groups.get(k).map((f) => [f[0] - f[1], f[0]]));
    const a = attribute(chunks, rec.sync, win), b = attribute(chunks, rec.sync, winAll);
    if (a) labels.forEach((k, i) => { out.sections[k].longAttr = a[i]; out.sections[k].allAttr = b[i]; });
  }
  results.push(out);
  console.log(`\n== ${name} ${JSON.stringify(note)}\n   all: ${fmt(out.all)}\n   moving: ${fmt(out.moving)}`);
  for (const k of labels) {
    const s = out.sections[k];
    console.log(`   [${k}] ${fmt(s.all)}`);
    if (s.loaf.n) console.log(`      LoAF ${s.loaf.n}: ${s.loaf.dur} ms, script ${s.loaf.script} (forced layout ${s.loaf.forced}), style+layout ${s.loaf.styleLayout}, render ${s.loaf.render}; ${s.loaf.top.slice(0, 3).join(" | ")}`);
    if (s.longAttr) console.log(`      long frames (trace): ${JSON.stringify(s.longAttr.sum)}\n         ${s.longAttr.top.slice(0, 6).join(" | ")}`);
    if (s.allAttr) console.log(`      all frames (trace): ${JSON.stringify(s.allAttr.sum)}`);
  }
  return out;
}

// ---------- drivers ----------
async function wheelToBottom(page, { step = 80, every = 80, maxMs = 150000, stopY = Infinity } = {}) {
  await page.mouse.move(Math.round(W * 0.92), Math.round(H * 0.5)); // off the 3D and the cards
  const t0 = Date.now();
  let lastY = -1, still = 0;
  for (let i = 0; Date.now() - t0 < maxMs; i++) {
    await page.mouse.wheel(0, step);
    await page.waitForTimeout(every);
    if (i % 8 === 7) {
      const { y, bottom } = await page.evaluate(() => ({ y: scrollY, bottom: scrollY + innerHeight >= document.documentElement.scrollHeight - 2 }));
      if (y >= stopY) break;
      if (bottom || y === lastY) { if (++still >= 2) break; } else still = 0;
      lastY = y;
    }
  }
  await page.waitForTimeout(1000);
}
async function sectionTops(page, ids) {
  return page.evaluate((ids) => ids.map((id) => { const el = document.getElementById(id); return el ? [id, el.getBoundingClientRect().top + scrollY] : null; }).filter(Boolean), ids);
}
const labelBy = (tops, H) => (f) => { const c = f[2] + H / 2; let k = tops[0]?.[0] ?? "page"; for (const [id, top] of tops) if (c >= top) k = id; return k; };

async function scrollHome(path, name, opts = {}) {
  const { ctx, page, cdp } = await open(path, opts);
  await homeLayout(page);
  const t = await tierState(page);
  if (!opts.throttleFirst) await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
  await page.waitForTimeout(800);
  const tops = await sectionTops(page, HOME_SECTIONS);
  // The idle hero first (3 s), then the scroll.
  await measure(page, `${name}: hero idle 3 s`, () => page.waitForTimeout(3000), { note: { tier: t } });
  await measure(page, `${name}: scroll`, () => wheelToBottom(page), { labelOf: labelBy(tops, H), note: { tier: await tierState(page), tops: Object.fromEntries(tops.map(([k, v]) => [k, Math.round(v)])) } });
  await ctx.close();
}

const scen = {
  async tier() {
    for (const thr of [false, true]) {
      const { ctx, page, cdp } = await open("/", { throttleFirst: thr });
      await homeLayout(page);
      await page.evaluate(() => document.getElementById("work").scrollIntoView({ behavior: "instant" }));
      await page.waitForTimeout(4000);
      const t = await tierState(page);
      console.log(`default tier, cpu ${thr ? cpu : 1}×: ${JSON.stringify(t)} gpu=${await gpuName(page)}`);
      results.push({ name: `tier cpu ${thr ? cpu : 1}`, tier: t });
      await ctx.close();
    }
  },
  async section() {
    const { ctx, page, cdp } = await open("/?tier=full");
    await homeLayout(page);
    const id = process.env.SEC;
    const [top, bottom] = await page.evaluate((id) => { const r = document.getElementById(id).getBoundingClientRect(); return [r.top + scrollY, r.bottom + scrollY]; }, id);
    await page.evaluate((y) => scrollTo({ top: Math.max(0, y), behavior: "instant" }), top - H);
    await page.waitForTimeout(2000);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
    await page.waitForTimeout(600);
    await measure(page, "#" + id + " scroll", () => wheelToBottom(page, { stopY: bottom - H / 2 }), { note: { css: process.env.CSS || "", init: process.env.INIT || "" } });
    await ctx.close();
  },
  async home() { await scrollHome("/?tier=full", "Home ?tier=full"); },
  async "home-default"() { await scrollHome("/", "Home default tier (throttled from load)", { throttleFirst: true }); },
  async pages() {
    const list = process.env.PATHS ? process.env.PATHS.split(",") : ["/portfolio", "/portfolio#list", "/services", "/privacy", ...SLUGS.map((s) => `/work/${s}`)];
    for (const p of list) {
      const list = p.endsWith("#list");
      const { ctx, page, cdp } = await open(list ? "/portfolio" : p);
      if (list) { await page.getByRole("button", { name: /^list$/i }).click(); await page.waitForTimeout(1200); }
      const ids = await page.evaluate(() => [...document.querySelectorAll("main [id], footer[id], #footer")].filter((e) => e.getBoundingClientRect().height > 200).map((e) => e.id).filter((v, i, a) => a.indexOf(v) === i));
      const tops = (await sectionTops(page, ids)).sort((a, b) => a[1] - b[1]);
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
      await page.waitForTimeout(600);
      await measure(page, `${p} scroll`, () => wheelToBottom(page), { labelOf: tops.length ? labelBy([["(top)", 0], ...tops], H) : undefined });
      await ctx.close();
    }
  },
  async trail() {
    const { ctx, page, cdp } = await open("/?tier=full");
    await page.waitForSelector("[data-headset-warm]", { timeout: 60000 }).catch(() => console.log("   (no data-headset-warm)"));
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
    await page.waitForTimeout(800);
    const box = await page.evaluate(() => { const s = document.querySelector("#top [data-stage], #top canvas, #top") || document.body; const r = s.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: Math.min(r.height, innerHeight) }; });
    await measure(page, "hero pointer trail (4 s of circles)", async () => {
      const cx = W / 2, cy = H * 0.5, rx = W * 0.18, ry = H * 0.25;
      const t0 = Date.now();
      while (Date.now() - t0 < 4000) { const a = ((Date.now() - t0) / 1000) * Math.PI * 1.5; await page.mouse.move(cx + rx * Math.cos(a), cy + ry * Math.sin(a)); await page.waitForTimeout(8); }
      await page.waitForTimeout(400);
    }, { note: { box } });
    await ctx.close();
  },
  async theme() {
    const { ctx, page, cdp } = await open("/?tier=full");
    await homeLayout(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
    const flip = async (where) => {
      for (const k of [1, 2]) {
        await page.waitForTimeout(800);
        const btn = page.locator('button[aria-label^="Switch to"]').first();
        const to = await btn.getAttribute("aria-label");
        await measure(page, `theme switch at ${where} (${to})`, async () => { await btn.click(); await page.waitForTimeout(1400); });
      }
    };
    await flip("hero");
    await page.evaluate(() => { const t = document.querySelector("#work [data-arc-track]") || document.getElementById("work"); scrollTo({ top: t.getBoundingClientRect().top + scrollY + 0.4 * Math.max(0, t.offsetHeight - innerHeight), behavior: "instant" }); });
    await page.waitForTimeout(2500);
    await flip("arc");
    await ctx.close();
  },
  async arc() {
    const { ctx, page, cdp } = await open("/?tier=full");
    await homeLayout(page);
    await page.evaluate(() => { const t = document.querySelector("#work [data-arc-track]"); scrollTo({ top: t.getBoundingClientRect().top + scrollY - 10, behavior: "instant" }); });
    await page.waitForFunction(() => document.querySelector("#work [data-scene]")?.dataset.scene === "live", null, { timeout: 30000 }).catch(() => console.log("   (arc scene not live)"));
    await page.waitForTimeout(1500);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
    await page.waitForTimeout(600);
    await page.mouse.move(W - 20, H / 2);
    const end = await page.evaluate(() => { const t = document.querySelector("#work [data-arc-track]"); return t.getBoundingClientRect().top + scrollY + t.offsetHeight - innerHeight; });
    await measure(page, "arc glide: 6 wheel bursts through the #work pin", async () => {
      for (let k = 0; k < 6; k++) { for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 120); await page.waitForTimeout(40); } await page.waitForTimeout(900); }
    }, { note: { scene: await tierState(page), end: Math.round(end) } });
    await ctx.close();
  },
  async "pf-hover"() {
    const { ctx, page, cdp } = await open("/portfolio");
    await page.waitForFunction(() => document.querySelector("[data-work]")?.dataset.ready === "true", null, { timeout: 30000 }).catch(() => {});
    await page.evaluate(() => scrollTo({ top: 300, behavior: "instant" }));
    await page.waitForTimeout(1500);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
    const visit = async (sel) => {
      const boxes = await page.evaluate((sel) => [...document.querySelectorAll(sel)].map((e) => e.getBoundingClientRect()).filter((r) => r.top >= 0 && r.bottom <= innerHeight && r.width > 0).map((r) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 })), sel);
      for (const b of boxes) { await page.mouse.move(b.x, b.y, { steps: 25 }); await page.waitForTimeout(700); }
      await page.mouse.move(W - 10, H - 10, { steps: 15 });
      await page.waitForTimeout(500);
      return boxes.length;
    };
    let n = 0;
    await measure(page, "/portfolio grid hover (each card in view, 0.7 s each)", async () => { n = await visit("[data-work-card]:not([data-upcoming]) [data-face]"); });
    await page.getByRole("button", { name: /^list$/i }).click();
    await page.waitForTimeout(1500);
    await page.evaluate(() => scrollTo({ top: 200, behavior: "instant" }));
    await page.waitForTimeout(800);
    await measure(page, "/portfolio list hover (pointer preview over each row)", async () => { await visit("[data-row]:not([data-upcoming])"); });
    await ctx.close();
  },
  async zoom() {
    {
      const { ctx, page, cdp } = await open("/portfolio");
      await page.waitForFunction(() => document.querySelector("[data-work]")?.dataset.ready === "true", null, { timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(1500);
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
      await page.waitForTimeout(600);
      const face = page.locator("[data-work-card]:not([data-upcoming]) [data-face]").first();
      const bb = await face.boundingBox();
      await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2, { steps: 5 });
      await page.waitForTimeout(700);
      await measure(page, "zoom /portfolio card 1 → case study", async () => { await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForURL(/\/work\//, { timeout: 30000 }); await page.waitForTimeout(1800); });
      await measure(page, "zoom back (Back → /portfolio)", async () => { await page.goBack(); await page.waitForURL(/\/portfolio$/, { timeout: 30000 }); await page.waitForTimeout(1800); });
      await ctx.close();
    }
    {
      const { ctx, page, cdp } = await open("/?tier=full");
      await homeLayout(page);
      await page.evaluate(() => { const t = document.querySelector("#work [data-arc-track]"); scrollTo({ top: Math.round(t.getBoundingClientRect().top + scrollY + 0.4 * (t.offsetHeight - innerHeight)), behavior: "instant" }); });
      await page.waitForFunction(() => document.querySelector("#work [data-scene]")?.dataset.scene === "live" && document.querySelector("#work")?.hasAttribute("data-arc-arrived"), null, { timeout: 30000 }).catch(() => console.log("   (arc not live)"));
      await page.waitForTimeout(1500);
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
      await page.waitForTimeout(600);
      const fr = await page.locator("#work [data-arc-frame]").boundingBox();
      await page.mouse.move(fr.x + fr.width / 2, fr.y + fr.height / 2, { steps: 5 });
      await page.waitForTimeout(700);
      await measure(page, "zoom arc centre card → case study", async () => { await page.mouse.click(fr.x + fr.width / 2, fr.y + fr.height / 2); await page.waitForURL(/\/work\//, { timeout: 30000 }); await page.waitForTimeout(1800); });
      await measure(page, "zoom back (Back → Home arc)", async () => { await page.goBack(); await page.waitForURL(/tier=full/, { timeout: 30000 }); await page.waitForTimeout(2200); });
      await ctx.close();
    }
  },
};

for (const s of scenA.split(",")) {
  if (!scen[s]) { console.error(`unknown scenario ${s}`); continue; }
  try { await scen[s](); } catch (e) { console.error(`scenario ${s} failed: ${e.message.split("\n")[0]}`); }
}
if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify(results, null, 1));
await browser.close();
