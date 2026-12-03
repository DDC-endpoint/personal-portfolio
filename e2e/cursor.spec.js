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

test("/privacy: no 3D scene, and the one WebGL context is the tier probe's", async ({ page }, testInfo) => {
  desktopOnly(testInfo);
  await page.addInitScript(() => {
    window.__gl = [];
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      if (type === "webgl" || type === "webgl2" || type === "experimental-webgl") window.__gl.push({ attached: this.isConnected });
      return orig.call(this, type, ...rest);
    };
  });
  await page.goto("/privacy");
  await expect(mist(page)).toBeAttached();
  await sweep(page);
  await page.waitForTimeout(800);
  // No Stage (StageCanvas puts data-stage on R3F's wrapper) and no canvas but the mist's in the page.
  // The theme switch's static (components/crtSwitch.js) is a hidden 2D canvas, prepared on idle: not counted.
  await expect(page.locator("[data-stage]")).toHaveCount(0);
  await expect(page.locator("canvas:not(.crt-noise)")).toHaveCount(1);
  // The tier check makes one context on a canvas it never attaches (kept by
  // ruling); nothing draws WebGL into the page.
  const gl = await page.evaluate(() => window.__gl);
  expect(gl.filter((c) => c.attached)).toEqual([]);
  expect(gl.length).toBeLessThanOrEqual(1);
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

const stageBox = (page) => page.locator("[data-hero-stage]").boundingBox();
const drawnStage = async (page) => {
  await expect(page.locator("[data-hero-stage][data-headset='drawn']")).toBeAttached({ timeout: 20_000 });
  await expect(page.locator("#top[data-hero]")).toHaveAttribute("data-arrival", "done", { timeout: 15_000 });
  await expect(mist(page)).toBeAttached();
};
const sweepAt = async (page, x, y, dx = 300) => {
  await page.mouse.move(x, y);
  await page.mouse.move(x + dx, y + 20, { steps: 20 });
};

test("over the hero's name, outside the stage, the mist draws", async ({ page }, testInfo) => {
  desktopOnly(testInfo);
  await page.goto("/?tier=full");
  await drawnStage(page);
  const sb = await stageBox(page);
  expect(sb.x).toBeGreaterThan(200); // the name's left word sits left of the stage
  await sweepAt(page, 40, 580, Math.min(sb.x - 80, 250));
  await expect(mist(page)).toHaveAttribute("data-mist", "live");
});

test("over the stage with the headset lit, only the 3D trail draws", async ({ page }, testInfo) => {
  desktopOnly(testInfo);
  await page.goto("/?tier=full");
  await drawnStage(page);
  const sb = await stageBox(page);
  const before = await frames(page);
  await sweepAt(page, sb.x + 60, sb.y + 60, 300);
  await page.waitForTimeout(300);
  await expect(mist(page)).toHaveAttribute("data-mist", "idle");
  expect(await frames(page)).toBe(before);
});

test("during the exit, with the headset drawn away, the mist draws over the stage", async ({ page }, testInfo) => {
  desktopOnly(testInfo);
  await page.goto("/?tier=full");
  await drawnStage(page);
  const layerOpacity = () => page.evaluate(() => document.querySelector("[data-hero-headset]").style.opacity);
  // Scroll down until the exit has drawn the headset away while the hero is still in view.
  let y = 0;
  while ((await layerOpacity()) !== "0" && y < 3000) {
    y += 100;
    await page.evaluate((v) => window.scrollTo(0, v), y);
    await page.waitForTimeout(60);
  }
  expect(await layerOpacity()).toBe("0");
  await page.waitForTimeout(300);
  const sb = await stageBox(page);
  expect(sb.y + sb.height).toBeGreaterThan(200); // the hero is still on screen
  const x = sb.x + 80;
  const top = Math.max(sb.y, 0) + 60;
  const dx = Math.min(300, sb.width - 160);
  // The whole sweep is over the stage, so only the exit can make the mist draw here.
  const overStage = await page.evaluate(([a, b, y]) => [a, b].every((x) => !!document.elementFromPoint(x, y)?.closest("[data-hero-stage]")), [x, x + dx, top + 20]);
  expect(overStage).toBe(true);
  await sweepAt(page, x, top, dx);
  await expect(mist(page)).toHaveAttribute("data-mist", "live");
});

test("below the hero the mist draws on Home", async ({ page }, testInfo) => {
  desktopOnly(testInfo);
  await page.goto("/?tier=full");
  await drawnStage(page);
  await page.evaluate(() => window.scrollTo(0, document.querySelector("#top").getBoundingClientRect().height * 2.2));
  await page.waitForTimeout(600);
  await sweep(page);
  await expect(mist(page)).toHaveAttribute("data-mist", "live");
});

test("route changes: Home to Services and back, the mist works after each hop and keeps the hero rule", async ({ page }, testInfo) => {
  desktopOnly(testInfo);
  await page.goto("/?tier=full");
  await drawnStage(page);
  const nav = (name) => page.locator("header a, nav a").filter({ hasText: new RegExp("^" + name + "$", "i") }).first();
  await nav("Services").click();
  await expect(page).toHaveURL(/\/services$/);
  await expect(mist(page)).toBeAttached();
  await page.waitForTimeout(1500);
  await sweep(page);
  await expect(mist(page)).toHaveAttribute("data-mist", "live");
  await expect(mist(page)).toHaveAttribute("data-mist", "idle", { timeout: 3000 });
  await nav("Home").click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("#top[data-hero]")).toBeAttached();
  await page.waitForTimeout(2500);
  // Outside the stage: always live.
  await sweepAt(page, 40, 580, 150);
  await expect(mist(page)).toHaveAttribute("data-mist", "live");
  await expect(mist(page)).toHaveAttribute("data-mist", "idle", { timeout: 3000 });
  // Over the stage: the rule follows the stage's own state.
  const sb = await stageBox(page);
  const drawn = (await page.locator("[data-hero-stage][data-headset='drawn']").count()) > 0;
  await sweepAt(page, sb.x + 60, sb.y + 60, 300);
  await page.waitForTimeout(200);
  await expect(mist(page)).toHaveAttribute("data-mist", drawn ? "idle" : "live");
});
