import { test, expect } from "@playwright/test";
import { trackErrors } from "./helpers";

// The theme switch floods the new theme out of the toggle through an ink-blot
// mask (ThemeToggle + globals.css html.ink-switch). Reduced motion keeps the
// plain cross-fade.

const NEW_ROOT = "::view-transition-new(root)";
// From md the toggle is in the bar (revisions R1); on phones it's in the
// menu, which this opens first if it's closed.
const TOGGLE = /Switch to (dark|light) mode/;
async function toggle(page) {
  const inBar = page.locator("header").getByRole("button", { name: TOGGLE });
  if (await inBar.isVisible()) return inBar;
  // next dev's badge (bottom right) can sit over the menu's toggle; it isn't the site.
  await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
  const button = page.locator('header button[aria-controls="site-menu"]');
  if ((await button.getAttribute("aria-expanded")) !== "true") await button.click();
  return page.locator("#site-menu").getByRole("button", { name: TOGGLE });
}
const settle = (page) =>
  page.waitForFunction(() => document.querySelector("[data-curtain]")?.dataset.curtain === "idle", null, { timeout: 60_000 });

test("the toggle floods the new theme in from the button, then cleans up", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/");
  await settle(page);

  await (await toggle(page)).click();
  await page.waitForFunction((p) => document.getAnimations().some((a) => a.effect?.pseudoElement === p), NEW_ROOT);
  const ink = await page.evaluate((p) => {
    const a = document.getAnimations().find((a) => a.effect?.pseudoElement === p);
    const kf = a.effect.getKeyframes();
    const btn = [...document.querySelectorAll("button")].find((b) => /Switch to/.test(b.getAttribute("aria-label")) && b.getClientRects().length);
    const r = btn.getBoundingClientRect();
    return { from: kf[0].maskPosition, size: kf[0].maskSize, cx: r.left + r.width / 2, cy: r.top + r.height / 2, cls: document.documentElement.className };
  }, NEW_ROOT);
  expect(ink.size).toBe("0px 0px");
  const [x, y] = ink.from.split(" ").map(parseFloat);
  expect(Math.abs(x - ink.cx)).toBeLessThan(1);
  expect(Math.abs(y - ink.cy)).toBeLessThan(1);
  expect(ink.cls).toContain("ink-switch");

  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  await expect(page.locator("html")).not.toHaveClass(/ink-switch/, { timeout: 4000 });
  expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("dark");

  await (await toggle(page)).click();
  await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
  await expect(page.locator("html")).not.toHaveClass(/ink-switch/, { timeout: 4000 });
  expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("light");
  expect(errors).toEqual([]);
});

// Q8: the flood's moving edge carries CRT scanlines and a thin red/blue split
// for about 0.6s (an `.ink-edge` layer captured as its own view-transition
// group above the root), then everything is removed.
test("the flood's edge carries the scanline and split layer for about 0.6s, then is cleaned up", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/");
  await settle(page);

  await (await toggle(page)).click();
  await page.waitForFunction(() => document.querySelector(".ink-edge") && document.getAnimations().some((a) => a.effect?.target?.closest?.(".ink-edge")));
  const edge = await page.evaluate(() => {
    const el = document.querySelector(".ink-edge");
    const anims = document.getAnimations().filter((a) => el.contains(a.effect?.target) || a.effect?.target === el);
    const fade = anims.find((a) => a.effect.getKeyframes().some((k) => "opacity" in k));
    const rings = [...el.querySelectorAll(".ink-edge-ring")];
    return {
      fadeMs: fade?.effect.getTiming().duration,
      states: anims.map((a) => a.playState),
      rings: rings.length,
      red: getComputedStyle(el).getPropertyValue("--splash-red").trim(),
      mask: getComputedStyle(el).maskImage,
      group: getComputedStyle(el).viewTransitionName,
    };
  });
  expect(edge.fadeMs).toBeGreaterThanOrEqual(500);
  expect(edge.fadeMs).toBeLessThanOrEqual(700);
  expect(edge.states).toContain("running");
  expect(edge.rings).toBe(2);
  expect(edge.red).toMatch(/^#[0-9a-f]{6}$/i);
  expect(edge.mask).toContain("gradient");
  expect(edge.group).toBe("ink-edge");
  // The band rides the flood's edge in every frame: the electric ring's outer
  // blot is the flood's own size, its inner one a fixed band smaller, and the
  // red ring runs a little ahead.
  const ride = await page.evaluate((p) => {
    const kf = (a) => a.effect.getKeyframes();
    const flood = kf(document.getAnimations().find((a) => a.effect?.pseudoElement === p));
    const ring = (c) => kf(document.getAnimations().find((a) => a.effect?.target?.classList?.contains(`ink-edge-${c}`)));
    const sizes = (k) => k.maskSize.split(",").map((s) => parseFloat(s));
    return [10, 30, 50].map((i) => ({ flood: parseFloat(flood[i].maskSize), blue: sizes(ring("blue")[i]), red: sizes(ring("red")[i]) }));
  }, NEW_ROOT);
  for (const f of ride) {
    expect(Math.abs(f.blue[0] - f.flood)).toBeLessThan(0.5);
    expect(f.blue[0] - f.blue[1]).toBeGreaterThan(40);
    expect(f.red[0]).toBeGreaterThan(f.blue[0]);
  }

  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  await expect(page.locator("html")).not.toHaveClass(/ink-switch/, { timeout: 4000 });
  expect(await page.locator(".ink-edge").count()).toBe(0);
  const left = await page.evaluate(() => document.getAnimations().filter((a) => /ink-edge/.test(a.effect?.pseudoElement || "")).length);
  expect(left).toBe(0);
  expect(await page.evaluate(() => document.documentElement.className)).not.toContain("ink-");
  expect(errors).toEqual([]);
});

