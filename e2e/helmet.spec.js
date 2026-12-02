import { test, expect } from "@playwright/test";
import sharp from "sharp";
import { trackErrors } from "./helpers";

// The hero's helmet easter egg (docs/v5/helmet.md): a HUD toggle that suits
// an armoured helmet up over the photo's head in place of the 3D headset.
// Headless Chromium renders WebGL in software, so these force the "full"
// tier. ?still=1 (dev only) draws the 3D whole with no scan, no trail and no
// photo or HUD (hidden, still in the DOM), so its frames compare exactly.
const hero = (page) => page.locator("#top[data-hero]");
const stage = (page) => page.locator("[data-hero-stage]");
const toggle = (page) => page.locator("[data-hud-helmet]");
const arrived = (page) => expect(hero(page)).toHaveAttribute("data-arrival", "done", { timeout: 15_000 });
const drawn = (page) => expect(stage(page)).toHaveAttribute("data-headset", "drawn", { timeout: 20_000 });
const helmet = (page, state) => expect(stage(page)).toHaveAttribute("data-helmet", state, { timeout: 20_000 });
const box = (loc) => loc.evaluate((el) => el.getBoundingClientRect().toJSON());
const frames = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
// A press the way the visitor's own click lands, also on the still mode's
// hidden HUD.
const press = (page) => toggle(page).evaluate((el) => el.click());
const raw = async (png) => (await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true })).data;
const changedPixels = (a, b) => {
  expect(a.length).toBe(b.length);
  let n = 0;
  for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 12) n++;
  return n;
};
// The stage's head region (the head sits in its middle).
const headShot = async (page) => {
  await frames(page);
  const bb = await stage(page).boundingBox();
  const clip = { x: bb.x + bb.width * 0.12, y: bb.y + bb.height * 0.1, width: bb.width * 0.76, height: bb.height * 0.7 };
  return raw(await page.screenshot({ clip, animations: "disabled" }));
};

test("shows with the live headset, next to the XP bar, as a pressable toggle", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/?tier=full");
  await arrived(page);
  await drawn(page);
  const btn = toggle(page);
  await expect(btn).toBeVisible();
  await expect(btn).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("button", { name: "Helmet" })).toHaveCount(1);
  // Inside the HUD, at least 24 × 24, clear of the XP bar and the lede.
  await expect(page.locator("[data-hud] [data-hud-helmet]")).toHaveCount(1);
  const b = await box(btn);
  expect(b.width).toBeGreaterThanOrEqual(24);
  expect(b.height).toBeGreaterThanOrEqual(24);
  const apart = (a, c) => a.right <= c.left || c.right <= a.left || a.bottom <= c.top || c.bottom <= a.top;
  expect(apart(b, await box(page.locator("[data-hud-xp]")))).toBe(true);
  expect(apart(b, await box(page.locator("[data-hero-lede]")))).toBe(true);
  // Keyboard: reachable with Tab, with a visible focus ring; Enter toggles.
  let focused = false;
  for (let i = 0; i < 40 && !focused; i++) {
    await page.keyboard.press("Tab");
    focused = await btn.evaluate((el) => document.activeElement === el);
  }
  expect(focused).toBe(true);
  await expect(btn).not.toHaveCSS("outline-style", "none");
  await page.keyboard.press("Enter");
  await expect(btn).toHaveAttribute("aria-pressed", "true");
  await helmet(page, "on");
  await page.keyboard.press("Space");
  await expect(btn).toHaveAttribute("aria-pressed", "false");
  await helmet(page, "off");
  expect(errors).toEqual([]);
});

test("a short phone screen (390 × 664): the toggle clears the XP bar and the lede, on screen", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile");
  await page.setViewportSize({ width: 390, height: 664 });
  await page.goto("/?tier=full");
  await arrived(page);
  await expect(toggle(page)).toBeVisible({ timeout: 20_000 });
  const b = await box(toggle(page));
  const xp = await box(page.locator("[data-hud-xp]"));
  const lede = await box(page.locator("[data-hero-lede]"));
  expect(b.bottom).toBeLessThanOrEqual(664);
  expect(b.left).toBeGreaterThanOrEqual(xp.right);
  expect(b.top).toBeGreaterThanOrEqual(lede.bottom);
  expect(xp.bottom).toBeLessThanOrEqual(664);
});

test("absent on the lite tier", async ({ page }) => {
  await page.goto("/?tier=lite");
  await arrived(page);
  await page.waitForTimeout(1500);
  await expect(toggle(page)).toHaveCount(0);
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });
  test("absent (no 3D)", async ({ page }) => {
    await page.goto("/?tier=full");
    await arrived(page);
    await page.waitForTimeout(1500);
    await expect(toggle(page)).toHaveCount(0);
  });
});

