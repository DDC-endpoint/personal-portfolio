import { test, expect } from "@playwright/test";
import { FRAMES, LENS_NOTE } from "../lib/lens.js";
import { showLensFrame, trackErrors } from "./helpers";

// The DOM strip: what a device that starts on the "lite" tier gets, and phones
// (a flat strip, pinned, slid sideways by the scroll), and the server HTML
// and reduced motion (the same tiles in a plain row). ?tier=lite forces the
// flat strip; the 3D curve is in lens.spec.js.

const frame = (page, n) => page.locator(`#lens [data-frame="${n}"]`);
const dashOffset = (loc) =>
  loc.locator("[data-highlight] rect").evaluate((el) => parseFloat(getComputedStyle(el).strokeDashoffset));
const desktopOnly = (info) => test.skip(info.project.name !== "desktop", "desktop layout");

// Brings frame n to the middle of the strip without leaving the pointer over a tile.
async function toLens(page, n = "01") {
  await page.goto("/?tier=lite");
  await expect(page.locator(".morph-loader")).toHaveCount(0, { timeout: 9000 });
  await showLensFrame(page, n);
  await page.mouse.move(2, 2);
  await page.waitForTimeout(300);
}

test("ten frames in reading order with captions", async ({ page }) => {
  await page.goto("/?tier=lite");
  await expect(page.locator("#lens")).toHaveAttribute("data-lens-mode", "flat");
  const tiles = page.locator("#lens [data-lens-strip] [data-frame]");
  await expect(tiles).toHaveCount(10);
  expect(await tiles.evaluateAll((els) => els.map((el) => el.dataset.frame))).toEqual(FRAMES.map((f) => f.n));
  for (const [i, f] of FRAMES.entries()) {
    await expect(tiles.nth(i)).toHaveAccessibleName(new RegExp(f.caption));
  }
});

test("every tile is the same 3:4 frame, in one row", async ({ page }) => {
  await toLens(page, "03");
  const boxes = await page.locator("#lens [data-frame] [data-photo]").evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
  for (const b of boxes) {
    expect(b.height / b.width).toBeCloseTo(4 / 3, 1);
    expect(Math.abs(b.width - boxes[0].width)).toBeLessThan(0.5);
    expect(Math.abs(b.top - boxes[0].top)).toBeLessThan(0.5);
  }
  for (let i = 1; i < boxes.length; i++) expect(boxes[i].left).toBeGreaterThan(boxes[i - 1].left + boxes[i - 1].width);
});

