// The theme-switch matrix for the V5 perf pass PROVE step
// (docs/v5/perf-2026-12.md → "PROVE"): the site's real theme toggle (the CRT
// flick) at each place, light → dark and dark → light, on the throttled
// desktop or the USB phone. Per place and direction:
//   - the flick: 60 Hz-eq fps and the worst rAF frame (desktop) or presented
//     fps and the longest presented gap (phone, Display::FrameDisplayed), and
//     main-thread busy time (CDP Performance.getMetrics TaskDuration delta);
//   - correctness: once settled, a screenshot against a fresh load of the same
//     page in the new theme, scrolled to the same spot. A second fresh load is
//     the floor: pixels that differ between the two fresh loads (running
//     animations, canvases, the cursor mist) are masked (dilated), and each
//     masked region is named (elementFromPoint) and its mean colour compared
//     (a canvas left in the old theme would still show there);
//   - scroll position, sticky pins and the section's data-* state before and
//     after; the CRT overlay hidden and html[data-theme-freeze] gone ("crt"),
//     no animation left on the overlay ("vt"), the .dark class right; console
//     errors.
//
// usage: node theme-matrix.mjs <base-url> <desktop|phone> <outdir> [place,...]
//   desktop: Playwright Chromium, 1366 × 768, CPU throttled (CPU=4) for the flick only
//   phone:   connectOverCDP on localhost:9222 (adb forward/reverse as phone-sections.mjs).
//            The toggle is in the phone menu: Menu → tap the toggle → Close, as a visitor.
//   DIRS=ld,dl  the directions (default both); SAVE=1 keeps every screenshot
//   FLICK_ONLY=1  the flick's timing and the state checks only (no fresh loads, no diff)
//   ADB, SERIAL  thermal reads on the phone (as phone-sections.mjs)
// Run from the repo root so @playwright/test and sharp resolve.
import { chromium } from "@playwright/test";
import { crtHook, CRT_MARKS } from "./flight-marks.mjs";
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const sharp = createRequire(import.meta.url)("sharp");

const [base0, device = "desktop", outdir = "theme-out", placesA] = process.argv.slice(2);
const base = base0.replace(/\/$/, "");
const PHONE = device === "phone";
const CPU = +(process.env.CPU || 4);
const W = 1366, H = 768;
mkdirSync(outdir, { recursive: true });
const DIRS = (process.env.DIRS || "ld,dl").split(",");

// ---------- places ----------
// spot(): runs in the page, returns the scroll target.
const center = (sel) => `(() => { const e = document.querySelector(${JSON.stringify(sel)}); const r = e.getBoundingClientRect(); return Math.max(0, Math.round(r.top + scrollY + r.height / 2 - innerHeight / 2)); })()`;
const trackAt = (sel, f) => `(() => { const t = document.querySelector(${JSON.stringify(sel)}); return Math.round(t.getBoundingClientRect().top + scrollY + ${f} * Math.max(0, t.offsetHeight - innerHeight)); })()`;
const HOME = PHONE ? "/" : "/?tier=full";
const PLACES = [
  // mask: elements whose running animation is out of phase with a fresh load's (named masks).
  { name: "home-hero", path: HOME, spot: "0", sec: "#top", mask: PHONE ? ["[data-hero-photo]+30%"] : [] }, // the touch ghost lap round the headset
  { name: "home-about", path: HOME, spot: center("#about"), sec: "#about" },
  { name: "home-work", path: HOME, spot: PHONE ? center("#work [data-arc-deck]") : trackAt("#work [data-arc-track]", 0.4), sec: "#work" },
  { name: "home-skills", path: HOME, spot: center("#skills"), sec: "#skills" },
  { name: "home-timeline", path: HOME, spot: center("#timeline"), sec: "#timeline" },
  { name: "home-lens", path: HOME, spot: PHONE ? center("#lens [data-viewfinder]") : trackAt("#lens [data-lens-track]", 0.4), sec: "#lens" },
  { name: "home-footer", path: HOME, spot: "document.documentElement.scrollHeight - innerHeight", sec: "#footer" },
  { name: "portfolio-grid", path: "/portfolio", spot: "300", sec: "main" },
  { name: "portfolio-list", path: "/portfolio", list: true, spot: "200", sec: "main" },
  { name: "case-hero", path: "/work/aloys-travels", spot: "0", sec: "main" },
  { name: "case-mosaic", path: "/work/aloys-travels", spot: center("[data-mosaic]"), sec: "[data-mosaic]" },
  { name: "services-mid", path: "/services", spot: "Math.round((document.documentElement.scrollHeight - innerHeight) / 2)", sec: "main" },
  { name: "privacy", path: "/privacy", spot: "0", sec: "main" },
];
const places = placesA ? PLACES.filter((p) => placesA.split(",").includes(p.name)) : PLACES;

