import { test, expect } from "@playwright/test";
import { FRAMES } from "../lib/lens.js";
import { progressForFrame } from "../lib/viewfinder.js";
import { showLensFrame, trackErrors } from "./helpers";

// The Lens's photos as DOM: the static strip (the server HTML, no JS, and
// reduced motion: every photo with its caption in a row that scrolls within
// itself) and the viewfinder's halftone develop (components/lens/useDevelop.js:
// after each shutter blink the photo develops from a print of electric dots).
// The viewfinder itself is in lens.spec.js.

const frame = (page, n) => page.locator(`#lens [data-frame="${n}"]`);
const shot = (page) => page.locator("#lens [data-frame]");
const dashOffset = (loc) =>
  loc.locator("[data-highlight] rect").evaluate((el) => parseFloat(getComputedStyle(el).strokeDashoffset));
const desktopOnly = (info) => test.skip(info.project.name !== "desktop", "desktop layout");
const N = FRAMES.length;

async function toViewfinder(page, n = "01") {
  await page.goto("/?tier=lite");
  await expect(page.locator(".morph-loader")).toHaveCount(0, { timeout: 9000 });
  await showLensFrame(page, n);
  await page.mouse.move(2, 2);
}

// Scrolls the pin to progress p.
const pinTo = async (page, p) => {
  await page.evaluate((pp) => {
    const t = document.querySelector("[data-lens-track]");
    const f = document.querySelector("[data-lens-frame]");
    const top = t.getBoundingClientRect().top + scrollY;
    window.scrollTo(0, Math.round(top + pp * (t.offsetHeight - f.offsetHeight)));
  }, p);
};

// Takes a copy of the print (the canvas) the first time frame n is
// mid-develop, before it fades: the develop runs on its own clock.
const catchPrint = (page, n) =>
  page.evaluate((nn) => {
    window.__print = null;
    const v = document.querySelector("#lens [data-viewfinder]");
    const mo = new MutationObserver(() => {
      const b = v.querySelector("[data-frame]");
      if (b?.dataset.frame !== nn || b.dataset.develop !== "developing" || window.__print) return;
      const c = b.querySelector("canvas");
      const px = c.getContext("2d").getImageData(1, 1, 1, 1).data;
      window.__print = { frame: b.dataset.frame, url: c.toDataURL(), field: [...px].join() };
      mo.disconnect();
    });
    mo.observe(v, { subtree: true, attributes: true, attributeFilter: ["data-develop"] });
  }, n);

