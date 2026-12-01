import { test, expect } from "@playwright/test";
import { FRAMES, LENS_NOTE } from "../lib/lens.js";
import { trackErrors } from "./helpers";

// § 07 Lens, the strip on a curve (revisions R7: components/Lens.jsx,
// components/lens/LensCollage.jsx, lib/collage.js). Headless Chromium has no
// GPU, so the 3D runs are forced with ?tier=full; the DOM strip's own
// behaviour (the develop, the tiles) is in lens-gallery.spec.js and the
// Viewer's in lens-viewer.spec.js.

const desktopOnly = (info) => test.skip(info.project.name !== "desktop", "desktop layout");
const mobileOnly = (info) => test.skip(info.project.name !== "mobile", "phone layout");
const lens = (page) => page.locator("#lens");
const frame = (page, n) => page.locator(`#lens [data-frame="${n}"]`);
const caption = (page, n) => page.locator(`#lens [data-caption="${n}"]`);
const dialog = (page) => page.getByRole("dialog", { name: "Photo viewer" });

// Loads the page and waits for the Lens to pick its layout (it lands after
// load, with the device tier) and, with `live`, for the scene's first frame.
async function toStrip(page, { query = "?tier=full", mode = "curve", live = mode === "curve" } = {}) {
  await page.goto(`/${query}`);
  await expect(page.locator(".morph-loader")).toHaveCount(0, { timeout: 9000 });
  await expect(lens(page)).toHaveAttribute("data-lens-mode", mode);
  if (live) await expect(page.locator('#lens [data-scene="live"]')).toHaveCount(1, { timeout: 15000 });
}