// ---------- browser ----------
const browser = PHONE
  ? await chromium.connectOverCDP("http://localhost:9222")
  : await chromium.launch({ channel: "chromium", headless: !process.env.HEADED, args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11"] });
const adb = (args) => { if (!process.env.ADB) return ""; try { return execFileSync(process.env.ADB, [...(process.env.SERIAL ? ["-s", process.env.SERIAL] : []), "shell", ...args], { encoding: "utf8" }).trim(); } catch { return "?"; } };
const thermal = () => {
  if (!process.env.ADB) return "";
  const f = adb(["cat", "/sys/devices/system/cpu/cpu7/cpufreq/scaling_cur_freq", "/sys/devices/system/cpu/cpu7/cpufreq/scaling_max_freq"]).split(/\s+/);
  const t = adb(["dumpsys", "battery"]).match(/temperature: (\d+)/)?.[1];
  return `big core ${(+f[0] / 1e6).toFixed(2)}/${(+f[1] / 1e6).toFixed(2)} GHz, battery ${t ? (+t / 10).toFixed(1) : "?"} °C`;
};
let phonePage = null, phoneCdp = null;
if (PHONE) {
  const ctx = browser.contexts()[0];
  phonePage = ctx.pages().find((p) => p.url().startsWith(base)) || ctx.pages().find((p) => p.url().startsWith("http://localhost")) || (await ctx.newPage());
  await phonePage.bringToFront();
  phoneCdp = await ctx.newCDPSession(phonePage);
}
const errors = [];
let errSink = null;

// Opens the place in a theme (fresh load), at its spot, settled. Returns {page, cdp, close}.
async function load(place, theme) {
  let page, cdp, close;
  if (PHONE) {
    page = phonePage; cdp = phoneCdp; close = async () => {};
    if (!page.url().startsWith(base)) await page.goto(base + "/privacy", { waitUntil: "load", timeout: 90000 });
    await page.evaluate((t) => { localStorage.setItem("theme", t); }, theme);
    await page.goto("about:blank").catch(() => {});
    await page.goto(base + place.path, { waitUntil: "load", timeout: 90000 });
  } else {
    const ctx = await browser.newContext({ viewport: { width: W, height: H } });
    await ctx.addInitScript((t) => { try { if (!sessionStorage.getItem("__thm")) { localStorage.setItem("theme", t); sessionStorage.setItem("__thm", "1"); } } catch {} }, theme);
    page = await ctx.newPage();
    cdp = await ctx.newCDPSession(page);
    close = () => ctx.close();
    await page.goto(base + place.path, { waitUntil: "load", timeout: 120000 });
  }
  if (!page.__errHooked) {
    page.__errHooked = true;
    page.on("console", (m) => { if (m.type() === "error") errSink?.push(`console: ${m.text().slice(0, 200)}`); });
    page.on("pageerror", (e) => errSink?.push(`pageerror: ${e.message.slice(0, 200)}`));
  }
  await page.waitForFunction(() => !document.querySelector(".morph-loader") && document.querySelector("[data-curtain]")?.dataset.curtain === "idle", null, { timeout: 90000 });
  if (place.path.startsWith("/?") || place.path === "/") {
    await page.waitForFunction(() => { const w = document.querySelector("#work")?.dataset.arcMode, l = document.querySelector("#lens")?.dataset.lensMode; return w && w !== "static" && l && l !== "static"; }, null, { timeout: 60000 }).catch(() => {});
  }
  await page.waitForTimeout(1200);
  if (place.list) { await page.getByRole("button", { name: /^list$/i }).click(); await page.waitForTimeout(1200); }
  const y = await page.evaluate(place.spot);
  await page.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), y);
  await page.waitForTimeout(1500);
  // Lenis may round or re-sync: put it back if it drifted.
  const y1 = await page.evaluate(() => scrollY);
  if (Math.abs(y1 - y) > 2) { await page.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), y); await page.waitForTimeout(800); }
  if (!PHONE) {
    // The pointer rests on the toggle in every variant (its hover state, the cursor, the mist).
    const b = await page.locator('button[aria-label^="Switch to"]').first().boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 4 });
  }
  await page.waitForTimeout(2500); // entrances in view finish
  return { page, cdp, close, y };
}

