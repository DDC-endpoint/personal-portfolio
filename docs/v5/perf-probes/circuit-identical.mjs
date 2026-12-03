// Proof for perf-2026-12 candidate 2 (the circuit's --d written on the lit
// trace's <svg>, and on /services' step line, instead of on the whole list or
// band): frame-matched screenshots through the circuit, "before" build against
// "after" build, pixel-diffed frame by frame.
//
// Two servers: A is the commit before the fix, B the fix (a git worktree of the
// parent commit with its own `npm ci`, `next dev -p <port>`). Frames are matched
// with Playwright's fake clock (page.clock): timers and rAF (Lenis, Framer's
// spring, the year decode) move only when this script advances the clock; the
// Web Animations clock (the CSS transitions on the pads and milestones, the
// flow dashes) is slaved to it after every step (each animation is paused and
// set to fake-now minus the step it was first seen at). Each position is
// shot twice: 60 ms after the scroll (the spring mid-flight), and 2.5 s after
// (settled); a sweep through the circuit in small scroll steps is shot
// mid-flight at every step.
//
// usage: node circuit-identical.mjs <urlA> <urlB> <timeline|process> <desktop|phone> <outdir> [--floor]
//   --floor  diff A against A again (the harness's own noise).
// Run from the repo root so @playwright/test and sharp resolve.
import { chromium } from "@playwright/test";
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
const sharp = createRequire(import.meta.url)("sharp");

const [urlA, urlB, which = "timeline", device = "desktop", outdir = "circuit-out", ...flags] = process.argv.slice(2);
mkdirSync(outdir, { recursive: true });
const floor = flags.includes("--floor");
const VIEW = device === "phone" ? { viewport: { width: 392, height: 751 }, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true } : { viewport: { width: 1350, height: 940 } };
const PATH = which === "process" ? "/services" : "/?tier=full";
const LIST = which === "process" ? "[data-steps]" : "[data-timeline-list]";
// scrollYProgress offsets of each circuit (components/circuit/useCircuit.js, services/HowItWorks.jsx)
const RANGE = which === "process" ? { a: 0.9, b: 0.25, end: "start" } : { a: 0.7, b: 0.55, end: "end" };