test.describe("the static strip", () => {
  test.describe("no JS", () => {
    test.use({ javaScriptEnabled: false });
    test("ten frames in reading order, each a 3:4 photo with its caption under it", async ({ page }) => {
      await page.goto("/");
      const tiles = page.locator("#lens [data-lens-strip] [data-frame]");
      await expect(tiles).toHaveCount(10);
      expect(await tiles.evaluateAll((els) => els.map((el) => el.dataset.frame))).toEqual(FRAMES.map((f) => f.n));
      for (const [i, f] of FRAMES.entries()) await expect(tiles.nth(i)).toHaveAccessibleName(new RegExp(f.caption));
      const boxes = await page.locator("#lens [data-frame] [data-photo]").evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
      for (const b of boxes) {
        expect(b.height / b.width).toBeCloseTo(4 / 3, 1);
        expect(Math.abs(b.width - boxes[0].width)).toBeLessThan(0.5);
      }
      const photo = await frame(page, "01").locator("[data-photo]").boundingBox();
      const cap = await frame(page, "01").locator('[data-caption="01"]').boundingBox();
      expect(cap.y).toBeGreaterThanOrEqual(photo.y + photo.height - 0.5);
      // The photos simply show.
      expect(await frame(page, "01").locator("[data-photo] img").evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
    });
  });

  test.describe("reduced motion", () => {
    test.use({ reducedMotion: "reduce" });
    test("the photos in colour, nothing developing", async ({ page }) => {
      await page.goto("/?tier=lite");
      await expect(page.locator('#lens [data-frame][data-develop="static"]')).toHaveCount(10);
      const opacities = await page.locator("#lens [data-frame] [data-photo] img").evaluateAll((els) => els.map((el) => getComputedStyle(el).opacity));
      expect(opacities).toEqual(Array(10).fill("1"));
    });

    test("highlighter traces on hover and on keyboard focus", async ({ page }, info) => {
      desktopOnly(info);
      await page.goto("/?tier=lite");
      await showLensFrame(page, "02");
      await page.mouse.move(2, 2);
      expect(await dashOffset(frame(page, "02"))).toBe(1);
      await frame(page, "02").hover();
      await page.waitForTimeout(700);
      expect(await dashOffset(frame(page, "02"))).toBe(0);
      await page.mouse.move(2, 2);
      await frame(page, "02").focus();
      await page.keyboard.press("Tab");
      await expect(frame(page, "03")).toBeFocused();
      await page.waitForTimeout(700);
      expect(await dashOffset(frame(page, "03"))).toBe(0);
    });
  });
});

// ---- The viewfinder's halftone develop -------------------------------------

test("each frame develops from its print after the shutter, and holds in colour", async ({ page }, info) => {
  const errors = trackErrors(page);
  await toViewfinder(page, "01");
  await expect(shot(page)).toHaveAttribute("data-develop", "developed", { timeout: 6000 });
  expect(await shot(page).locator("img").evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  await catchPrint(page, "03");
  // On to frame 03: the pin scrolled to it (desktop), or two presses of the
  // Next frame pill (phones: no pin).
  if (info.project.name === "mobile") for (let i = 0; i < 2; i++) await page.locator("#lens [data-lens-next]").click();
  else await pinTo(page, progressForFrame(2, N));
  await expect(shot(page)).toHaveAttribute("data-frame", "03");
  await expect.poll(() => page.evaluate(() => window.__print?.frame ?? null), { timeout: 6000 }).toBe("03");
  const print = await page.evaluate(() => window.__print);
  expect(print.field).not.toBe("0,0,0,0"); // the print was there as it began
  await expect(shot(page)).toHaveAttribute("data-develop", "developed", { timeout: 6000 });
  // Holding still holds the colour: the print is cleared, the photo shows.
  await page.waitForTimeout(800);
  await expect(shot(page)).toHaveAttribute("data-develop", "developed");
  expect(await shot(page).locator("img").evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  expect(errors).toEqual([]);
});

test("the print follows the theme", async ({ page }, info) => {
  desktopOnly(info);
  await toViewfinder(page, "01");
  await page.evaluate(() => document.documentElement.classList.add("dark"));
  await catchPrint(page, "04");
  await pinTo(page, progressForFrame(3, N));
  await expect.poll(() => page.evaluate(() => window.__print?.frame ?? null), { timeout: 6000 }).toBe("04");
  // The dark page's field, #06142A, under the dots.
  const field = (await page.evaluate(() => window.__print.field)).split(",").map(Number);
  expect(field[3]).toBe(255);
  expect(Math.abs(field[0] - 6) + Math.abs(field[1] - 20) + Math.abs(field[2] - 42)).toBeLessThan(40);
});

// The dot print must sit on the photo. Takes the tile's photo (developed, as
// a screenshot) and its print (just coming in, from the canvas), then finds
// the shift that best lines the print's dot density up with the photo's
// darkness. Within 2 px: 7 px dots resolve to about 1 px, and the screenshot
// clip rounds the tile's fractional position. Run at 100% and 150% display
// scaling, where the photo file served is a different size from the photo's
// CSS size (the broken crop was 6 px off at 100% and off the photo entirely
// at 150%).
for (const scale of [1, 1.5]) {
  test.describe(`at ${scale * 100}% scaling`, () => {
    test.use({ deviceScaleFactor: scale });
    test("the dot print registers with the photo", async ({ page }, info) => {
      desktopOnly(info);
      // Frame 05's print, caught as its develop begins...
      await toViewfinder(page, "04");
      await catchPrint(page, "05");
      await pinTo(page, progressForFrame(4, N));
      await expect.poll(() => page.evaluate(() => window.__print?.frame ?? null), { timeout: 6000 }).toBe("05");
      // ...and its photo, developed (a viewport clip: an element screenshot
      // would scroll the page).
      const photo = frame(page, "05").locator("[data-photo]");
      await expect(frame(page, "05")).toHaveAttribute("data-develop", "developed", { timeout: 6000 });
      await page.waitForTimeout(300);
      const developed = (await page.screenshot({ clip: await photo.boundingBox(), scale: "css" })).toString("base64");

      const best = await page.evaluate(
        async (a) => {
          const darkness = async (src, w, h) => {
            const c = document.createElement("canvas");
            c.width = w;
            c.height = h;
            const x = c.getContext("2d");
            x.drawImage(src, 0, 0, w, h);
            const d = x.getImageData(0, 0, c.width, c.height).data;
            const out = new Float32Array(c.width * c.height);
            for (let i = 0; i < out.length; i++) out[i] = 1 - (0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2]) / 255;
            return { w: c.width, h: c.height, v: out };
          };
          const shot = new Image();
          shot.src = `data:image/png;base64,${a}`;
          await shot.decode();
          const P = await darkness(shot, shot.width, shot.height);
          const print = new Image();
          print.src = window.__print.url;
          await print.decode();
          const D = await darkness(print, shot.width, shot.height);
          // Blocks of 14 px average the dots into a density.
          const B = 14, M = 16; // block size, max shift tried
          const block = (g, ox, oy) => {
            const cols = Math.floor((g.w - 2 * M) / B), rows = Math.floor((g.h - 2 * M) / B), out = [];
            for (let r = 0; r < rows; r++)
              for (let c = 0; c < cols; c++) {
                let s = 0;
                for (let y = 0; y < B; y++) for (let x = 0; x < B; x++) s += g.v[(M + oy + r * B + y) * g.w + M + ox + c * B + x];
                out.push(s / (B * B));
              }
            return out;
          };
          const corr = (p, q) => {
            const n = p.length, mp = p.reduce((s, v) => s + v, 0) / n, mq = q.reduce((s, v) => s + v, 0) / n;
            let sp = 0, sq = 0, spq = 0;
            for (let i = 0; i < n; i++) (sp += (p[i] - mp) ** 2), (sq += (q[i] - mq) ** 2), (spq += (p[i] - mp) * (q[i] - mq));
            return spq / Math.sqrt(sp * sq);
          };
          const ref = block(D, 0, 0);
          let top = { r: -2, dx: 0, dy: 0 };
          for (let dy = -M; dy <= M; dy += 1)
            for (let dx = -M; dx <= M; dx += 1) {
              const r = corr(ref, block(P, dx, dy));
              if (r > top.r) top = { r, dx, dy };
            }
          return top;
        },
        developed
      );
      expect(best.r).toBeGreaterThan(0.5); // the print does follow the photo
      expect(Math.abs(best.dx)).toBeLessThanOrEqual(2);
      expect(Math.abs(best.dy)).toBeLessThanOrEqual(2);
    });
  });
}