const state = (page, sec) => page.evaluate((sec) => {
  const el = document.querySelector(sec);
  const data = (e) => (e ? Object.fromEntries(Object.entries(e.dataset).filter(([k]) => !/^(in|hover|arcHover)$/.test(k))) : null);
  const sticky = [...document.querySelectorAll("main *, footer *")].filter((e) => getComputedStyle(e).position === "sticky").map((e) => Math.round(e.getBoundingClientRect().top)).slice(0, 12);
  return {
    y: Math.round(scrollY), dark: document.documentElement.classList.contains("dark"),
    // Since 5eca4e7 (no view transition): "crt" = the overlay still showing or
    // the colour fades still frozen; "vt" = animations still on the overlay.
    crt: !!document.querySelector(".crt:not([hidden])") || document.documentElement.hasAttribute("data-theme-freeze"),
    vt: document.getAnimations().filter((a) => a.effect?.target?.closest?.(".crt")).length,
    secTop: el ? Math.round(el.getBoundingClientRect().top) : null, secData: data(el),
    work: data(document.querySelector("#work")), lens: data(document.querySelector("#lens")), vf: document.querySelector("#lens [data-viewfinder]")?.dataset.shown ?? null,
    sticky, h: innerHeight,
  };
}, sec);

const shot = (page) => page.screenshot({ animations: "allow" });

