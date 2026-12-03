// Proof for perf round 3 B (the hero headset's build is kept across page
// changes): the hero's stage after a return to Home against a cold load,
// frame-matched on Playwright's fake clock, desktop 1366 × 768 at ?tier=full.
//
// A run loads Home with the fake clock installed and running, waits for the
// headset to be drawn and warm, and for `return` first goes to /portfolio by
// the nav and comes back with the browser's Back (a client navigation: the
// Stage and, with the fix, the kept build survive it). Then the clock is
// paused on a whole 16 ms tick, every CSS/Web animation still running (loops
// outside the canvas: the HUD) is paused at 0, and the stage's box is
// screenshotted after every 16 ms step:
//   scan:  two scan periods (the idle scan band lifts the wireframe's lines);
//   trail: inside a scan's rest, a pointer stroke across the headset at one
//          fake instant (pointer events dispatched in the page; the real
//          pointer is never used, and the nav is clicked by a click event),
//          then the trail's in-game layer (the baked light, the compiled
//          shaders) fading over 1 s.
// SCAN_FRAMES=0 skips the scan capture.
// The scan's phase differs between runs (it counts from the draw's end), so
// --diff matches scans by their sweep starts (pairs of starts, best pair);
// the trail frames match one for one.
//
// usage: node hero-return-identical.mjs <base-url> <outdir> cold|return
//        node hero-return-identical.mjs --diff <dirA> <dirB>
// Run from the repo root so @playwright/test and sharp resolve.
import { chromium } from "@playwright/test";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
const sharp = createRequire(import.meta.url)("sharp");
const args = process.argv.slice(2);
const SCAN_FRAMES = +(process.env.SCAN_FRAMES ?? 380), TRAIL_FRAMES = 64, SWEEP = 100;

if (args[0] === "--diff") {
  const [, a, b] = args;
  const ma = JSON.parse(readFileSync(`${a}/meta.json`, "utf8")), mb = JSON.parse(readFileSync(`${b}/meta.json`, "utf8"));
  const cache = new Map();
  const raw = async (f) => { if (!cache.has(f)) cache.set(f, await sharp(f).raw().toBuffer({ resolveWithObject: true })); return cache.get(f); };
  const diff = async (fa, fb) => {
    if (fa.hash === fb.hash) return { m: 0, c: 0 };
    const [x, y] = await Promise.all([raw(`${a}/${fa.file}`), raw(`${b}/${fb.file}`)]);
    if (x.info.width !== y.info.width || x.info.height !== y.info.height) return { m: 255, c: -1 };
    let m = 0, c = 0;
    for (let i = 0; i < x.data.length; i += x.info.channels) {
      let d = 0;
      for (let k = 0; k < 3; k++) d = Math.max(d, Math.abs(x.data[i + k] - y.data[i + k]));
      if (d) c++;
      if (d > m) m = d;
    }
    return { m, c };
  };
  // The resting frame: the most common one.
  const rest = (fr) => { const n = {}; for (const f of fr) n[f.hash] = (n[f.hash] || 0) + 1; return Object.entries(n).sort((p, q) => q[1] - p[1])[0][0]; };
  const ra = ma.scan.length ? rest(ma.scan) : null, rb = mb.scan.length ? rest(mb.scan) : null;
  const starts = (fr, r) => fr.map((f, i) => (f.hash !== r && i > 0 && fr[i - 1].hash === r ? i : -1)).filter((i) => i >= 0);
  const sa = starts(ma.scan, ra), sb = starts(mb.scan, rb);
  const restA = ma.scan.find((f) => f.hash === ra), restB = mb.scan.find((f) => f.hash === rb);
  const rd = restA && restB ? await diff(restA, restB) : { m: 0, c: 0 };
  console.log(`rest frame: ${ma.scan.filter((f) => f.hash === ra).length}/${ma.scan.length} vs ${mb.scan.filter((f) => f.hash === rb).length}/${mb.scan.length} frames at rest; rest vs rest max ${rd.m} (${rd.c} px)`);
  console.log(`sweep starts: A ${sa.join(",")} | B ${sb.join(",")}`);
  let best = null;
  for (const i of sa) for (const j of sb) {
    let max = 0, differ = 0, n = 0;
    for (let k = -2; k < SWEEP; k++) {
      const fa = ma.scan[i + k], fb = mb.scan[j + k];
      if (!fa || !fb) continue;
      const d = await diff(fa, fb);
      n++;
      if (d.m) differ++;
      max = Math.max(max, d.m);
    }
    console.log(`  sweep A@${i} vs B@${j}: ${n} frames, ${differ} differ, max ${max}`);
    if (!best || max < best.max) best = { i, j, max, differ, n };
  }
  console.log(`scan, best-matched sweep: max ${best?.max} (${best?.differ}/${best?.n} differ)`);
  let tmax = 0, tdiffer = 0;
  const n = Math.min(ma.trail.length, mb.trail.length);
  for (let k = 0; k < n; k++) {
    const d = await diff(ma.trail[k], mb.trail[k]);
    if (d.m) tdiffer++;
    tmax = Math.max(tmax, d.m);
  }
  const lit = ma.trail.filter((f) => f.hash !== ra).length;
  console.log(`trail: ${n} frames (${lit} not at rest in A), ${tdiffer} differ, max ${tmax}`);
  console.log(`MAX ${Math.max(rd.m, best?.max ?? 0, tmax)}`);
  process.exit(0);
}

