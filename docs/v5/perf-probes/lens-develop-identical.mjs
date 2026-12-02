// Proof for perf round 3 A (the Lens samples each photo once): the
// viewfinder's develop after each "Next frame" shutter, frame by frame, on
// Playwright's fake clock, in the phone viewport (the pill path).
//
// How the frames are matched. The page loads with the fake clock installed
// and running. Before each shutter the clock is paused on a whole 16 ms tick,
// so every rAF the develop asks for lands at the same offset from its start.
// The tap, the blades (Web Animations, real time), React's commit, the photo's
// sample and the develop's wait for it all run in real time while the fake
// clock stands still: the develop's start (performance.now() once its print
// is ready) is the paused tick in either build, however long the sample took.
// Then the clock steps 16 ms at a time and the photo ([data-photo]) is
// screenshotted after each step, until the frame locks and three more.
// Frame j of a shutter is the develop at the same t in every run.
//
// usage: node lens-develop-identical.mjs <base-url> <outdir> [shutters=3]
//        node lens-develop-identical.mjs --diff <dirA> <dirB>
// Run from the repo root so @playwright/test and sharp resolve.
import { chromium } from "@playwright/test";
import { createRequire } from "node:module";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
const sharp = createRequire(import.meta.url)("sharp");

const args = process.argv.slice(2);

if (args[0] === "--diff") {
  const [, a, b] = args;
  const meta = (d) => JSON.parse(readFileSync(`${d}/meta.json`, "utf8"));
  const ma = meta(a), mb = meta(b);
  const raw = async (f) => sharp(f).raw().toBuffer({ resolveWithObject: true });
  let worst = 0;
  for (const s of Object.keys(ma.shutters)) {
    const fa = ma.shutters[s], fb = mb.shutters[s] || [];
    const n = Math.min(fa.length, fb.length);
    let differ = 0, max = 0, maxAt = -1, px = 0, opMismatch = 0;
    for (let j = 0; j < n; j++) {
      if (fa[j].opacity !== fb[j].opacity || fa[j].develop !== fb[j].develop) opMismatch++;
      const [x, y] = await Promise.all([raw(`${a}/${fa[j].file}`), raw(`${b}/${fb[j].file}`)]);
      if (x.info.width !== y.info.width || x.info.height !== y.info.height) { differ++; max = 255; maxAt = j; continue; }
      let m = 0, c = 0;
      for (let i = 0; i < x.data.length; i += x.info.channels) {
        let d = 0;
        for (let k = 0; k < 3; k++) d = Math.max(d, Math.abs(x.data[i + k] - y.data[i + k]));
        if (d) c++;
        if (d > m) m = d;
      }
      if (m) differ++;
      px += c;
      if (m > max) { max = m; maxAt = j; }
    }
    worst = Math.max(worst, max);
    const last = n - 1;
    console.log(`shutter ${s} (frame ${ma.shownAfter[s]}): ${n} frames (${fa.length}/${fb.length}), ${differ} differ, max ${max}${maxAt >= 0 && max ? ` at frame ${maxAt}` : ""}, ${px} px differ in all; opacity/state mismatches ${opMismatch}; settled (frame ${last}) opacity ${fa[last]?.opacity}/${fb[last]?.opacity}`);
  }
  console.log(`MAX ${worst}`);
  process.exit(0);
}

const [base0, outdir, shuttersA = "3"] = args;
const base = base0.replace(/\/$/, "");
mkdirSync(outdir, { recursive: true });
const SHUTTERS = +shuttersA;
const browser = await chromium.launch({ channel: "chromium", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11"] });
const ctx = await browser.newContext({ viewport: { width: 392, height: 751 }, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true });
await ctx.addInitScript(() => {
  let s = 1234567;
  Math.random = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
});
const page = await ctx.newPage();
await page.clock.install();
await page.goto(base + "/", { waitUntil: "load", timeout: 120000 });
await page.waitForFunction(() => !document.querySelector(".morph-loader") && document.querySelector("[data-curtain]")?.dataset.curtain === "idle", null, { timeout: 90000 });
await page.waitForFunction(() => { const l = document.querySelector("#lens")?.dataset.lensMode; return l && l !== "static"; }, null, { timeout: 60000 });
await page.evaluate(() => document.querySelector("#lens [data-viewfinder]").scrollIntoView({ block: "center", behavior: "instant" }));
await page.waitForTimeout(3000);
// Every frame's photo in the cache (the hidden preloads), and the first one developed.
await page.waitForFunction(() => { const im = [...document.querySelectorAll("#lens div[hidden] img")]; return im.length > 0 && im.every((i) => i.complete && i.naturalWidth); }, null, { timeout: 60000 });
await page.waitForFunction(() => document.querySelector("#lens [data-viewfinder]")?.dataset.focus === "locked", null, { timeout: 30000 });
await page.waitForTimeout(500);

const state = () => page.evaluate(() => {
  const vf = document.querySelector("#lens [data-viewfinder]");
  const img = vf.querySelector("[data-photo] img");
  return { shown: vf.dataset.shown, focus: vf.dataset.focus ?? "", blink: vf.hasAttribute("data-blink"), develop: vf.querySelector("[data-develop]")?.dataset.develop, opacity: img.style.opacity, src: img.currentSrc.split("/").pop() };
});
const meta = { base, shutters: {}, shownAfter: {}, ticks: {} };
for (let s = 0; s < SHUTTERS; s++) {
  // Pause, then step to a whole 16 ms tick.
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 50);
  const p0 = await page.evaluate(() => performance.now());
  const r = p0 % 16;
  if (r) await page.clock.runFor(16 - r);
  meta.ticks[s] = await page.evaluate(() => performance.now());
  await page.getByRole("button", { name: /next frame/i }).first().click();
  await page.waitForTimeout(1500); // real time: blades, commit, sample, blades open
  const st0 = await state();
  meta.shownAfter[s] = `${st0.shown} ${st0.src}`;
  if (st0.blink || st0.develop !== "halftone") console.log(`  shutter ${s}: not waiting at the print`, st0);
  const clip = await page.locator("#lens [data-viewfinder] [data-photo]").first().boundingBox();
  const frames = [];
  for (let j = 0, extra = 0; j < 120; j++) {
    const st = await state();
    const file = `s${s}-f${String(j).padStart(3, "0")}.png`;
    await page.screenshot({ path: `${outdir}/${file}`, clip });
    frames.push({ file, opacity: st.opacity, develop: st.develop, focus: st.focus });
    if (st.focus === "locked" && ++extra > 3) break;
    await page.clock.runFor(16);
    await page.waitForTimeout(40);
  }
  meta.shutters[s] = frames;
  console.log(`shutter ${s}: frame ${meta.shownAfter[s]}, tick ${meta.ticks[s]}, ${frames.length} frames, last ${frames.at(-1).develop}/${frames.at(-1).focus}`);
  await page.clock.resume();
  await page.waitForTimeout(800);
}
writeFileSync(`${outdir}/meta.json`, JSON.stringify(meta, null, 1));
await browser.close();