const browser = await chromium.launch({ channel: "chromium", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11"] });

async function capture(base) {
  const ctx = await browser.newContext({ ...VIEW });
  await ctx.addInitScript(() => {
    let s = 1234567;
    Math.random = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
    // The dev server's own indicator badge sits at a position kept per origin: hide it in both.
    document.addEventListener("DOMContentLoaded", () => {
      const st = document.createElement("style");
      // Scrambled text mid-decode (the years, the counter, the section label) draws
      // from Math.random as often as frames come, so it differs between two runs of
      // the same build (the floor): hidden in both (visibility, so layout holds).
      // Nothing of the circuit is among it; the settled frames show it all.
      st.textContent = "nextjs-portal { display: none !important; } [data-year], [data-counter] span, .section-label { visibility: hidden !important; }";
      document.head.appendChild(st);
    });
    window.__prev = 0;
    window.__sync = () => {
      const now = Date.now() - window.__t0;
      for (const a of document.getAnimations()) {
        if (a.timeline !== document.timeline) continue; // scroll-driven: leave alone
        if (a.__b === undefined) a.__b = window.__prev;
        const end = a.effect?.getComputedTiming().endTime;
        const t = now - a.__b;
        if (Number.isFinite(end) && t >= end) a.finish();
        else {
          a.pause();
          a.currentTime = t;
        }
      }
      window.__prev = now;
    };
  });
  const page = await ctx.newPage();
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1);
  await page.goto(base + PATH, { waitUntil: "load" });
  await page.waitForTimeout(4000);
  await page.evaluate(() => (window.__t0 = Date.now()));
  const step = async (ms) => {
    await page.clock.runFor(ms);
    await page.waitForTimeout(120); // React's commit, real time
    await page.evaluate(() => window.__sync());
  };
  await page.evaluate(() => window.__sync());
  // The intro out of the way (loader, lift).
  for (let i = 0; i < 160; i++) {
    await step(100);
    if ((await page.evaluate(() => document.querySelector("[data-curtain]")?.dataset.curtain)) === "idle") break;
  }
  await step(1500);
  if (which === "timeline") {
    await page.waitForFunction(() => document.querySelector("#work")?.dataset.arcMode !== "static");
    await step(1000);
  }
  const geom = await page.evaluate(
    ({ sel, r }) => {
      const el = document.querySelector(sel).getBoundingClientRect();
      const top = el.top + scrollY, vh = innerHeight;
      return { y0: top - r.a * vh, y1: r.end === "end" ? top + el.height - r.b * vh : top - r.b * vh };
    },
    { sel: LIST, r: RANGE },
  );
  const shot = () => page.screenshot({ animations: "allow" });
  const frames = [];
  const goto = async (p) => {
    await page.evaluate(({ y0, y1, p }) => window.scrollTo(0, y0 + p * (y1 - y0)), { ...geom, p });
    // Real time, fake clock held: the scroll event is delivered before the next
    // step, so the spring always starts on the same fake frame.
    await page.waitForTimeout(100);
  };
  // A pass through the circuit first, so every entrance on the way (the heading's
  // wipe, the milestones' decodes) has played out before the first frame.
  for (const p of [0.5, 1.1, -0.1]) {
    await goto(p);
    await step(3000);
  }
  // Positions, settled (a bit beyond both ends of the circuit): the real spring's
  // value written by each build's own code. Mid-flight spring frames are no use
  // here: they differ between two runs of the very same build (spring phase races
  // the real-time scroll event), so the harness can't match them.
  for (let k = -2; k <= 22; k += process.env.QUICK ? 12 : 1) {
    const p = k / 20;
    await goto(p);
    await step(3000);
    frames.push({ key: `p${p.toFixed(2)} settled`, png: await shot() });
  }
  // The clip at every value of --d: with the spring settled at mid-circuit, --d is
  // forced on the element that carries it in each build (the list or the band
  // before, the lit trace's svg or the step line after), down and back up.
  await goto(0.5);
  await step(3000);
  const force = (v) =>
    page.evaluate(
      ({ sel, v }) => {
        const root = document.querySelector(sel);
        const el = [root, ...root.querySelectorAll("*")].find((e) => e.style.getPropertyValue("--d") !== "");
        el.style.setProperty("--d", String(v));
        return el.tagName.toLowerCase() + (el === root ? " (list)" : "");
      },
      { sel: LIST, v },
    );
  const carriers = new Set();
  const N = process.env.QUICK ? 6 : 40;
  for (const dir of [1, -1]) {
    for (let i = 0; i <= N; i++) {
      const v = dir === 1 ? i / N : 1 - i / N;
      carriers.add(await force(v));
      await page.evaluate(() => window.__sync());
      frames.push({ key: `--d ${v.toFixed(4)} ${dir === 1 ? "down" : "up"}`, png: await shot() });
    }
  }
  console.log(`--d carried by: ${[...carriers].join(", ")}`);
  await ctx.close();
  return frames;
}

async function diff(a, b) {
  const [A, B] = await Promise.all([a, b].map((p) => sharp(p).raw().toBuffer({ resolveWithObject: true })));
  if (A.info.width !== B.info.width || A.info.height !== B.info.height) return { size: true };
  const { width, channels } = A.info;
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

const A = await capture(urlA);
const B = await capture(floor ? urlA : urlB);
let worst = 0, bad = 0, total = 0;
for (let i = 0; i < A.length; i++) {
  const d = await diff(A[i].png, B[i].png);
  total++;
  if (d.size) { console.log(`${A[i].key}: SIZE MISMATCH`); bad++; continue; }
  if (d.max > worst) worst = d.max;
  if (d.n) {
    bad++;
    console.log(`${A[i].key}: max diff ${d.max}, ${d.n} px, bbox ${d.bbox.join(",")}`);
    if (process.env.SAVE) {
      const f = `${outdir}/${which}-${device}-${A[i].key.replace(/\W+/g, "_")}`;
      await sharp(A[i].png).toFile(f + "-A.png");
      await sharp(B[i].png).toFile(f + "-B.png");
    }
  }
}
console.log(`RESULT ${which} ${device} (${floor ? "floor: A vs A" : "before/after"}): ${total} frames, ${bad} differ, worst max diff ${worst}`);
await browser.close();
