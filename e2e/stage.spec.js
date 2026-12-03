import { test, expect } from "@playwright/test";
import { trackErrors, layoutSettled } from "./helpers";

// The single 3D stage and the device tier (docs/v5/plan.md → Task 1).
const stage = (page) => page.locator("[data-stage]");
const canvas = (page) => page.locator("[data-stage] canvas");
const idle = (page) => expect(page.locator("[data-curtain]")).toHaveAttribute("data-curtain", "idle", { timeout: 8000 });

// The tier and the Stage's chunk settle after the reveal, and the frame
// probe takes 60 frames: long enough to trust what the stage does next.
const SETTLE = 2500;

// The page the scene tests run on: Home, where the hero headset (plan
// Task 13) is a SceneView.
const SCENE_PAGE = "/";

// Headless Chromium draws WebGL with SwiftShader, a software renderer, so
// the frame probe's verdict there (it times the first scene's frames) rides
// on the machine's load: it may drop the tier to "lite". Tests that need the
// canvas to stay use ?tier=full, which skips the device check.

test("the stage's canvas mounts once the curtain is idle", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/");
  await idle(page);
  await expect(canvas(page)).toHaveCount(1, { timeout: 15_000 });
  expect(errors).toEqual([]);
});

test("?tier=full keeps the canvas past the frame probe", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/?tier=full");
  await idle(page);
  await expect(canvas(page)).toHaveCount(1, { timeout: 15_000 });
  // Fixed over the page and click-through.
  await expect(stage(page)).toHaveCSS("position", "fixed");
  await expect(stage(page)).toHaveCSS("pointer-events", "none");
  await expect(stage(page)).toHaveCSS("z-index", "30");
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

// The renderer can't get its context (here: WebGL 2 refused to the stage's
// canvas only, after the tier's probe got one). The stage's error stays in
// the stage: the tier drops to "lite" and the page carries on.
test("a canvas that fails to start drops the stage, not the page", async ({ page }) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      if (type === "webgl2" && this.closest("[data-stage]")) return null;
      return getContext.call(this, type, ...rest);
    };
  });
  await page.goto("/?tier=full");
  await idle(page);
  await page.waitForTimeout(SETTLE);
  await expect(stage(page)).toHaveCount(0);
  await expect(page.locator("h1")).toContainText("Damian");
  await expect(page.locator("main")).toBeVisible();
  // Neither Next's exception screen nor its error overlay.
  await expect(page.getByText(/Application error|client-side exception/i)).toHaveCount(0);
  // (In dev, React logs the caught error, so the overlay may show its
  // collapsed issue badge; its dialog stays closed.)
  await expect(page.locator("nextjs-portal [data-nextjs-dialog]")).toBeHidden();
});

// Aborts the chunk holding a scene's live part (SceneViewport): the one
// defining that module, not the small next/dynamic loader that names it.
async function blockSceneViewport(page) {
  await page.route("**/_next/static/chunks/**", async (route) => {
    const res = await route.fetch();
    const body = await res.text();
    if (body.includes('SceneViewport.jsx [app-client] (ecmascript)"')) return route.abort();
    return route.fulfill({ response: res, body });
  });
}

// A scene's own 3D chunk failing to load stays in the scene: its fallback
// stays, the tier drops to "lite" (so the canvas goes too) and the page
// carries on. Home's hero headset is the scene: it must be there.
test("a scene whose 3D chunk fails keeps its fallback, not an error page", async ({ page }) => {
  await blockSceneViewport(page);
  await page.goto(SCENE_PAGE + "?tier=full");
  await idle(page);
  await expect(page.locator("[data-scene]")).not.toHaveCount(0);
  await page.waitForTimeout(SETTLE);
  await expect(stage(page)).toHaveCount(0);
  for (const scene of await page.locator("[data-scene]").all()) {
    await expect(scene).toHaveAttribute("data-scene", "fallback");
    await expect(scene.locator("[data-scene-fallback]")).toBeVisible();
  }
  await expect(page.locator("h1")).toContainText("Damian");
  await expect(page.getByText(/Application error|client-side exception/i)).toHaveCount(0);
  await expect(page.locator("nextjs-portal [data-nextjs-dialog]")).toBeHidden();
});

// A page without a scene never loads the 3D (V5 final review I2): no stage,
// no three/fiber/drei chunk, no frame probe.
test("/privacy mounts no stage and loads no 3D code", async ({ page }) => {
  const errors = trackErrors(page);
  const three = [];
  page.on("response", async (res) => {
    if (!res.url().includes("/_next/static/chunks/")) return;
    const body = await res.text().catch(() => "");
    // three's renderer, or the module defining the Stage's canvas (not the
    // small next/dynamic loader that names it).
    if (body.includes("WebGLRenderer") || body.includes('StageCanvas.jsx [app-client] (ecmascript)"')) three.push(res.url());
  });
  await page.goto("/privacy");
  await idle(page);
  await page.waitForTimeout(SETTLE);
  await expect(stage(page)).toHaveCount(0);
  expect(three).toEqual([]);
  await expect(page.locator("html")).not.toHaveAttribute("data-frame-probe");
  expect(errors).toEqual([]);
});