// Scrolls to progress p (0..1) through the pinned strip.
async function slideTo(page, p) {
  await page.evaluate((pp) => {
    const t = document.querySelector("[data-lens-track]");
    const f = document.querySelector("[data-lens-frame]");
    const top = t.getBoundingClientRect().top + scrollY;
    window.scrollTo(0, Math.round(top + pp * (t.offsetHeight - f.offsetHeight)));
  }, p);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

// The strip's progress, read back from the page.
const progress = (page) =>
  page.evaluate(() => {
    const t = document.querySelector("[data-lens-track]");
    const f = document.querySelector("[data-lens-frame]");
    return -t.getBoundingClientRect().top / (t.offsetHeight - f.offsetHeight);
  });

const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const opacity = (loc) => loc.evaluate((el) => Number(getComputedStyle(el).opacity));
const centreX = async (loc) => {
  const b = await loc.boundingBox();
  return b.x + b.width / 2;
};
// A frame's distance from the middle of the strip's frame (the page's width,
// less a classic scrollbar), by its button's box.
const offCentre = async (page, n) => Math.abs((await centreX(frame(page, n))) - (await middle(page)));
const middle = (page) => page.locator("[data-lens-frame]").evaluate((el) => el.getBoundingClientRect().left + el.clientWidth / 2);
// The scene's own projection of each frame ([x, y, w, h] or null), worked
// out by the scene when asked (CollageScene.jsx → __lensRects).
const sceneRects = (page) => page.locator("[data-lens-frame]").evaluate((el) => el.__lensRects?.() ?? null);

test("desktop: the strip pins, and the scroll slides the frames left along the curve", async ({ page }, info) => {
  desktopOnly(info);
  const errors = trackErrors(page);
  await toStrip(page);
  await expect(lens(page)).toHaveAttribute("data-collage", "");
  await expect(page.locator("#lens [data-frame]")).toHaveCount(10);

  // The first frame starts in the middle, its caption under it.
  await slideTo(page, 0);
  expect(await offCentre(page, "01")).toBeLessThan(2);
  expect(await opacity(caption(page, "01"))).toBe(1);
  const before = await caption(page, "01").boundingBox();

  // One step on, frame 02 is in the middle and 01's caption has gone left with it.
  await slideTo(page, 1 / 9);
  expect(await page.locator("[data-lens-frame]").evaluate((el) => el.getBoundingClientRect().top)).toBe(0);
  expect(await offCentre(page, "02")).toBeLessThan(2);
  const after = await caption(page, "01").boundingBox();
  expect(after.x).toBeLessThan(before.x - 200);
  expect(await opacity(caption(page, "02"))).toBe(1);

  // A third of the way, frame 04 has come to the middle; 01 is off the screen.
  await slideTo(page, 3 / 9);
  expect(await page.locator("[data-lens-frame]").evaluate((el) => el.getBoundingClientRect().top)).toBe(0);
  expect(await opacity(caption(page, "01"))).toBe(0);
  expect(await offCentre(page, "04")).toBeLessThan(2);
  expect(await opacity(caption(page, "04"))).toBe(1);
  const c4 = await centreX(caption(page, "04"));
  expect(Math.abs(c4 - (await middle(page)))).toBeLessThan(260); // under its frame, near the middle

  // The end of the pin centres the last frame.
  await slideTo(page, 1);
  expect(await offCentre(page, "10")).toBeLessThan(2);
  expect(await noSideScroll(page)).toBe(true);
  expect(errors).toEqual([]);
});

test("desktop: the centre frame is drawn largest, the frames toward the edges smaller and deeper", async ({ page }, info) => {
  desktopOnly(info);
  await toStrip(page);
  await slideTo(page, 4 / 9); // frame 05 centred
  await expect.poll(async () => (await sceneRects(page))?.length ?? 0).toBe(10);
  const rects = await sceneRects(page);
  const vw = page.viewportSize().width;
  const shown = rects.map((r, i) => r && { i, x: r[0], w: r[2], h: r[3] }).filter((r) => r && r.x < vw && r.x + r.w > 0);
  expect(shown.length).toBeGreaterThanOrEqual(3);
  const centre = rects[4];
  expect(Math.abs(centre[0] + centre[2] / 2 - (await middle(page)))).toBeLessThan(2);
  for (const r of shown) if (r.i !== 4) expect(r.h, `frame ${r.i + 1}`).toBeLessThan(centre[3] - 4);
  // Smaller still further out.
  expect(rects[6][3]).toBeLessThan(rects[5][3]);
  expect(rects[2][3]).toBeLessThan(rects[3][3]);
  // The DOM buttons (the click and keyboard targets) sit over the scene's frames.
  for (const r of shown) {
    const b = await frame(page, FRAMES[r.i].n).boundingBox();
    expect(Math.abs(b.x - r.x), `frame ${r.i + 1} x`).toBeLessThan(2);
    expect(Math.abs(b.width - r.w), `frame ${r.i + 1} w`).toBeLessThan(2);
  }
});

// A wide screen shows frames far enough round the curve to turn edge-on (the
// scene draws front faces only): they fade and go, buttons and all, never a
// sliver of a button over a frame nobody sees (R7 review).
test("a wide screen: no frame button over a frame turned edge-on", async ({ page }, info) => {
  desktopOnly(info);
  await page.setViewportSize({ width: 1920, height: 955 });
  await toStrip(page);
  // The scene's own rects (the hook is there, one per frame) to check against.
  expect(await page.evaluate(() => document.querySelector("[data-lens-frame]").__lensRects?.().length)).toBe(10);
  for (const p of [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1]) {
    await slideTo(page, p);
    const bad = await page.evaluate(() => {
      const out = [];
      const rects = document.querySelector("[data-lens-frame]").__lensRects?.() ?? [];
      document.querySelectorAll("#lens [data-collage-frames] [data-frame]").forEach((b, i) => {
        const r = b.getBoundingClientRect();
        const takes = getComputedStyle(b).pointerEvents !== "none" && Number(getComputedStyle(b).opacity) > 0.01;
        if (!takes) return;
        if (r.width < 30) out.push(`${b.dataset.frame} ${r.width.toFixed(0)}px wide`);
        if (!rects[i]) out.push(`${b.dataset.frame} has a button but no frame drawn`);
      });
      return out;
    });
    expect(bad, `progress ${p}`).toEqual([]);
  }
});

test("the note follows the strip, in the page after the pin", async ({ page }, info) => {
  desktopOnly(info);
  await toStrip(page, { live: false });
  const note = page.locator("#lens [data-lens-note]");
  await expect(note.locator("a")).toHaveAttribute("href", LENS_NOTE.href);
  const order = await page.evaluate(() => {
    const t = document.querySelector("[data-lens-track]").getBoundingClientRect();
    const n = document.querySelector("#lens [data-lens-note]").getBoundingClientRect();
    return { trackBottom: t.bottom, noteTop: n.top };
  });
  expect(order.noteTop).toBeGreaterThanOrEqual(order.trackBottom);
  // Scrolling on past the pin, the frame moves up with the page: no jump.
  await slideTo(page, 1);
  const y = await page.evaluate(() => scrollY);
  await page.evaluate((v) => window.scrollTo(0, v + 200), y);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  expect(await page.locator("[data-lens-frame]").evaluate((el) => el.getBoundingClientRect().top)).toBeCloseTo(-200, 0);
  expect(await offCentre(page, "10")).toBeLessThan(2);
});

test("clicking a frame opens the Viewer on it, at the start and mid-strip", async ({ page }, info) => {
  desktopOnly(info);
  await toStrip(page);
  await slideTo(page, 0);
  await frame(page, "01").click();
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).locator("[data-viewer-caption]")).toContainText("FRAME 01");
  await expect(dialog(page).locator("[data-viewer-caption]")).toContainText(FRAMES[0].caption);
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);

  await slideTo(page, 5 / 9);
  const y = await page.evaluate(() => scrollY);
  await frame(page, "07").click(); // the right-hand neighbour of 06
  await expect(dialog(page).locator("[data-viewer-caption]")).toContainText("FRAME 07");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight"); // 10: off the screen, round the curve
  await expect(dialog(page).locator("[data-viewer-caption]")).toContainText("FRAME 10");
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);
  expect(Math.abs((await page.evaluate(() => scrollY)) - y)).toBeLessThanOrEqual(1); // the page stays put
  await expect(frame(page, "10")).toBeFocused();
});