// ---------- the flick ----------
// The flick is timed from the input to the switch-on's end (marks from
// flight-marks.mjs → crtHook, on the CRT overlay's Web Animations since
// 5eca4e7: vt-ready when the switch-off's animation starts, vt-end when the
// switch-on's has finished). Over that window: the fps (desktop: 60 Hz-eq
// of rAF frames; phone: presented frames per second), the longest gap between
// frames (the input → first frame included), the latency to the first frame
// of the animation, and the animation's own fps (vt-ready → vt-end). Busy time
// is the main thread's TaskDuration over the whole 1.4 s after the input.
const hookVT = (page) => page.evaluate(crtHook);
// The switch-on waits for the new theme's frames, so a slow flick can end
// after the 1.4 s window: frames are kept until vt-end (at most 6 s more).
// The busy time stays the 1.4 s after the input.
const waitEnd = (page) => page.waitForFunction(() => performance.getEntriesByName("vt-end").length > 0, null, { timeout: 6000, polling: 100 }).then(() => page.waitForTimeout(100), () => {});
function flickStats(fr, m) {
  // fr: frame times (ms, one clock with m); m: {start, ready, end}
  const end = m.end ?? m.start + 1400;
  const w = fr.filter((t) => t > m.start && t <= end + 1);
  const pts = [m.start, ...w];
  const gaps = pts.slice(1).map((t, i) => t - pts[i]);
  const dur = end - m.start;
  const fps = PHONE ? (1000 * w.length) / dur : (60 * new Set(w.map((t) => Math.floor(t / (1000 / 60)))).size) / (dur / (1000 / 60));
  const anim = m.ready !== undefined ? fr.filter((t) => t > m.ready && t <= end + 1) : [];
  const animFps = m.ready !== undefined ? (PHONE ? (1000 * anim.length) / (end - m.ready) : (60 * new Set(anim.map((t) => Math.floor(t / (1000 / 60)))).size) / ((end - m.ready) / (1000 / 60))) : null;
  const first = m.ready !== undefined ? fr.find((t) => t > m.ready) : undefined;
  return { fps: Math.min(60, fps), worst: Math.round(Math.max(0, ...gaps)), over50: gaps.filter((g) => g > 50).length, window: Math.round(dur), latency: first !== undefined ? Math.round(first - m.start) : null, animFps: animFps === null ? null : Math.min(60, animFps), vt: m.end !== undefined };
}
async function flick(page, cdp) {
  await cdp.send("Performance.enable").catch(() => {});
  const task = async () => (await cdp.send("Performance.getMetrics")).metrics.find((m) => m.name === "TaskDuration")?.value ?? 0;
  await hookVT(page);
  await page.evaluate((ns) => { for (const n of ["flick-start", ...ns]) performance.clearMarks(n); }, CRT_MARKS);
  if (!PHONE) {
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU });
    await page.waitForTimeout(600);
    const btn = page.locator('button[aria-label^="Switch to"]').first();
    const b = await btn.boundingBox();
    await page.evaluate(() => { window.__fr = []; window.__frOn = true; const f = (t) => { window.__fr.push(t); if (window.__frOn) requestAnimationFrame(f); }; requestAnimationFrame(f); });
    await page.waitForTimeout(200);
    const t0 = await task();
    await page.evaluate(() => performance.mark("flick-start"));
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    await page.waitForTimeout(1400);
    const t1 = await task();
    await waitEnd(page);
    const { fr, m } = await page.evaluate(() => { window.__frOn = false; const m = {}; for (const [k, n] of [["start", "flick-start"], ["ready", "vt-ready"], ["end", "vt-end"]]) { const e = performance.getEntriesByName(n).at(-1); if (e) m[k] = e.startTime; } return { fr: window.__fr, m }; });
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    return { ...flickStats(fr, m), busy: Math.round((t1 - t0) * 1000) };
  }
  // Phone: open the menu, tap its toggle (traced), close the menu.
  const tap = (x, y) => cdp.send("Input.synthesizeTapGesture", { x: Math.round(x), y: Math.round(y), gestureSourceType: "touch" });
  const menuBtn = page.locator('button[aria-controls="site-menu"]');
  const direct = !!process.env.DIRECT; // DIRECT=1: the toggle's own click() with the menu shut (attribution only; no visitor can do this)
  let b = await menuBtn.boundingBox();
  if (!direct) { await tap(b.x + b.width / 2, b.y + b.height / 2); await page.waitForTimeout(1200); }
  const btn = page.locator('#site-menu button[aria-label^="Switch to"]');
  b = await btn.boundingBox();
  const bs = await browser.newBrowserCDPSession();
  const chunks = [];
  bs.on("Tracing.dataCollected", (e) => chunks.push(...e.value));
  const done = new Promise((r) => bs.on("Tracing.tracingComplete", r));
  await bs.send("Tracing.start", { traceConfig: { includedCategories: ["viz", "benchmark", "blink.user_timing"], excludedCategories: ["*"] }, transferMode: "ReportEvents" });
  await page.waitForTimeout(300);
  const t0 = await task();
  await page.evaluate(() => performance.mark("flick-start"));
  if (direct) await btn.evaluate((e) => e.click()); else await tap(b.x + b.width / 2, b.y + b.height / 2);
  await page.waitForTimeout(1400);
  const t1 = await task();
  await waitEnd(page);
  await bs.send("Tracing.end");
  await done;
  await bs.detach().catch(() => {});
  const mk = (n) => chunks.filter((e) => e.name === n).map((e) => e.ts / 1000).at(-1);
  const m = { start: mk("flick-start"), ready: mk("vt-ready"), end: mk("vt-end") };
  const fr = chunks.filter((e) => e.name === "Display::FrameDisplayed").map((e) => e.ts / 1000).sort((a, c) => a - c);
  b = await menuBtn.boundingBox();
  if (!direct) await tap(b.x + b.width / 2, b.y + b.height / 2); // Close
  await page.waitForTimeout(600);
  return { ...flickStats(fr, m), busy: Math.round((t1 - t0) * 1000) };
}