const [base0, outdir, mode = "cold"] = args;
const base = base0.replace(/\/$/, "");
mkdirSync(outdir, { recursive: true });
const browser = await chromium.launch({ channel: "chromium", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11"] });
const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
await ctx.addInitScript(() => {
  let s = 1234567;
  Math.random = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
});
const page = await ctx.newPage();
await page.clock.install();
const ready = async () => {
  await page.waitForFunction(() => !document.querySelector(".morph-loader") && document.querySelector("[data-curtain]")?.dataset.curtain === "idle", null, { timeout: 90000 });
  await page.waitForFunction(() => document.querySelector('[data-headset="drawn"]')?.hasAttribute("data-headset-warm"), null, { timeout: 60000 });
};
await page.goto(base + "/?tier=full", { waitUntil: "load", timeout: 120000 });
await ready();
await page.waitForTimeout(1500);
if (mode === "return") {
  // A click event, not the mouse: the real pointer stays untouched in every
  // mode (its history would show in the custom cursor and the trail).
  await page.evaluate(() => [...document.querySelectorAll('nav a[href="/portfolio"]')].find((a) => a.offsetParent).click());
  await page.waitForURL(/\/portfolio/, { timeout: 30000 });
  await page.waitForTimeout(2500);
  await page.goBack();
  await page.waitForURL(/tier=full/, { timeout: 30000 });
  await ready();
}
await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
await page.waitForTimeout(3000);

await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 50);
const p0 = await page.evaluate(() => performance.now());
if (p0 % 16) await page.clock.runFor(16 - (p0 % 16));
await page.evaluate(() => {
  for (const a of document.getAnimations()) {
    if (a.playState !== "running") continue;
    a.pause();
    if (a.effect?.getComputedTiming().iterations === Infinity) a.currentTime = 0;
  }
});
const box = await page.evaluate(() => { const r = document.querySelector('[data-headset="drawn"]').getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) }; });
const meta = { base, mode, box, scan: [], trail: [] };
const shot = async (list, name) => {
  const buf = await page.screenshot({ clip: box });
  writeFileSync(`${outdir}/${name}`, buf);
  const { data } = await sharp(buf).raw().toBuffer({ resolveWithObject: true });
  list.push({ file: name, hash: createHash("sha1").update(data).digest("hex").slice(0, 12) });
};
for (let j = 0; j < SCAN_FRAMES; j++) {
  await page.clock.runFor(16);
  await page.waitForTimeout(15);
  await shot(meta.scan, `scan-${String(j).padStart(3, "0")}.png`);
}
// The trail runs inside a scan's rest (1.5 s of every 3 s): the scan's phase
// differs between runs by a fraction of a frame, so a band crossing the trail
// would differ too. Step until a sweep has run and three frames in a row
// match: the rest has just begun.
{
  const hashNow = async () => createHash("sha1").update(await page.screenshot({ clip: box })).digest("hex");
  let prev = await hashNow(), swept = false, same = 0;
  for (let k = 0; k < 400 && !(swept && same >= 3); k++) {
    await page.clock.runFor(16);
    await page.waitForTimeout(15);
    const h = await hashNow();
    if (h !== prev) { swept = true; same = 0; } else same++;
    prev = h;
  }
}
// A stroke across the headset, all at one fake instant, then its fade. The
// pointer events are dispatched in the page, one by one: real input is
// rAF-aligned and may coalesce moves differently from run to run (the
// trail's speed, and so its width, would differ).
await page.evaluate(({ x0, x1, y }) => {
  const stage = document.querySelector('[data-headset="drawn"]');
  const ev = (type, x, target) => target.dispatchEvent(new PointerEvent(type, { bubbles: type !== "pointerenter", clientX: x, clientY: y, pointerType: "mouse", pointerId: 1, isPrimary: true }));
  ev("pointerenter", x0, stage);
  for (let k = 0; k <= 12; k++) {
    const x = x0 + ((x1 - x0) * k) / 12;
    ev("pointermove", x, document.elementFromPoint(x, y) ?? stage);
  }
}, { x0: box.x + box.width * 0.2, x1: box.x + box.width * 0.8, y: box.y + box.height * 0.42 });
for (let j = 0; j < TRAIL_FRAMES; j++) {
  await page.clock.runFor(16);
  await page.waitForTimeout(15);
  await shot(meta.trail, `trail-${String(j).padStart(3, "0")}.png`);
}
writeFileSync(`${outdir}/meta.json`, JSON.stringify(meta, null, 1));
console.log(`${mode}: box ${JSON.stringify(box)}, scan ${new Set(meta.scan.map((f) => f.hash)).size} distinct of ${meta.scan.length}, trail ${new Set(meta.trail.map((f) => f.hash)).size} distinct`);
await browser.close();
