import { test, expect } from "@playwright/test";

// The site-wide cursor mist (plan-revisions R5): a faint 2D canvas trail.
const mist = (page) => page.locator("canvas[data-cursor-mist]");
const frames = (page) => page.evaluate(() => window.__mistFrames || 0);
// A diagonal sweep of the pointer, in steps, over the page.
const sweep = async (page) => {
  await page.mouse.move(300, 300);
  await page.mouse.move(900, 600, { steps: 25 });
};
const desktopOnly = (testInfo) => test.skip(testInfo.project.name !== "desktop", "a fine pointer only");

for (const path of ["/services", "/portfolio", "/work/ai-studio", "/privacy"]) {
  test(`the mist canvas exists on ${path}, click-through, behind the nav`, async ({ page }, testInfo) => {
    desktopOnly(testInfo);
    await page.goto(path);
    await expect(mist(page)).toBeAttached();
    const style = await mist(page).evaluate((el) => {
      const cs = getComputedStyle(el);
      return { pe: cs.pointerEvents, pos: cs.position, z: Number(cs.zIndex), aria: el.getAttribute("aria-hidden"), opacity: Number(cs.opacity) };
    });
    expect(style).toMatchObject({ pe: "none", pos: "fixed", aria: "true" });
    expect(style.z).toBeLessThan(50); // under the nav (z 50) and the curtain (z 120)
    expect(style.opacity).toBeCloseTo(0.04, 3); // half the hero mist's 0.08
  });
}

test("it draws a trail where the pointer went, then paints nothing once faded", async ({ page }, testInfo) => {
  desktopOnly(testInfo);
  await page.goto("/privacy");
  await expect(mist(page)).toBeAttached();
  await sweep(page);
  await expect(mist(page)).toHaveAttribute("data-mist", "live");
  const alphaSum = () =>
    mist(page).evaluate((c) => {
      const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 3; i < d.length; i += 4) n += d[i];
      return n;
    });
  expect(await alphaSum()).toBeGreaterThan(0);
  await expect(mist(page)).toHaveAttribute("data-mist", "idle", { timeout: 3000 });
  expect(await alphaSum()).toBe(0);
});

test("its rAF loop idles: no frames once the trail has faded", async ({ page }, testInfo) => {
  desktopOnly(testInfo);
  await page.goto("/privacy");
  await expect(mist(page)).toBeAttached();
  await sweep(page);
  await expect.poll(() => frames(page)).toBeGreaterThan(3);
  await expect(mist(page)).toHaveAttribute("data-mist", "idle", { timeout: 3000 });
  const at = await frames(page);
  await page.waitForTimeout(800);
  expect(await frames(page)).toBe(at);
});

test("/privacy loads no WebGL and no three chunk for it", async ({ page }, testInfo) => {
  desktopOnly(testInfo);
  const requested = [];
  page.on("request", (r) => requested.push(r.url()));
  await page.addInitScript(() => {
    window.__gl = [];
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      if (type === "webgl" || type === "webgl2" || type === "experimental-webgl") window.__gl.push(new Error().stack);
      return orig.call(this, type, ...rest);
    };
  });
  await page.goto("/privacy");
  await expect(mist(page)).toBeAttached();
  await sweep(page);
  await page.waitForTimeout(500);
  // The only context is the tier check's capability probe (hasWebGL2 in lib/deviceTier.js), made on
  // every page by TierProvider, not by the mist.
  const gl = await page.evaluate(() => window.__gl);
  expect(gl.filter((stack) => !stack.includes("hasWebGL2"))).toEqual([]);
  expect(requested.filter((u) => /three|fiber|drei/i.test(u) && u.includes("/_next/"))).toEqual([]);
});

test.describe("off by setting", () => {
  test("not mounted with reduced motion", async ({ page }, testInfo) => {
    desktopOnly(testInfo);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/privacy");
    await page.waitForTimeout(800);
    await expect(mist(page)).toHaveCount(0);
  });

  test("not mounted in forced colours", async ({ page }, testInfo) => {
    desktopOnly(testInfo);
    await page.emulateMedia({ forcedColors: "active" });
    await page.goto("/privacy");
    await page.waitForTimeout(800);
    await expect(mist(page)).toHaveCount(0);
  });

  test("follows the setting live", async ({ page }, testInfo) => {
    desktopOnly(testInfo);
    await page.goto("/privacy");
    await expect(mist(page)).toBeAttached();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(mist(page)).toHaveCount(0);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await expect(mist(page)).toBeAttached();
  });

  test("not mounted on a touch device", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "the mobile project has touch");
    await page.goto("/privacy");
    await page.waitForTimeout(800);
    await expect(mist(page)).toHaveCount(0);
  });
});

test("the mist does not stack over the hero's 3D trail", async ({ page }, testInfo) => {
  desktopOnly(testInfo);
  await page.goto("/?tier=full");
  await expect(page.locator("[data-hero-stage][data-headset='drawn']")).toBeAttached({ timeout: 20_000 });
  await expect(mist(page)).toBeAttached();
  await expect(page.locator("#top[data-hero]")).toHaveAttribute("data-arrival", "done", { timeout: 15_000 });
  const before = await frames(page);
  await page.mouse.move(500, 300);
  await page.mouse.move(900, 500, { steps: 25 });
  await page.waitForTimeout(300);
  await expect(mist(page)).toHaveAttribute("data-mist", "idle");
  expect(await frames(page)).toBe(before);
});

test("below the hero the mist draws on Home", async ({ page }, testInfo) => {
  desktopOnly(testInfo);
  await page.goto("/?tier=full");
  await expect(page.locator("[data-hero-stage][data-headset='drawn']")).toBeAttached({ timeout: 20_000 });
  await expect(mist(page)).toBeAttached();
  await page.evaluate(() => window.scrollTo(0, document.querySelector("#top").getBoundingClientRect().height * 2.2));
  // Let the hero's observer report it gone.
  await page.waitForTimeout(600);
  await sweep(page);
  await expect(mist(page)).toHaveAttribute("data-mist", "live");
});