test("captions sit under each photo, visible at rest", async ({ page }) => {
  await toLens(page, "02");
  for (const n of ["01", "02", "03"]) {
    const photo = await frame(page, n).locator("[data-photo]").boundingBox();
    const caption = frame(page, n).locator(`[data-caption="${n}"]`);
    const box = await caption.boundingBox();
    expect(box.y).toBeGreaterThanOrEqual(photo.y + photo.height - 0.5);
    expect(await caption.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  }
});

test("highlighter traces on hover and on keyboard focus", async ({ page }, info) => {
  desktopOnly(info);
  await toLens(page, "02");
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

test("keyboard focus brings a frame off the screen to the middle", async ({ page }) => {
  await toLens(page, "01");
  await frame(page, "01").focus();
  for (const n of ["02", "03", "04", "05", "06"]) {
    await page.keyboard.press("Tab");
    await expect(frame(page, n)).toBeFocused();
  }
  const vw = page.viewportSize().width;
  await expect
    .poll(async () => {
      const b = await frame(page, "06").boundingBox();
      return Math.abs(b.x + b.width / 2 - vw / 2);
    }, { timeout: 4000 })
    .toBeLessThan(vw / 4);
});

test("the note links to Instagram", async ({ page }) => {
  await page.goto("/?tier=lite");
  const link = page.locator("#lens [data-lens-note] a");
  await expect(link).toHaveAttribute("href", LENS_NOTE.href);
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", /noopener/);
});

// ---- Halftone develop -------------------------------------------------------
// On the strip the develop follows the frames' slide (lib/halftone.js
// scrollDevelop, along x): 0 while a tile's left edge is at the screen's right
// edge, 1 once its centre reaches the screen's centre, and a tile that has
// passed the centre (to the left) stays developed.

// The develop each tile should be at for where it is now.
const expectedDevelop = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll("#lens [data-frame]")].map((el) => {
      const r = el.getBoundingClientRect();
      const t = Math.min(1, Math.max(0, (innerWidth - r.left) / ((innerWidth + r.width) / 2)));
      return t === 0 ? "halftone" : t === 1 ? "developed" : "developing";
    })
  );
const states = (page) => page.locator("#lens [data-frame]").evaluateAll((els) => els.map((el) => el.dataset.develop));
// Scrolls the pin to progress p.
const slideTo = async (page, p) => {
  await page.evaluate((pp) => {
    const t = document.querySelector("[data-lens-track]");
    const f = document.querySelector("[data-lens-frame]");
    const top = t.getBoundingClientRect().top + scrollY;
    window.scrollTo(0, Math.round(top + pp * (t.offsetHeight - f.offsetHeight)));
  }, p);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
};
// Slides frame n to develop t: its left edge at innerWidth - t * (innerWidth + width) / 2.
const slideToDevelop = (page, n, t) =>
  page.evaluate(
    ([nn, tt]) => {
      const tiles = [...document.querySelectorAll("#lens [data-frame]")];
      const el = tiles.find((x) => x.dataset.frame === nn);
      const tr = document.querySelector("[data-lens-track]");
      const f = document.querySelector("[data-lens-frame]");
      const r = el.getBoundingClientRect();
      const want = innerWidth - (tt * (innerWidth + r.width)) / 2;
      // The pin slides the row left by the tiles' pitch per frame of progress.
      const pitch = tiles[1].getBoundingClientRect().left - tiles[0].getBoundingClientRect().left;
      const span = tr.offsetHeight - f.offsetHeight;
      const dy = ((r.left - want) / (pitch * (tiles.length - 1))) * span;
      window.scrollTo(0, Math.round(scrollY + dy));
    },
    [n, t]
  );
const photoOpacity = (page, n) =>
  frame(page, n).locator("[data-photo] img").evaluate((el) => parseFloat(getComputedStyle(el).opacity));

test("the develop follows the slide both ways", async ({ page }, info) => {
  desktopOnly(info);
  await toLens(page, "01");
  await expect(frame(page, "05")).toHaveAttribute("data-develop", "halftone");
  await slideToDevelop(page, "05", 0.5);
  await expect(frame(page, "05")).toHaveAttribute("data-develop", "developing");
  await page.waitForFunction(() => document.querySelector('#lens [data-frame="05"] img').complete);
  const mid = await photoOpacity(page, "05");
  expect(mid).toBeGreaterThan(0.2);
  expect(mid).toBeLessThan(0.5);
  await page.waitForTimeout(1500); // no timer: holding still holds the develop
  expect(await photoOpacity(page, "05")).toBeCloseTo(mid, 2);
  await expect(frame(page, "05")).toHaveAttribute("data-develop", "developing");

  await showLensFrame(page, "05");
  await expect(frame(page, "05")).toHaveAttribute("data-develop", "developed");
  expect(await photoOpacity(page, "05")).toBe(1);
  // Past the centre, to the left, it stays in colour.
  await showLensFrame(page, "08");
  await expect(frame(page, "05")).toHaveAttribute("data-develop", "developed");

  // Sliding back turns it back, through the same states.
  await showLensFrame(page, "01");
  await slideToDevelop(page, "05", 0.5);
  await expect(frame(page, "05")).toHaveAttribute("data-develop", "developing");
  await expect.poll(() => photoOpacity(page, "05")).toBeCloseTo(mid, 2);
  await slideToDevelop(page, "05", -0.2);
  await expect(frame(page, "05")).toHaveAttribute("data-develop", "halftone");
  expect(await photoOpacity(page, "05")).toBe(0);
});

test("fast scroll leaves every tile matching its position", async ({ page }) => {
  await toLens(page, "01");
  for (const p of [0.3, 0.1, 0.7, 0.4, 0.9, 0.05, 0.55, 0.42]) {
    await slideTo(page, p);
    await page.waitForTimeout(30);
  }
  await page.waitForTimeout(300);
  const got = await states(page);
  expect(got).toEqual(await expectedDevelop(page));
  expect(new Set(got).size).toBeGreaterThan(1); // the settle point straddles the states
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });
  test("reduced motion shows colour", async ({ page }) => {
    await page.goto("/?tier=lite");
    await expect(page.locator('#lens [data-frame][data-develop="static"]')).toHaveCount(10);
    const opacities = await page.locator("#lens [data-frame] [data-photo] img").evaluateAll((els) => els.map((el) => getComputedStyle(el).opacity));
    expect(opacities).toEqual(Array(10).fill("1"));
  });
});