test("keyboard: Tab follows the strip's order, Enter opens the Viewer, a frame off the screen is brought to the middle", async ({ page }, info) => {
  desktopOnly(info);
  await toStrip(page);
  await slideTo(page, 0);
  await frame(page, "01").focus();
  await page.keyboard.press("Tab");
  await expect(frame(page, "02")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).locator("[data-viewer-caption]")).toContainText("FRAME 02");
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);
  await expect(frame(page, "02")).toBeFocused();

  for (const n of ["03", "04", "05", "06", "07"]) {
    await page.keyboard.press("Tab");
    await expect(frame(page, n)).toBeFocused();
  }
  const vw = page.viewportSize().width;
  await expect.poll(() => offCentre(page, "07"), { timeout: 4000 }).toBeLessThan(vw / 4);
  await expect.poll(() => opacity(caption(page, "07")), { timeout: 4000 }).toBeGreaterThan(0.5);
  await page.keyboard.press("Enter");
  await expect(dialog(page).locator("[data-viewer-caption]")).toContainText("FRAME 07");
});

// A caption must sit with its own frame: under it, never over another one.
test("captions sit under their own frames, never over another frame", async ({ page }, info) => {
  const curve = info.project.name === "desktop";
  await toStrip(page, curve ? {} : { mode: "flat", live: false });
  for (const p of [0, 0.1, 0.2, 0.37, 0.5, 0.75, 1]) {
    await slideTo(page, p);
    const clashes = await page.evaluate(() => {
      const out = [];
      const frames = [...document.querySelectorAll("#lens [data-frame]")];
      const caps = [...document.querySelectorAll("#lens [data-caption]")];
      caps.forEach((cap) => {
        if (Number(getComputedStyle(cap).opacity) < 0.02) return;
        const c = cap.getBoundingClientRect();
        if (c.right < 0 || c.left > innerWidth) return;
        const own = frames.find((f) => f.dataset.frame === cap.dataset.caption);
        for (const f of frames) {
          if (f === own) continue;
          const photo = f.querySelector("[data-photo]");
          if (!photo) continue; // parked: not on screen
          const r = photo.getBoundingClientRect();
          const ox = Math.min(c.right, r.right) - Math.max(c.left, r.left);
          const oy = Math.min(c.bottom, r.bottom) - Math.max(c.top, r.top);
          if (ox > 1 && oy > 1) out.push(cap.dataset.caption + " over " + f.dataset.frame);
        }
        const o = own.querySelector("[data-photo]")?.getBoundingClientRect();
        if (o && c.top < o.bottom - 1) out.push(cap.dataset.caption + " not under its photo");
        if (o && c.left > o.right) out.push(cap.dataset.caption + " away from its frame");
      });
      return out;
    });
    expect(clashes, "progress " + p).toEqual([]);
  }
});