// ---------- diffs ----------
async function raw(png) { const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true }); return { data, w: info.width, h: info.height, c: info.channels }; }
function pxdiff(A, B) {
  const w = Math.min(A.w, B.w), h = Math.min(A.h, B.h), d = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * A.w + x) * A.c, j = (y * B.w + x) * B.c;
    d[y * w + x] = Math.max(Math.abs(A.data[i] - B.data[j]), Math.abs(A.data[i + 1] - B.data[j + 1]), Math.abs(A.data[i + 2] - B.data[j + 2]));
  }
  return { d, w, h };
}
// Regions on a coarse grid (cell px) of pixels over thr: connected cells → bboxes.
function regions(d, w, h, thr, cell, keep = () => true) {
  const gw = Math.ceil(w / cell), gh = Math.ceil(h / cell), g = new Uint8Array(gw * gh);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[y * w + x] > thr && keep(x, y)) g[((y / cell) | 0) * gw + ((x / cell) | 0)] = 1;
  const seen = new Uint8Array(gw * gh), out = [];
  for (let s = 0; s < g.length; s++) if (g[s] && !seen[s]) {
    let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, n = 0; const st = [s]; seen[s] = 1;
    while (st.length) { const k = st.pop(), gx = k % gw, gy = (k / gw) | 0; n++; x0 = Math.min(x0, gx); x1 = Math.max(x1, gx); y0 = Math.min(y0, gy); y1 = Math.max(y1, gy);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const nx = gx + dx, ny = gy + dy; if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue; const q = ny * gw + nx; if (g[q] && !seen[q]) { seen[q] = 1; st.push(q); } } }
    out.push({ x0: x0 * cell, y0: y0 * cell, x1: Math.min(w, (x1 + 1) * cell), y1: Math.min(h, (y1 + 1) * cell), cells: n });
  }
  return out.sort((a, b) => (b.x1 - b.x0) * (b.y1 - b.y0) - (a.x1 - a.x0) * (a.y1 - a.y0));
}
const mean = (A, r) => { let s = [0, 0, 0], n = 0; for (let y = r.y0; y < r.y1; y += 2) for (let x = r.x0; x < r.x1; x += 2) { const i = (y * A.w + x) * A.c; s[0] += A.data[i]; s[1] += A.data[i + 1]; s[2] += A.data[i + 2]; n++; } return s.map((v) => v / Math.max(1, n)); };
const dist = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));

