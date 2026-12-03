// Proof for perf-2026-12 candidate 1 (mask-wipe images paint under the intro
// curtain): frame-matched screenshots of a cold first load, "before" against
// "after", pixel-diffed frame by frame.
//
// How the frames are matched. Playwright's fake clock (page.clock) holds every
// timer and rAF of the page, so the loader, the curtain's hand-over, the lift
// and React's entrance state all move only when this script advances the clock
// (in STEP ms). The Web Animations clock (the panels' WAAPI move, the wipe's CSS
// transition, the loader's CSS loops) isn't the fake clock's, so after every
// step each animation is paused and set to (fake now - the step it was first
// seen at). Frames are taken at the same fake times in both variants. Real time
// passes between steps (a short wait for React's commit), never fake time.
//
// Variants:
//   before: the old start clip re-asserted with !important (the CSS of the
//           commit before the fix): hidden through the intro and the cover.
//   after:  the page as it is (the clip lifted while the curtain covers).
//   control (NEG=1): the clip lifted for good, even in the lift. It must differ
//           from "before" in the wipe frames, or the harness is blind.
//
// usage: node wipe-identical.mjs <base-url> <path> <desktop|phone> <outdir> [--floor]
//   --floor  diff "before" against a second "before" run (the harness's own noise).
//   INTRO=1 holds every script back: the server HTML under the intro curtain (no hydration).
//   NOCURTAIN=<ms> stops after that fake time (pages with no lift to wait for).
//   AT=<selector> scrolls that element to the screen's centre before the clock starts.
//   REDUCED=1 emulates prefers-reduced-motion (no curtain: both variants must be
//   the same page); NOJS=1 turns JavaScript off (the server HTML, both variants).
// Run from the repo root so @playwright/test and sharp resolve.
import { chromium } from "@playwright/test";
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
const sharp = createRequire(import.meta.url)("sharp");

const [base0, path, device = "desktop", outdir = "wipe-out", ...flags] = process.argv.slice(2);
const base = base0.replace(/\/$/, "");
mkdirSync(outdir, { recursive: true });
const STEP = 50; // fake ms between frames
const AFTER = +(process.env.AFTER || 3200); // fake ms after the lift starts: lift (1.3 s) + wipe (1.1 s + stagger) with room
const FROM = +(process.env.FROM || 1000);
const VIEW = device === "phone" ? { viewport: { width: 392, height: 751 }, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true } : { viewport: { width: 1350, height: 940 } };

// The CSS of before the fix, per surface, re-asserted over the new rule.
const BEFORE_CSS = `
@media (prefers-reduced-motion: no-preference) {
  html.js [data-enter="mask"]:not([data-in]) { clip-path: inset(0 0 100% 0) !important; }
  html.js [data-work-card]:not([data-in]) [data-face] { clip-path: inset(100% 0 0 0) !important; }
}`;
const NEG_CSS = `html.js [data-enter="mask"]:not([data-in]), html.js [data-work-card]:not([data-in]) [data-face] { clip-path: none !important; }`;