// The frame probe times a scene running, never a page without one: a desktop
// visitor who lands on /services (no scene, so no stage and no verdict) still
// gets the arc on Home, with ?tier unset (the real path), and the Lens its
// viewfinder (DOM since round 2, Q5: it never has a scene of its own).
// Headless Chromium draws with SwiftShader, so the probe's verdict on Home
// may be "lite": the layout keeps the first decision either way.
test("/services then Home: the probe waits for a scene, and the layout is the desktop one", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "desktop layout");
  await page.addInitScript(() => {
    // The scenes live when the probe's verdict lands (before React renders
    // it: a "lite" verdict takes the scenes down again).
    new MutationObserver(() => {
      if (document.documentElement.dataset.frameProbe && window.__liveAtVerdict === undefined)
        window.__liveAtVerdict = document.querySelectorAll('[data-scene="live"]').length;
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ["data-frame-probe"] });
  });
  await page.goto("/services");
  await idle(page);
  await page.waitForTimeout(SETTLE);
  await expect(stage(page)).toHaveCount(0);
  await expect(page.locator("html")).not.toHaveAttribute("data-frame-probe");
  await page.evaluate(() => document.querySelector('header a[href="/"]').click());
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("#work")).toHaveAttribute("data-arc-mode", "arc", { timeout: 10_000 });
  await expect(page.locator("#lens")).toHaveAttribute("data-lens-mode", "viewfinder");
  // The stage comes with Home's scenes, and the probe runs once one has drawn.
  await expect(page.locator("html")).toHaveAttribute("data-frame-probe", /\d/, { timeout: 20_000 });
  expect(await page.evaluate(() => window.__liveAtVerdict)).toBeGreaterThan(0);
  await expect(page.locator("#lens [data-scene]")).toHaveCount(0);
  await page.waitForTimeout(1000);
  await expect(page.locator("#work")).toHaveAttribute("data-arc-mode", "arc");
  await expect(page.locator("#lens")).toHaveAttribute("data-lens-mode", "viewfinder");
});

// Final fix I1: once the hero exit has landed (About's card has the photo),
// the hero's 3D scene is behind it: it must not count as on screen, or the
// canvas redraws on every scroll step down the rest of Home. Counts WebGL draw
// calls while wheel-scrolling at the Lens and at the Timeline (no scene in
// view), and checks the draws still happen at the hero (and at the arc, on
// desktop).
test("no WebGL draws while scrolling past the landed hero (Lens, Timeline)", async ({ page }, info) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => {
    window.__draws = 0;
    for (const Ctx of [WebGL2RenderingContext, WebGLRenderingContext]) {
      for (const k of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced"]) {
        const f = Ctx.prototype[k];
        if (!f) continue;
        Ctx.prototype[k] = function (...a) {
          window.__draws++;
          return f.apply(this, a);
        };
      }
    }
  });
  await page.goto("/?tier=full");
  await idle(page);
  await expect(canvas(page)).toHaveCount(1, { timeout: 15_000 });
  await layoutSettled(page);
  await page.waitForTimeout(SETTLE);
  const draws = () => page.evaluate(() => window.__draws);
  // Wheels 20 ticks, counting the draws they cause.
  const wheelDraws = async () => {
    // The pointer's first move over the page draws once (R3F's hit test): not
    // what is measured here.
    await page.mouse.move(40, 400);
    await page.waitForTimeout(500);
    await page.evaluate(() => (window.__draws = 0));
    for (let i = 0; i < 20; i++) {
      await page.mouse.wheel(0, 40);
      await page.waitForTimeout(60);
    }
    await page.waitForTimeout(400);
    return draws();
  };
  // Jumps to the top of a section (instantly) and waits for the scroll to
  // rest there: Lenis may still be gliding to an earlier wheel's target.
  const jump = async (id) => {
    const top = () => page.evaluate((i) => (i ? Math.round(document.getElementById(i).getBoundingClientRect().top + window.scrollY) : 0), id);
    await page.waitForTimeout(1500);
    await page.evaluate((t) => window.scrollTo({ top: t, behavior: "instant" }), await top());
    await expect.poll(async () => Math.abs((await page.evaluate(() => window.scrollY)) - (await top())), { timeout: 5000 }).toBeLessThan(3);
    await page.waitForTimeout(1200);
  };
  // The Lens and the Timeline first (the hero's exit has landed by the jump).
  const quiet = {};
  for (const id of ["lens", "timeline"]) {
    await jump(id);
    quiet[id] = await wheelDraws();
  }
  // The hero: scrolling it redraws (the headset's draw-on follows the scroll).
  await jump(null);
  const atHero = await wheelDraws();
  expect(atHero, "draws at the hero").toBeGreaterThan(0);
  console.log(`[${info.project.name}] draws: hero ${atHero}, lens ${quiet.lens}, timeline ${quiet.timeline}`);
  expect(quiet.lens, "draws at #lens").toBe(0);
  expect(quiet.timeline, "draws at #timeline").toBe(0);
  if (info.project.name === "desktop") {
    await jump("work");
    expect(await wheelDraws(), "draws at the arc").toBeGreaterThan(0);
  }
});