async function compare(S, F1, F2, page, scale, named = []) {
  const [s, f1, f2] = await Promise.all([S, F1, F2].map(raw));
  const sizes = `${s.w}x${s.h} / ${f1.w}x${f1.h} / ${f2.w}x${f2.h}`;
  const main = pxdiff(s, f1), floor = pxdiff(f2, f1);
  const { w, h } = main;
  // Mask: floor pixels over 8, dilated by 8 css px.
  const R = Math.round(8 * scale), mask = new Uint8Array(w * h);
  const fr = regions(floor.d, w, h, 8, Math.max(4, Math.round(4 * scale)));
  for (const r of fr) for (let y = Math.max(0, r.y0 - R); y < Math.min(h, r.y1 + R); y++) mask.fill(1, y * w + Math.max(0, r.x0 - R), y * w + Math.min(w, r.x1 + R));
  for (const { r } of named) for (let y = Math.max(0, Math.floor(r.y0 * scale)); y < Math.min(h, Math.ceil(r.y1 * scale)); y++) mask.fill(1, y * w + Math.max(0, Math.floor(r.x0 * scale)), y * w + Math.min(w, Math.ceil(r.x1 * scale)));
  let rawMax = 0, rawN = 0, max = 0, n8 = 0, n32 = 0;
  for (let i = 0; i < w * h; i++) { const v = main.d[i]; if (v) { rawN++; if (v > rawMax) rawMax = v; } if (!mask[i]) { if (v > max) max = v; if (v > 8) n8++; if (v > 32) n32++; } }
  const out = regions(main.d, w, h, 8, Math.max(4, Math.round(4 * scale)), (x, y) => !mask[y * w + x]).slice(0, 6);
  const name = (r) => page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); if (!e) return "?"; const id = (n) => `${n.tagName.toLowerCase()}${n.id ? "#" + n.id : ""}${[...n.attributes].filter((a) => a.name.startsWith("data-")).slice(0, 2).map((a) => `[${a.name}]`).join("")}`; const p = e.closest("[id], section, [data-stage], canvas") ; return id(e) + (p && p !== e ? " in " + id(p) : ""); }, [(r.x0 + r.x1) / 2 / scale, (r.y0 + r.y1) / 2 / scale]).catch(() => "?");
  const css = (r) => `${Math.round(r.x0 / scale)},${Math.round(r.y0 / scale)}-${Math.round(r.x1 / scale)},${Math.round(r.y1 / scale)}`;
  const left = [];
  for (const r of out) { let m = 0; for (let y = r.y0; y < r.y1; y++) for (let x = r.x0; x < r.x1; x++) if (!mask[y * w + x]) m = Math.max(m, main.d[y * w + x]); left.push({ box: css(r), max: m, el: await name(r) }); }
  // Masked regions: named, and their mean colour (switched vs fresh, against the floor's own spread).
  const masked = [];
  const mr = regions(mask, w, h, 0, Math.max(8, Math.round(8 * scale))).slice(0, 6);
  for (const r of mr) masked.push({ box: css(r), el: await name(r), meanVsFresh: Math.round(dist(mean(s, r), mean(f1, r))), floorMean: Math.round(dist(mean(f2, r), mean(f1, r))) });
  for (const { sel, r } of named) { const q = { x0: Math.max(0, Math.round(r.x0 * scale)), y0: Math.max(0, Math.round(r.y0 * scale)), x1: Math.min(w, Math.round(r.x1 * scale)), y1: Math.min(h, Math.round(r.y1 * scale)) }; if (q.x1 > q.x0 && q.y1 > q.y0) masked.unshift({ box: css(q), el: `named mask ${sel}`, meanVsFresh: Math.round(dist(mean(s, q), mean(f1, q))), floorMean: Math.round(dist(mean(f2, q), mean(f1, q))) }); }
  return { sizes, rawMax, rawN, max, n8, n32, left, masked };
}