test("every photo reaches the scene", async ({ page }, info) => {
  desktopOnly(info);
  await toStrip(page);
  await slideTo(page, 0);
  await expect(lens(page)).toHaveAttribute("data-collage-photos", String(FRAMES.length), { timeout: 20000 });
});

test("a photo the scene cannot load shows its DOM photo instead of a blank window", async ({ page }, info) => {
  desktopOnly(info);
  const f = FRAMES.find((x) => x.n === "02");
  // Only the scene's fetch (ImageBitmapLoader) fails; the page's <img> loads.
  await page.route("**/_next/image*", (route) => {
    const req = route.request();
    return req.resourceType() === "fetch" && decodeURIComponent(req.url()).includes(f.src) ? route.abort() : route.continue();
  });
  await toStrip(page);
  await slideTo(page, 0);
  const img = frame(page, "02").locator("img");
  await expect(img).toHaveCount(1, { timeout: 15000 });
  await expect.poll(() => img.evaluate((el) => el.complete && el.naturalWidth > 0), { timeout: 15000 }).toBe(true);
  await expect(lens(page)).toHaveAttribute("data-collage-photos", String(FRAMES.length - 1), { timeout: 20000 });
});

test("a photo whose bitmap resize fails shows its DOM photo too", async ({ page }, info) => {
  desktopOnly(info);
  // Only the scene's blur/levels step resizes (resizeWidth); fail it for the first frame.
  await page.addInitScript(() => {
    const real = window.createImageBitmap.bind(window);
    let n = 0;
    window.createImageBitmap = (src, opts) => (opts && opts.resizeWidth && n++ === 0 ? Promise.reject(new Error("forced")) : real(src, opts));
  });
  await toStrip(page);
  await slideTo(page, 0);
  await expect(lens(page)).toHaveAttribute("data-collage-photos", String(FRAMES.length - 1), { timeout: 20000 });
  await expect(page.locator("#lens [data-frame][data-flat] img")).toHaveCount(1);
});

test("resizing while pinned keeps the place and adds no side scroll", async ({ page }, info) => {
  desktopOnly(info);
  await toStrip(page);
  await slideTo(page, 0.4);
  for (const size of [
    { width: 1100, height: 760 },
    { width: 820, height: 1180 }, // a tablet turned upright
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(size);
    await page.waitForTimeout(250);
    expect(await noSideScroll(page), `${size.width}×${size.height}`).toBe(true);
    expect(Math.abs((await progress(page)) - 0.4), `${size.width}×${size.height}`).toBeLessThan(0.02);
    expect(await page.locator("[data-lens-frame]").evaluate((el) => el.getBoundingClientRect().top)).toBe(0);
    // Edge to edge, whatever the new width.
    const fit = await page.locator("[data-lens-frame]").evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, page: document.body.getBoundingClientRect().width };
    });
    expect(fit.left).toBe(0);
    expect(fit.right).toBe(fit.page);
  }
  // Down to a phone's width: the flat strip, still pinned in place.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(lens(page)).toHaveAttribute("data-lens-mode", "flat");
  await page.waitForTimeout(250);
  expect(await noSideScroll(page)).toBe(true);
  expect(Math.abs((await progress(page)) - 0.4)).toBeLessThan(0.02);
});

