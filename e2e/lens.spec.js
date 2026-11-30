import { test, expect } from "@playwright/test";
import { FRAMES } from "../lib/lens.js";
import { PHONE_PICKS } from "../lib/collage.js";
import { trackErrors } from "./helpers";

// § 07 Lens, the drifting collage (components/Lens.jsx, lib/collage.js).
// Headless Chromium has no GPU, so the 3D runs are forced with ?tier=full;
// the grid's own behaviour is in lens-gallery.spec.js and lens-viewer.spec.js.

const desktopOnly = (info) => test.skip(info.project.name !== "desktop", "desktop layout");
const mobileOnly = (info) => test.skip(info.project.name !== "mobile", "phone layout");
const lens = (page) => page.locator("#lens");
const frame = (page, n) => page.locator(`#lens [data-frame="${n}"]`);
const caption = (page, n) => page.locator(`#lens [data-caption="${n}"]`);
const dialog = (page) => page.getByRole("dialog", { name: "Photo viewer" });

// Loads the page and waits for the Lens to pick its layout (it lands after
// load, with the device tier) and, with `live`, for the scene's first frame.
async function toCollage(page, { query = "?tier=full", live = true } = {}) {
  await page.goto(`/${query}`);
  await expect(page.locator(".morph-loader")).toHaveCount(0, { timeout: 9000 });
  await expect(lens(page)).toHaveAttribute("data-lens-mode", "collage");
  if (live) await expect(page.locator('#lens [data-scene="live"]')).toHaveCount(1, { timeout: 15000 });
}

// Scrolls to progress p (0..1) through the pinned stretch.
async function flyTo(page, p) {
  await page.evaluate((pp) => {
    const t = document.querySelector("[data-lens-track]");
    const f = document.querySelector("[data-lens-frame]");
    const top = t.getBoundingClientRect().top + scrollY;
    window.scrollTo(0, Math.round(top + pp * (t.offsetHeight - f.offsetHeight)));
  }, p);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

// The flight's progress, read back from the page.
const progress = (page) =>
  page.evaluate(() => {
    const t = document.querySelector("[data-lens-track]");
    const f = document.querySelector("[data-lens-frame]");
    return -t.getBoundingClientRect().top / (t.offsetHeight - f.offsetHeight);
  });

const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const opacity = (loc) => loc.evaluate((el) => Number(getComputedStyle(el).opacity));

test("desktop: the stretch pins, and the scroll moves the captions", async ({ page }, info) => {
  desktopOnly(info);
  const errors = trackErrors(page);
  await toCollage(page);
  await expect(lens(page)).toHaveAttribute("data-collage", "");
  await expect(frame(page, "01")).toHaveCount(1);
  await expect(page.locator("#lens [data-frame]")).toHaveCount(10);
  await flyTo(page, 0);
  const before = await caption(page, "01").boundingBox();
  await flyTo(page, 0.03);
  expect(await page.locator("[data-lens-frame]").evaluate((el) => el.getBoundingClientRect().top)).toBe(0);
  const after = await caption(page, "01").boundingBox();
  expect(Math.abs(after.y - before.y)).toBeGreaterThan(20);
  // Midway, the camera has passed the first frame: its caption is gone.
  await flyTo(page, 0.5);
  expect(await opacity(caption(page, "01"))).toBe(0);
  expect(await page.locator("[data-lens-frame]").evaluate((el) => el.getBoundingClientRect().top)).toBe(0);
  expect(await noSideScroll(page)).toBe(true);
  expect(errors).toEqual([]);
});

test("the note card closes the stretch", async ({ page }, info) => {
  desktopOnly(info);
  await toCollage(page, { live: false });
  const note = page.locator("#lens [data-lens-note]");
  await flyTo(page, 0.3);
  expect(await opacity(note)).toBe(0);
  await flyTo(page, 1);
  expect(await opacity(note)).toBe(1);
  await expect(note.locator("a")).toHaveAttribute("href", /instagram\.com/);
});

test("clicking frame 01 opens the Viewer on it", async ({ page }, info) => {
  desktopOnly(info);
  await toCollage(page);
  await flyTo(page, 0);
  await frame(page, "01").click();
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).locator("[data-viewer-caption]")).toContainText("FRAME 01");
  await expect(dialog(page).locator("[data-viewer-caption]")).toContainText(FRAMES[0].caption);
});