// No layout shift: the flood shows the new theme's snapshot beside the old
// one, so any box that differs between themes steps along the wave's edge.
// The Terminal's dark-only border once moved everything below it by 2px.
test("switching theme moves no element", async ({ page }) => {
  await page.goto("/");
  await settle(page);
  const boxes = () =>
    page.evaluate(() =>
      [...document.querySelectorAll("main, footer, [data-terminal], main section, h2")].map((el) => {
        const r = el.getBoundingClientRect();
        return [r.x, r.y + scrollY, r.width, r.height].map((v) => Math.round(v * 10) / 10);
      })
    );
  const light = await boxes();
  await page.evaluate(() => document.documentElement.classList.add("ink-switch", "dark"));
  const dark = await boxes();
  expect(dark).toEqual(light);
});

test("a quick double click keeps ink-switch until the second flood finishes, then cleans everything up", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/");
  await settle(page);

  // Wrap startViewTransition so each transition's `finished` is a promise the
  // test resolves by hand; ready and updateCallbackDone stay the real ones.
  await page.evaluate(() => {
    const real = document.startViewTransition.bind(document);
    window.__finish = [];
    document.startViewTransition = (cb) => {
      const t = real(cb);
      let resolve;
      const finished = new Promise((r) => (resolve = r));
      window.__finish.push(resolve);
      return { ready: t.ready, updateCallbackDone: t.updateCallbackDone, finished, skipTransition: () => t.skipTransition() };
    };
  });

  const btn = await toggle(page);
  await btn.click();
  await page.waitForFunction(() => window.__finish.length === 1 && document.querySelector(".ink-edge"));
  await btn.click();
  await page.waitForFunction(() => window.__finish.length === 2);
  await expect(page.locator("html")).not.toHaveClass(/dark/);

  // The first transition finishing must not strip the class from the second flood.
  await page.evaluate(() => window.__finish[0]());
  await page.waitForTimeout(150);
  await expect(page.locator("html")).toHaveClass(/ink-switch/);

  // Only the latest transition's end clears it.
  await page.evaluate(() => window.__finish[1]());
  await expect(page.locator("html")).not.toHaveClass(/ink-switch/);
  expect(await page.locator(".ink-edge").count()).toBe(0);
  expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("light");
  expect(errors).toEqual([]);
});

test("reduced motion switches without the flood", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.waitForTimeout(1500);
  await (await toggle(page)).click();
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  const vt = await page.evaluate((p) => document.getAnimations().some((a) => a.effect?.pseudoElement === p), NEW_ROOT);
  expect(vt).toBe(false);
  expect(await page.locator(".ink-edge").count()).toBe(0);
  await expect(page.locator("html")).not.toHaveClass(/ink-switch/);
});