test.describe("no JS", () => {
  test.use({ javaScriptEnabled: false });
  test("no-JS shows the photos", async ({ page }) => {
    await page.goto("/?tier=lite");
    const img = frame(page, "01").locator("[data-photo] img");
    expect(await img.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  });
});

test("theme toggle mid-develop repaints the print", async ({ page }, info) => {
  desktopOnly(info);
  const errors = trackErrors(page);
  await toLens(page, "01");
  await slideToDevelop(page, "04", 0.4);
  await expect(frame(page, "04")).toHaveAttribute("data-develop", "developing");
  await page.waitForFunction(() => document.querySelector('#lens [data-frame="04"] img').complete);
  const field = () =>
    frame(page, "04").locator("canvas").evaluate((c) => [...c.getContext("2d").getImageData(1, 1, 1, 1).data].join());
  await expect.poll(field).not.toBe("0,0,0,0"); // the print is there
  const before = await field();
  await page.evaluate(() => document.documentElement.classList.toggle("dark"));
  await expect.poll(field).not.toBe(before); // the field follows the theme mid-develop
  await expect(frame(page, "04")).toHaveAttribute("data-develop", "developing");
  expect(errors).toEqual([]);
});

test("resize repaints the print at once and samples once it settles", async ({ page }, info) => {
  desktopOnly(info);
  await page.addInitScript(() => {
    window.__samples = 0;
    const cib = window.createImageBitmap.bind(window);
    // Lens tiles only: the hero portrait resamples its own blob on resize
    window.createImageBitmap = (...a) => (a[0]?.closest?.("[data-frame]") && window.__samples++, cib(...a));
  });
  // Slide to the end and back, so every (lazy) photo loads.
  await toLens(page, "10");
  await page.waitForTimeout(300);
  await showLensFrame(page, "01");
  // every photo loaded and sampled, so only the resize can sample from here
  await page.waitForFunction(() => [...document.querySelectorAll("#lens [data-frame] img")].every((i) => i.complete));
  await expect(frame(page, "04")).toHaveAttribute("data-develop", "halftone"); // still to come, off the right edge
  await page.waitForTimeout(400);
  const before = await page.evaluate(() => window.__samples);
  for (const w of [1420, 1400, 1380, 1360, 1340]) {
    await page.setViewportSize({ width: w, height: 900 });
    await page.waitForTimeout(20);
  }
  const painted = await frame(page, "04").locator("canvas").evaluate((c) => {
    const d = c.getContext("2d").getImageData(1, 1, 1, 1).data;
    return d[3];
  });
  expect(painted).toBe(255); // the ivory field is there, not a blank mat
  await page.waitForTimeout(600);
  // Debounced, that's about one sample per tile (10). Without the debounce it
  // is one per tile per resize (50). Under full-suite load a resize step can
  // outlast the 150 ms debounce and add a sample, so allow up to two per tile.
  expect(await page.evaluate(() => window.__samples) - before).toBeLessThan(20);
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
      await toLens(page, "05");
      await page.waitForFunction(() => document.querySelector('#lens [data-frame="05"] img').complete);
      const photo = frame(page, "05").locator("[data-photo]");
      await expect(frame(page, "05")).toHaveAttribute("data-develop", "developed");
      await page.waitForTimeout(300);
      // a viewport clip: an element screenshot would scroll the page
      const developed = (await page.screenshot({ clip: await photo.boundingBox(), scale: "css" })).toString("base64");
      // the print is read from the live canvas: a screenshot would move the
      // strip and so change the develop
      await showLensFrame(page, "03");
      await slideToDevelop(page, "05", 0.15);
      await expect(frame(page, "05")).toHaveAttribute("data-develop", "developing");
      await page.waitForTimeout(300);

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
          const D = await darkness(document.querySelector('#lens [data-frame="05"] canvas'), shot.width, shot.height);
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