test("a lost WebGL context leaves the flat frames, in place, with no errors", async ({ page }, info) => {
  desktopOnly(info);
  const errors = trackErrors(page);
  await toStrip(page);
  await slideTo(page, 2 / 9); // frame 03 centred
  const y = await page.evaluate(() => scrollY);
  await page.evaluate(() => document.querySelector("[data-stage] canvas").getContext("webgl2").getExtension("WEBGL_lose_context").loseContext());
  await expect(page.locator('#lens [data-scene="fallback"]')).toHaveCount(1);
  await expect(lens(page)).toHaveAttribute("data-lens-mode", "curve"); // no re-flow under the reader
  expect(await page.evaluate(() => scrollY)).toBe(y);
  // Frame 03 is in the middle: its photo is back, flat, at its place.
  await expect(frame(page, "03").locator("img")).toBeVisible();
  expect(await opacity(frame(page, "03"))).toBeGreaterThan(0.5);
  // The flat frames still open the Viewer.
  await frame(page, "03").click();
  await expect(dialog(page)).toBeVisible();
  expect(errors).toEqual([]);
});

test("phones: a flat strip, pinned, slides sideways with the scroll", async ({ page }, info) => {
  mobileOnly(info);
  const errors = trackErrors(page);
  await toStrip(page, { mode: "flat" });
  await expect(page.locator("#lens [data-frame]")).toHaveCount(10);
  await expect(page.locator("#lens [data-caption]")).toHaveCount(10);
  await slideTo(page, 0);
  expect(await offCentre(page, "01")).toBeLessThan(2);
  const before = await caption(page, "01").boundingBox();
  await slideTo(page, 3 / 9);
  expect(await page.locator("[data-lens-frame]").evaluate((el) => el.getBoundingClientRect().top)).toBe(0);
  expect((await caption(page, "01").boundingBox()).x).toBeLessThan(before.x - 100);
  expect(await offCentre(page, "04")).toBeLessThan(2);
  // Flat: every frame the same size, in one row.
  const boxes = await page.locator("#lens [data-frame]").evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
  for (const b of boxes) {
    expect(Math.abs(b.width - boxes[0].width)).toBeLessThan(0.5);
    expect(Math.abs(b.top - boxes[0].top)).toBeLessThan(0.5);
  }
  expect(await noSideScroll(page)).toBe(true);
  expect(errors).toEqual([]);
});

test("?tier=lite: the same strip, flat, with no 3D", async ({ page }) => {
  const errors = trackErrors(page);
  await toStrip(page, { query: "?tier=lite", mode: "flat" });
  await expect(lens(page)).not.toHaveAttribute("data-collage", "");
  await expect(page.locator("#lens [data-lens-track]")).toHaveCount(1);
  await expect(page.locator("#lens [data-lens-strip] [data-frame]")).toHaveCount(10);
  await expect(page.locator("#lens [data-scene]")).toHaveCount(0);
  await slideTo(page, 1);
  expect(await offCentre(page, "10")).toBeLessThan(2);
  await expect(frame(page, "10")).toBeVisible();
  expect(errors).toEqual([]);
});