test("the helmet's chunk loads only on the first press", async ({ page }) => {
  const errors = trackErrors(page);
  const chunks = [];
  page.on("response", async (res) => {
    if (!/\/_next\/static\/chunks\/.*\.js/.test(res.url())) return;
    const body = await res.text().catch(() => "");
    chunks.push({ url: res.url(), helmet: body.includes("ddc-helmet-build") });
  });
  await page.goto("/?tier=full");
  await arrived(page);
  await drawn(page);
  await expect(stage(page)).toHaveAttribute("data-headset-warm", "", { timeout: 20_000 });
  await page.waitForTimeout(1000);
  expect(chunks.length).toBeGreaterThan(0);
  expect(chunks.filter((c) => c.helmet)).toEqual([]);
  // Not built either.
  await expect(stage(page)).not.toHaveAttribute("data-helmet", /./);
  await press(page);
  await helmet(page, "on");
  await expect.poll(() => chunks.filter((c) => c.helmet).length).toBe(1);
  expect(errors).toEqual([]);
});

test("pressing suits the helmet up over the head; pressing again brings the headset back", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/?tier=full&still=1");
  await drawn(page);
  await expect(toggle(page)).toHaveCount(1, { timeout: 20_000 });
  await page.waitForTimeout(300);
  const before = await headShot(page);
  await press(page);
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "true");
  // It animates, then rests.
  await helmet(page, "suiting");
  await helmet(page, "on");
  const on = await headShot(page);
  expect(changedPixels(before, on)).toBeGreaterThan(1500);
  await press(page);
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "false");
  await helmet(page, "off");
  // The headset is back exactly as it rested (AA aside).
  expect(changedPixels(before, await headShot(page))).toBeLessThan(20);
  expect(errors).toEqual([]);
});

test("a second press mid-way turns the suit-up round", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/?tier=full&still=1");
  await drawn(page);
  await expect(toggle(page)).toHaveCount(1, { timeout: 20_000 });
  await page.waitForTimeout(300);
  const before = await headShot(page);
  await press(page);
  await helmet(page, "suiting");
  await page.waitForTimeout(350);
  await press(page);
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "false");
  await helmet(page, "off");
  expect(changedPixels(before, await headShot(page))).toBeLessThan(20);
  expect(errors).toEqual([]);
});

// Render on demand: once the suit-up settles the stage draws nothing (the
// still mode has no scan and no trail, so the only frames are the suit's).
test("nothing draws at rest once the suit-up has settled", async ({ page }) => {
  await page.addInitScript(() => {
    window.__draws = [];
    const gl = WebGL2RenderingContext.prototype;
    for (const k of ["drawArrays", "drawElements"]) {
      const f = gl[k];
      gl[k] = function (...a) {
        if (this.canvas.closest?.("[data-stage]")) window.__draws.push(performance.now());
        return f.apply(this, a);
      };
    }
  });
  await page.goto("/?tier=full&still=1");
  await drawn(page);
  await expect(toggle(page)).toHaveCount(1, { timeout: 20_000 });
  await press(page);
  await helmet(page, "suiting");
  const during = await page.evaluate(() => window.__draws.length);
  await helmet(page, "on");
  expect(await page.evaluate(() => window.__draws.length)).toBeGreaterThan(during);
  await page.waitForTimeout(400);
  const n = await page.evaluate(() => window.__draws.length);
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => window.__draws.length)).toBe(n);
  // And back off: the same.
  await press(page);
  await helmet(page, "off");
  await page.waitForTimeout(400);
  const m = await page.evaluate(() => window.__draws.length);
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => window.__draws.length)).toBe(m);
});

test("the helmet stays on through a visit (to /portfolio and back) and a reload starts with the headphones", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/?tier=full");
  await arrived(page);
  await drawn(page);
  await toggle(page).click();
  await helmet(page, "on");
  // A client navigation away and back.
  await page.evaluate(() => document.querySelector('header a[href="/portfolio"], #site-menu a[href="/portfolio"]').click());
  await expect(page).toHaveURL(/\/portfolio$/);
  await expect(page.locator("[data-curtain]")).toHaveAttribute("data-curtain", "idle", { timeout: 20_000 });
  await expect(toggle(page)).toHaveCount(0);
  await page.evaluate(() => document.querySelector('header a[href="/"]').click());
  await expect(page).toHaveURL(/\/$/);
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "true", { timeout: 20_000 });
  // Back on at once, no suit-up replay.
  await helmet(page, "on");
  // A new load: the headphones.
  await page.reload();
  await arrived(page);
  await drawn(page);
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "false", { timeout: 20_000 });
  await expect(stage(page)).not.toHaveAttribute("data-helmet", /./);
  expect(errors).toEqual([]);
});