test("keyboard: Tab reaches the frames, Enter opens the Viewer, a far frame is flown to", async ({ page }, info) => {
  desktopOnly(info);
  await toCollage(page);
  await flyTo(page, 0);
  await frame(page, "01").focus();
  await page.keyboard.press("Tab");
  await expect(frame(page, "02")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).locator("[data-viewer-caption]")).toContainText("FRAME 02");
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);
  await expect(frame(page, "02")).toBeFocused();

  // On through the frames: each focus brings a far frame near.
  for (const n of ["03", "04", "05", "06", "07"]) {
    await page.keyboard.press("Tab");
    await expect(frame(page, n)).toBeFocused();
  }
  await expect.poll(() => opacity(caption(page, "07")), { timeout: 4000 }).toBeGreaterThan(0.5);
  const box = await frame(page, "07").boundingBox();
  expect(box.x + box.width).toBeGreaterThan(0);
  expect(box.x).toBeLessThan(1440);
});

test("phones: six frames drift, each with its caption", async ({ page }, info) => {
  mobileOnly(info);
  await toCollage(page);
  await expect(page.locator("#lens [data-caption]")).toHaveCount(6);
  expect(await page.locator("#lens [data-frame]").evaluateAll((els) => els.map((el) => el.dataset.frame))).toEqual(PHONE_PICKS);
  await flyTo(page, 0);
  const before = await caption(page, "01").boundingBox();
  await flyTo(page, 0.04);
  const after = await caption(page, "01").boundingBox();
  expect(after.y).not.toBeCloseTo(before.y, 0);
  expect(await noSideScroll(page)).toBe(true);
});

// A caption must sit with its own frame: never over another one (a nearer
// frame covers it, a farther one is unreadable under it), at the opening
// and through the stretch.
test("no visible caption is drawn over another frame", async ({ page }) => {
  await toCollage(page);
  for (const p of [0, 0.1, 0.2, 0.3, 0.45, 0.6, 0.75]) {
    await flyTo(page, p);
    const clashes = await page.evaluate(() => {
      const out = [];
      const frames = [...document.querySelectorAll("#lens [data-frame]")];
      const caps = [...document.querySelectorAll("#lens [data-caption]")];
      caps.forEach((cap, i) => {
        if (Number(getComputedStyle(cap).opacity) < 0.02) return;
        const c = cap.getBoundingClientRect();
        for (let j = 0; j < frames.length; j++) {
          if (j === i) continue;
          const photo = frames[j].querySelector("[data-photo]");
          if (!photo) continue; // parked: not on screen
          const f = photo.getBoundingClientRect();
          const ox = Math.min(c.right, f.right) - Math.max(c.left, f.left);
          const oy = Math.min(c.bottom, f.bottom) - Math.max(c.top, f.top);
          if (ox > 1 && oy > 1) out.push(cap.dataset.caption + " over " + frames[j].dataset.frame);
        }
        // and it sits at its own frame, not clamped away from it
        if (frames[i].querySelector("[data-photo]")) {
          const o = frames[i].getBoundingClientRect();
          if (Math.abs(c.left - Math.max(o.left, 12)) > 1.5) out.push(cap.dataset.caption + " away from its frame");
        }
      });
      return out;
    });
    expect(clashes, "progress " + p).toEqual([]);
  }
});

test("every photo reaches the scene", async ({ page }, info) => {
  await toCollage(page);
  await flyTo(page, 0);
  const n = info.project.name === "mobile" ? PHONE_PICKS.length : FRAMES.length;
  await expect(lens(page)).toHaveAttribute("data-collage-photos", String(n), { timeout: 20000 });
});

test("a photo the scene cannot load shows its DOM photo instead of a blank window", async ({ page }) => {
  const f = FRAMES.find((x) => x.n === "04");
  // Only the scene's fetch (ImageBitmapLoader) fails; the page's <img> loads.
  await page.route("**/_next/image*", (route) => {
    const req = route.request();
    return req.resourceType() === "fetch" && decodeURIComponent(req.url()).includes(f.src) ? route.abort() : route.continue();
  });
  await toCollage(page);
  await flyTo(page, 0);
  const img = frame(page, "04").locator("img");
  await expect(img).toHaveCount(1, { timeout: 15000 });
  await expect.poll(() => img.evaluate((el) => el.complete && el.naturalWidth > 0), { timeout: 15000 }).toBe(true);
  const total = (await page.locator("#lens [data-frame]").count()) - 1;
  await expect(lens(page)).toHaveAttribute("data-collage-photos", String(total), { timeout: 20000 });
});