// ---------- run ----------
const results = [];
for (const place of places) {
  for (const dir of DIRS) {
    const [from, to] = dir === "ld" ? ["light", "dark"] : ["dark", "light"];
    const tag = `${place.name}-${dir}`;
    console.log(`\n== ${tag} (${from} → ${to})${PHONE ? " — " + thermal() : ""}`);
    try {
      // Two fresh loads in the target theme: the reference and the floor.
      const pngs = [];
      for (let k = 0; k < (process.env.FLICK_ONLY ? 0 : 2); k++) {
        errSink = [];
        const L = await load(place, to);
        await L.page.waitForTimeout(PHONE ? 4400 : 3600); // ≈ the switch variant's flick + settle
        const st = await state(L.page, place.sec);
        pngs.push({ png: await shot(L.page), st });
        if (errSink.length) errors.push(`${tag} fresh ${to} #${k + 1}: ${errSink.join(" | ")}`);
        await L.close();
      }
      // The switch.
      errSink = [];
      const L = await load(place, from);
      const before = await state(L.page, place.sec);
      const loadErrs = errSink.splice(0);
      const fl = await flick(L.page, L.cdp);
      const flickErrs = errSink.splice(0);
      await L.page.waitForTimeout(2000);
      const after = await state(L.page, place.sec);
      const S = await shot(L.page);
      const scale = PHONE ? await L.page.evaluate(() => devicePixelRatio) : 1;
      // "sel+N%": the element's box grown by N % of its size on every side.
      const named = await L.page.evaluate((sels) => sels.flatMap((m) => { const [sel, pad = "0"] = m.split("+"); const k = parseFloat(pad) / 100; return [...document.querySelectorAll(sel)].map((e) => { const b = e.getBoundingClientRect(); return { sel: m, r: { x0: b.left - k * b.width, y0: b.top - k * b.height, x1: b.right + k * b.width, y1: b.bottom + k * b.height } }; }); }), place.mask || []);
      const cmp = process.env.FLICK_ONLY ? { sizes: "-", rawMax: -1, rawN: 0, max: -1, n8: 0, n32: 0, left: [], masked: [] } : await compare(S, pngs[0].png, pngs[1].png, L.page, scale, named);
      if (process.env.SAVE || cmp.max > 8) {
        writeFileSync(`${outdir}/${tag}-switched.png`, S);
        writeFileSync(`${outdir}/${tag}-fresh.png`, pngs[0].png);
        writeFileSync(`${outdir}/${tag}-fresh2.png`, pngs[1].png);
      }
      const posOk = before.y === after.y && before.secTop === after.secTop && JSON.stringify(before.sticky) === JSON.stringify(after.sticky);
      const stOk = !after.crt && after.vt === 0 && after.dark === (to === "dark");
      const freshY = pngs[0]?.st.y;
      const r = { tag, flick: fl, before, after, freshY, posOk, stOk, cmp, errs: [...loadErrs, ...flickErrs, ...errSink] };
      results.push(r);
      console.log(`   flick (input → transition end, ${fl.window} ms${fl.vt ? "" : ", NO vt-end"}): ${fl.fps.toFixed(1)} fps, worst gap ${fl.worst} ms, >50 ms ${fl.over50}; first animated frame at ${fl.latency} ms, animation ${fl.animFps?.toFixed(1)} fps; main-thread busy ${fl.busy} ms (1.4 s)`);
      console.log(`   state: y ${before.y}→${after.y} (fresh ${freshY}), section top ${before.secTop}→${after.secTop}, sticky ${JSON.stringify(before.sticky)}→${JSON.stringify(after.sticky)}; dark=${after.dark} crt=${after.crt} vt=${after.vt}; ${posOk ? "POS OK" : "POS CHANGED"} ${stOk ? "STATE OK" : "STATE WRONG"}`);
      if (JSON.stringify(before.secData) !== JSON.stringify(after.secData) || JSON.stringify(before.work) !== JSON.stringify(after.work) || JSON.stringify(before.lens) !== JSON.stringify(after.lens) || before.vf !== after.vf) console.log(`   data changed: ${JSON.stringify({ sec: [before.secData, after.secData], work: [before.work, after.work], lens: [before.lens, after.lens], vf: [before.vf, after.vf] })}`);
      console.log(`   vs fresh ${to}: raw max ${cmp.rawMax} (${cmp.rawN} px); outside the floor mask max ${cmp.max}, ${cmp.n8} px > 8, ${cmp.n32} px > 32 [${cmp.sizes}]`);
      for (const l of cmp.left) console.log(`      unmasked diff ${l.box} max ${l.max}: ${l.el}`);
      for (const m of cmp.masked) console.log(`      masked ${m.box}: ${m.el}; mean colour vs fresh ${m.meanVsFresh} (floor ${m.floorMean})`);
      if (r.errs.length) console.log(`   errors: ${r.errs.join(" | ")}`);
      await L.close();
    } catch (e) {
      console.log(`   FAILED: ${e.message.split("\n")[0]}`);
      results.push({ tag, failed: e.message.split("\n")[0] });
    }
  }
}
if (errors.length) console.log(`\nfresh-load errors:\n${errors.join("\n")}`);
writeFileSync(`${outdir}/theme-${device}.json`, JSON.stringify(results, null, 1));
if (!PHONE) await browser.close(); else await browser.close().catch(() => {});