const browser = await chromium.launch({ channel: "chromium", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11"] });

async function capture(variant, tag) {
  const ctx = await browser.newContext({ ...VIEW, javaScriptEnabled: !process.env.NOJS, reducedMotion: process.env.REDUCED ? "reduce" : "no-preference" });
  const css = variant === "before" ? BEFORE_CSS : variant === "control" ? NEG_CSS : "";
  await ctx.addInitScript(
    ({ css }) => {
      let s = 1234567;
      Math.random = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
      // The dev server's indicator badge is animated and sits per origin: hidden in every variant.
      css = (css || "") + " nextjs-portal { display: none !important; }";
      {
        const add = () => {
          const st = document.createElement("style");
          st.textContent = css;
          document.head.appendChild(st);
        };
        if (document.head) add();
        else document.addEventListener("DOMContentLoaded", add);
      }
      // The animations' own clock, slaved to the fake clock (see the header).
      window.__prev = 0;
      window.__sync = () => {
        const now = Date.now() - window.__t0;
        for (const a of document.getAnimations()) {
          if (a.timeline !== document.timeline) continue; // scroll-driven: leave alone
          if (a.__b === undefined) a.__b = window.__prev;
          const end = a.effect?.getComputedTiming().endTime;
          const t = now - a.__b;
          if (Number.isFinite(end) && t >= end) {
            a.finish();
          } else {
            a.pause();
            a.currentTime = t;
          }
        }
        window.__prev = now;
        return now;
      };
    },
    { css },
  );
  // INTRO=1: no script ever arrives, so the page stays the server HTML under the
  // intro curtain (data-curtain="intro"): the state before hydration.
  if (process.env.INTRO) await ctx.route("**/*", (r) => (r.request().resourceType() === "script" ? r.abort() : r.continue()));
  const page = await ctx.newPage();
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1); // frozen from before the load: only runFor moves it
  await page.goto(base + path, { waitUntil: "load" });
  await page.waitForTimeout(4000); // real time: scripts, hydration, fonts, images; the fake clock hasn't moved
  // AT=<selector>: the page is scrolled (instantly, under the curtain) so that
  // element is at the screen's centre: for wipes that sit below the fold (/services' Recent Work).
  if (process.env.AT) {
    await page.evaluate((sel) => { const e = document.querySelector(sel); const r = e.getBoundingClientRect(); window.scrollTo({ top: r.top + scrollY + r.height / 2 - innerHeight / 2, behavior: "instant" }); }, process.env.AT);
    await page.waitForTimeout(500);
  }
  await page.evaluate(() => (window.__t0 = Date.now()));
  const frames = [];
  const states = [];
  let L = null; // the step the curtain starts to lift: frames are matched by their offset from it
  for (let t = 0; t <= 14000; t += STEP) {
    if (t > 0) {
      await page.clock.runFor(STEP);
      await page.waitForTimeout(+(process.env.SETTLE || 150)); // React's commit and the engine's promises (real time)
    }
    await page.evaluate(() => window.__sync());
    const st = await page.evaluate(() => (document.querySelector("[data-curtain]")?.dataset.curtain ?? "-") + (document.querySelector("[data-enter=mask], [data-work-card]")?.hasAttribute("data-in") ? "+in" : "")).catch(() => "?");
    states.push([t, st]);
    if (L === null && st.startsWith("lifting")) L = t;
    // No curtain at all (reduced motion, no JS): frames from the start, as many as the others.
    const rel = L === null ? null : t - L;
    // Every step from FROM (1 s: the loader's idle count is well under way), so
    // the window before the lift is there whatever step the lift lands on.
    if (t >= FROM) frames.push({ t, png: await page.screenshot({ animations: "allow" }) });
    if (rel !== null && rel > AFTER) break;
    if ((process.env.NOCURTAIN || process.env.INTRO) && t >= +(process.env.NOCURTAIN || 1500)) break;
  }
  await ctx.close();
  for (const f of frames) f.rel = L === null ? null : f.t - L;
  return { frames, states, L };
}

async function diff(a, b) {
  const [A, B] = await Promise.all([a, b].map((p) => sharp(p).raw().toBuffer({ resolveWithObject: true })));
  if (A.info.width !== B.info.width || A.info.height !== B.info.height) return { size: "MISMATCH" };
  const { width, height, channels } = A.info;
  let max = 0, n = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  for (let i = 0; i < A.data.length; i += channels) {
    let m = 0;
    for (let c = 0; c < 3; c++) m = Math.max(m, Math.abs(A.data[i + c] - B.data[i + c]));
    if (m) {
      n++;
      if (m > max) max = m;
      const p = i / channels, x = p % width, y = (p / width) | 0;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  return { max, n, bbox: n ? [x0, y0, x1, y1] : null };
}

const floor = flags.includes("--floor");
const neg = process.env.NEG;
const A = await capture("before", "A");
// The lift's step (the fake time the loader hands over at) varies by a step or
// two between runs (real-time races in the load); a run whose schedule differs
// isn't frame-matched, so B is taken again until its lift lands on A's step.
let B, tries = 0;
do {
  B = await capture(floor ? "before" : neg ? "control" : "after", "B");
  tries++;
} while (B.L !== A.L && tries < 8);
if (B.L !== A.L) console.log(`WARNING: lift steps differ (A ${A.L}, B ${B.L}) after ${tries} tries`);
console.log(`${path} ${device}${process.env.REDUCED ? " reduced-motion" : ""}${process.env.NOJS ? " no-js" : ""}: ${A.frames.length} frames, ${floor ? "before vs before (floor)" : neg ? "before vs control" : "before vs after"}`);
const trail = (st) => st.filter(([, x], i, a) => i === 0 || x !== a[i - 1][1]).map(([t, x]) => `${x}@${t}`).join(" > ");
console.log("curtain A:", trail(A.states));
console.log("        B:", trail(B.states));
// Matched by the offset from the lift's start (the lift is the same step in a
// run's own clock, but its step in the load varies by one or two between
// runs); frames before that window by their time.
const key = (f, L) => (L !== null && f.rel >= -400 ? "r" + f.rel : "t" + f.t);
const mapB = new Map(B.frames.map((f) => [key(f, B.L), f]));
let worst = 0, bad = 0, n = 0, pre = { n: 0, bad: 0, worst: 0 }, loaderBox = null;
for (const fa of A.frames) {
  const fb = mapB.get(key(fa, A.L));
  if (!fb) continue;
  const isPre = fa.rel === null || fa.rel < -400;
  const d = await diff(fa.png, fb.png);
  n++;
  if (d.size) { console.log(`frame ${key(fa, A.L)}: SIZE MISMATCH`); bad++; continue; }
  if (d.max > worst) worst = d.max;
  if (d.n) {
    bad++;
    console.log(`${key(fa, A.L)} (t=${fa.t}/${fb.t} ms): max diff ${d.max}, ${d.n} px, bbox ${d.bbox.join(",")}`);
    if (process.env.SAVE) {
      await sharp(fa.png).toFile(`${outdir}/${device}-${key(fa, A.L)}-A.png`);
      await sharp(fb.png).toFile(`${outdir}/${device}-${key(fa, A.L)}-B.png`);
    }
  }
}
console.log(`RESULT ${path} ${device}${process.env.REDUCED ? " reduced-motion" : ""}${process.env.NOJS ? " no-js" : ""} (${neg ? "control" : floor ? "floor" : "before/after"}): ${n} frames matched, ${bad} differ, worst max diff ${worst}`);
if (process.env.SAVE_LAST) await sharp(B.frames.at(-1).png).toFile(`${outdir}/${device}-last.png`);
await browser.close();