test("a photo whose bitmap resize fails shows its DOM photo too", async ({ page }) => {
  // Only the scene's blur/levels step resizes (resizeWidth); fail it for the first frame.
  await page.addInitScript(() => {
    const real = window.createImageBitmap.bind(window);
    let n = 0;
    window.createImageBitmap = (src, opts) => (opts && opts.resizeWidth && n++ === 0 ? Promise.reject(new Error("forced")) : real(src, opts));
  });
  await toCollage(page);
  await flyTo(page, 0);
  const total = (await page.locator("#lens [data-frame]").count()) - 1;
  await expect(lens(page)).toHaveAttribute("data-collage-photos", String(total), { timeout: 20000 });
  await expect(page.locator("#lens [data-frame][data-flat] img")).toHaveCount(1);
});

test("phones: closing the Viewer on a frame the collage does not show focuses a frame on screen", async ({ page }, info) => {
  mobileOnly(info);
  await toCollage(page);
  await flyTo(page, 0.3);
  await page.locator("#lens [data-frame]:has([data-photo])").first().click();
  await expect(dialog(page)).toBeVisible();
  // One step on from a picked frame is mostly one the phone collage lacks.
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);
  const focused = await page.evaluate(() => {
    const el = document.activeElement;
    return { frame: el?.dataset?.frame ?? null, photo: Boolean(el?.querySelector?.("[data-photo]")) };
  });
  expect(focused.frame).not.toBeNull();
  expect(focused.photo).toBe(true);
});

test("?tier=lite shows the ten-tile grid", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/?tier=lite");
  await expect(lens(page)).toHaveAttribute("data-lens-mode", "grid");
  await expect(lens(page)).not.toHaveAttribute("data-collage", "");
  const tiles = page.locator("#lens [data-lens-grid] [data-frame]");
  await expect(tiles).toHaveCount(10);
  await tiles.first().scrollIntoViewIfNeeded();
  await expect(tiles.first()).toBeVisible();
  await expect(page.locator("#lens [data-lens-track]")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("resizing while pinned keeps the place and adds no side scroll", async ({ page }, info) => {
  desktopOnly(info);
  await toCollage(page);
  await flyTo(page, 0.4);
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
  // Down to a phone's width: the phone collage, still pinned in place.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator("#lens [data-caption]")).toHaveCount(6);
  await page.waitForTimeout(250);
  expect(await noSideScroll(page)).toBe(true);
  expect(Math.abs((await progress(page)) - 0.4)).toBeLessThan(0.02);
});

test("a lost WebGL context leaves the flat collage, in place, with no errors", async ({ page }, info) => {
  desktopOnly(info);
  const errors = trackErrors(page);
  await toCollage(page);
  await flyTo(page, 0.15);
  const y = await page.evaluate(() => scrollY);
  await page.evaluate(() => document.querySelector("[data-stage] canvas").getContext("webgl2").getExtension("WEBGL_lose_context").loseContext());
  await expect(page.locator('#lens [data-scene="fallback"]')).toHaveCount(1);
  await expect(lens(page)).toHaveAttribute("data-lens-mode", "collage"); // no re-flow under the reader
  expect(await page.evaluate(() => scrollY)).toBe(y);
  // Frame 04 is on screen here: its photo is back, flat, at its place.
  await expect(frame(page, "04").locator("img")).toBeVisible();
  expect(await opacity(frame(page, "04"))).toBeGreaterThan(0.5);
  // The flat frames still open the Viewer.
  await frame(page, "04").click();
  await expect(dialog(page)).toBeVisible();
  expect(errors).toEqual([]);
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });
  test("shows the grid and mounts no canvas", async ({ page }) => {
    await page.goto("/?tier=full");
    await expect(lens(page)).toHaveAttribute("data-lens-mode", "grid");
    await expect(page.locator("#lens [data-lens-grid] [data-frame]")).toHaveCount(10);
    await expect(page.locator("[data-stage]")).toHaveCount(0);
  });
});

test.describe("no JS", () => {
  test.use({ javaScriptEnabled: false });
  test("the server HTML is the grid, with every photo and caption", async ({ page }) => {
    await page.goto("/");
    await expect(lens(page)).toHaveAttribute("data-lens-mode", "static");
    const tiles = page.locator("#lens [data-lens-grid] [data-frame]");
    await expect(tiles).toHaveCount(10);
    for (const [i, f] of FRAMES.entries()) await expect(tiles.nth(i).locator("img")).toHaveAttribute("alt", new RegExp(f.caption));
  });
});
