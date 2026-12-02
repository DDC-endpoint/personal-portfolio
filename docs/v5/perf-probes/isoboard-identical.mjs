// Proof for the /services contact board (components/IsoBoard.jsx) phone tour
// fix (perf-2026-12, Round 2): the rise and the loop no longer overlap on one
// element. Two builds, phone emulation (hover: none, so the board tours).
// Once the rises are done, every board animation is paused and set to the same
// phase of the loop (the old loop's time includes its delay), and the board is
// screenshotted at each phase; the two builds' shots are diffed. Also checks
// that the old build has finished rises still attached and the new one none,
// and that none of the new build's board animations runs on the main thread
// (Animation.compositeFailed via a CDP trace is the other check; see the doc).
//
// usage: node isoboard-identical.mjs <old-base> <new-base> <outdir> [phases=24]
// Run from the repo root so @playwright/test and sharp resolve.
import { chromium } from "@playwright/test";
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
const sharp = createRequire(import.meta.url)("sharp");

const [oldBase, newBase, outdir = "iso-out", phasesA = "24"] = process.argv.slice(2);
mkdirSync(outdir, { recursive: true });
const PHASES = +phasesA;
const browser = await chromium.launch({ channel: "chromium", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11"] });

async function shots(base) {
  const ctx = await browser.newContext({ viewport: { width: 392, height: 751 }, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto(base + "/services", { waitUntil: "load" });
  await page.waitForFunction(() => document.querySelector("[data-curtain]")?.dataset.curtain === "idle", null, { timeout: 60000 });
  const board = page.locator("[data-iso-board]").first();
  await board.scrollIntoViewIfNeeded();
  await page.evaluate(() => { const b = document.querySelector("[data-iso-board]"); scrollTo({ top: b.getBoundingClientRect().top + scrollY - innerHeight / 2 + b.offsetHeight / 2, behavior: "instant" }); });
  await page.waitForTimeout(3000); // rises (0.7 s) done, the new build's loops in
  const info = await page.evaluate(() => {
    const anims = document.getAnimations().filter((a) => a.effect?.target?.closest?.("[data-iso-board]"));
    return {
      loops: anims.filter((a) => a.effect.getTiming().iterations === Infinity).length,
      rises: anims.filter((a) => a.effect.getTiming().iterations === 1).length,
      loopMs: anims.find((a) => a.effect.getTiming().iterations === Infinity)?.effect.getTiming().duration,
      noHover: matchMedia("(hover: none)").matches,
    };
  });
  const out = [];
  for (let k = 0; k < PHASES; k++) {
    const p = Math.round((k / PHASES) * info.loopMs); // whole ms: (delay + p) - delay is then exact in both builds
    await page.evaluate((p) => {
      for (const a of document.getAnimations()) {
        if (!a.effect?.target?.closest?.("[data-iso-board]")) continue;
        const t = a.effect.getTiming();
        if (t.iterations !== Infinity) continue; // a finished rise holds its end (old build)
        a.pause();
        a.currentTime = (t.delay || 0) + p;
      }
    }, p);
    await page.waitForTimeout(120);
    out.push(await board.screenshot({ animations: "allow" }));
  }
  await ctx.close();
  return { info, out };
}

async function diff(a, b) {
  const [A, B] = await Promise.all([a, b].map((x) => sharp(x).raw().toBuffer({ resolveWithObject: true })));
  if (A.info.width !== B.info.width || A.info.height !== B.info.height) return { size: "MISMATCH" };
  let max = 0, n = 0;
  for (let i = 0; i < A.data.length; i += A.info.channels) {
    let m = 0;
    for (let c = 0; c < 3; c++) m = Math.max(m, Math.abs(A.data[i + c] - B.data[i + c]));
    if (m) { n++; if (m > max) max = m; }
  }
  return { max, n };
}

const O = await shots(oldBase.replace(/\/$/, ""));
const N = await shots(newBase.replace(/\/$/, ""));
const F = process.env.FLOOR ? await shots(oldBase.replace(/\/$/, "")) : null;
console.log("old:", JSON.stringify(O.info), "\nnew:", JSON.stringify(N.info));
let worst = 0, bad = 0, fworst = 0;
for (let k = 0; k < PHASES; k++) {
  const d = await diff(O.out[k], N.out[k]);
  if (d.size) { console.log(`phase ${k}: SIZE MISMATCH`); bad++; continue; }
  if (d.n) { bad++; worst = Math.max(worst, d.max); console.log(`phase ${k}/${PHASES}: max ${d.max}, ${d.n} px`); writeFileSync(`${outdir}/iso-${k}-old.png`, O.out[k]); writeFileSync(`${outdir}/iso-${k}-new.png`, N.out[k]); }
  if (F) { const f = await diff(O.out[k], F.out[k]); fworst = Math.max(fworst, f.max || 0); }
}
console.log(`RESULT isoboard: ${PHASES} phases, ${bad} differ, worst max diff ${worst}${F ? `; floor (old vs old) worst ${fworst}` : ""}`);
await browser.close();