test("nothing scrolls sideways at page level, 320 to 1440 px, in every layout", async ({ browser }, info) => {
  desktopOnly(info);
  for (const [opts, query] of [
    [{}, "?tier=full"],
    [{}, "?tier=lite"],
    [{ reducedMotion: "reduce" }, ""],
  ]) {
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(`/${query}`);
      await page.waitForFunction(() => {
        const m = document.querySelector("#lens")?.dataset.lensMode;
        return m && m !== "static";
      });
      for (const p of [0, 0.5, 1]) {
        await page.evaluate((pp) => {
          const t = document.querySelector("[data-lens-track]") ?? document.querySelector("#lens");
          const top = t.getBoundingClientRect().top + scrollY;
          window.scrollTo(0, Math.round(top + pp * Math.max(0, t.offsetHeight - innerHeight)));
        }, p);
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        const side = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, x: scrollX, vw: innerWidth }));
        expect(side.sw, `${query || "reduced"} ${width}px at ${p}`).toBeLessThanOrEqual(side.vw);
        expect(side.x).toBe(0);
      }
    }
    await ctx.close();
  }
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });
  test("a still horizontal strip, and no canvas", async ({ page }) => {
    await page.goto("/?tier=full");
    await expect(lens(page)).toHaveAttribute("data-lens-mode", "still");
    const tiles = page.locator("#lens [data-lens-strip] [data-frame]");
    await expect(tiles).toHaveCount(10);
    await expect(page.locator("[data-stage]")).toHaveCount(0);
    await expect(page.locator("#lens [data-lens-track]")).toHaveCount(0);
    // One row: the same top, left to right in reading order.
    const boxes = await tiles.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
    for (let i = 1; i < boxes.length; i++) {
      expect(Math.abs(boxes[i].top - boxes[0].top)).toBeLessThan(0.5);
      expect(boxes[i].left).toBeGreaterThan(boxes[i - 1].left);
    }
    await expect(page.locator('#lens [data-frame][data-develop="static"]')).toHaveCount(10);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
});

test.describe("no JS", () => {
  test.use({ javaScriptEnabled: false });
  test("the server HTML is the horizontal strip, with every photo and caption", async ({ page }) => {
    await page.goto("/");
    await expect(lens(page)).toHaveAttribute("data-lens-mode", "static");
    const tiles = page.locator("#lens [data-lens-strip] [data-frame]");
    await expect(tiles).toHaveCount(10);
    for (const [i, f] of FRAMES.entries()) {
      await expect(tiles.nth(i).locator("img")).toHaveAttribute("alt", new RegExp(f.caption));
      await expect(tiles.nth(i).locator(`[data-caption="${f.n}"]`)).toContainText(f.caption);
    }
    const boxes = await tiles.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
    for (let i = 1; i < boxes.length; i++) {
      expect(Math.abs(boxes[i].top - boxes[0].top)).toBeLessThan(0.5);
      expect(boxes[i].left).toBeGreaterThan(boxes[i - 1].left);
    }
    await expect(page.locator("#lens [data-lens-note] a")).toHaveAttribute("href", LENS_NOTE.href);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
});

// Revisions R11: the Instagram link is a pill box with a real hit area.
test("the Instagram link is a visible pill, at least 44x44 CSS px, in both themes", async ({ page }) => {
  await page.goto("/");
  const link = page.locator("#lens [data-lens-note] a");
  await link.scrollIntoViewIfNeeded();
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  await expect(link).toContainText(LENS_NOTE.handle);
  const box = await link.boundingBox();
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
  for (const dark of [false, true]) {
    await page.evaluate((d) => document.documentElement.classList.toggle("dark", d), dark);
    const look = await link.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { w: parseFloat(cs.borderTopWidth), color: cs.borderTopColor, radius: parseFloat(cs.borderTopLeftRadius) };
    });
    expect(look.w, `border (${dark ? "dark" : "light"})`).toBeGreaterThanOrEqual(1);
    expect(look.color).not.toMatch(/, 0\)$|rgba\(0, 0, 0, 0\)/);
    expect(look.radius).toBeGreaterThanOrEqual(20);
  }
});
