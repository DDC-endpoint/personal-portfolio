import { test, expect } from "@playwright/test";
import { trackErrors } from "./helpers";

// The single 3D stage and the device tier (docs/v5/plan.md → Task 1).
const stage = (page) => page.locator("[data-stage]");
const canvas = (page) => page.locator("[data-stage] canvas");
const idle = (page) => expect(page.locator("[data-curtain]")).toHaveAttribute("data-curtain", "idle", { timeout: 8000 });

// The tier and the Stage's chunk settle after the reveal, and the frame
// probe takes 60 frames: long enough to trust what the stage does next.
const SETTLE = 2500;

// Headless Chromium draws WebGL with SwiftShader, a software renderer: Home
// runs at ~33 ms a frame there, so on desktop the frame probe rightly drops
// the tier to "lite" about 2 s after the canvas mounts. Tests that need the
// canvas to stay use ?tier=full, which skips the device check.

test("the stage's canvas mounts once the curtain is idle", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/");
  await idle(page);
  await expect(canvas(page)).toHaveCount(1, { timeout: 15_000 });
  // Fixed over the page and click-through.
  const style = await stage(page).evaluate((el) => {
    const s = getComputedStyle(el);
    return { position: s.position, pointerEvents: s.pointerEvents, zIndex: s.zIndex };
  });
  expect(style).toEqual({ position: "fixed", pointerEvents: "none", zIndex: "30" });
  expect(errors).toEqual([]);
});

test("?tier=full keeps the canvas past the frame probe", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/?tier=full");
  await idle(page);
  await expect(canvas(page)).toHaveCount(1, { timeout: 15_000 });
  await page.waitForTimeout(SETTLE);
  await expect(canvas(page)).toHaveCount(1);
  expect(errors).toEqual([]);
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  // Not even when ?tier=full forces past the device check.
  for (const path of ["/", "/?tier=full"]) {
    test(`never mounts the stage: ${path}`, async ({ page }) => {
      const errors = trackErrors(page);
      await page.goto(path);
      await expect(page.locator("h1")).toContainText("Damian");
      await page.waitForTimeout(SETTLE);
      await expect(stage(page)).toHaveCount(0);
      expect(errors).toEqual([]);
    });
  }
});

test("?tier=lite has no canvas", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/?tier=lite");
  await idle(page);
  await page.waitForTimeout(SETTLE);
  await expect(canvas(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a lost context removes the canvas and the scenes fall back", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/?tier=full");
  await idle(page);
  await expect(canvas(page)).toHaveCount(1, { timeout: 15_000 });
  await canvas(page).evaluate((el) => {
    const gl = el.getContext("webgl2") ?? el.getContext("webgl");
    gl.getExtension("WEBGL_lose_context").loseContext();
  });
  await expect(stage(page)).toHaveCount(0);
  const scenes = page.locator("[data-scene]");
  for (const scene of await scenes.all()) {
    await expect(scene).toHaveAttribute("data-scene", "fallback");
    await expect(scene.locator("[data-scene-fallback]")).toBeVisible();
  }
  expect(errors).toEqual([]);
});
