import { test, expect } from "@playwright/test";
import { layoutSettled } from "./helpers";

// One theme (docs/v5/revisions-2026-12-01.md § 1): the page follows the
// light/dark toggle only. The ivory <-> navy chapters that used to switch
// while scrolling are gone, so the background never changes on the way down.
const IVORY = "rgb(246, 246, 241)";
const DARK = "rgb(6, 20, 42)";

const settle = (page) => expect(page.locator("[data-curtain]")).toHaveAttribute("data-curtain", "idle", { timeout: 20_000 });
// What paints the page: body and the canvas (html).
const paint = (page) =>
  page.evaluate(() => ({
    body: getComputedStyle(document.body).backgroundColor,
    html: getComputedStyle(document.documentElement).backgroundColor,
  }));

for (const theme of ["light", "dark"]) {
  test(`Home: the background never changes while scrolling (${theme})`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
    await page.goto("/");
    await settle(page);
    await layoutSettled(page);
    await expect(page.locator("html")).toHaveClass(theme === "dark" ? /dark/ : /^((?!dark).)*$/);
    const want = theme === "dark" ? DARK : IVORY;
    const height = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    const seen = new Set();
    for (const f of [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]) {
      await page.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), Math.round(height * f));
      await page.waitForTimeout(350);
      const p = await paint(page);
      seen.add(p.body);
      expect(p.body, `at ${f}`).toBe(want);
    }
    expect([...seen]).toEqual([want]);
    // Nothing of the chapter machinery is left.
    await expect(page.locator(".chapter-backdrop")).toHaveCount(0);
    await expect(page.locator("[data-chapter], [data-chapter-fixed]")).toHaveCount(0);
    await expect(page.locator("html")).not.toHaveAttribute("data-chapter-now", /.*/);
  });
}

test("the dark theme's background is #06142A on every page, and raised surfaces are lighter", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("theme", "dark"));
  for (const path of ["/", "/portfolio", "/services", "/privacy", "/work/aloys-travels"]) {
    await page.goto(path);
    await expect(page.locator("body"), path).toHaveCSS("background-color", DARK);
    await expect(page.locator("[data-chapter], [data-chapter-fixed]"), path).toHaveCount(0);
  }
  const paper = await page.evaluate(() => {
    const el = document.createElement("div");
    el.className = "bg-paper";
    document.body.append(el);
    const c = getComputedStyle(el).backgroundColor.match(/\d+/g).map(Number);
    el.remove();
    return c;
  });
  // One step lighter than #06142A, still navy.
  expect(paper[2]).toBeGreaterThan(42);
  expect(paper[2]).toBeLessThan(90);
});

test("the light theme is still ivory on every page", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("theme", "light"));
  for (const path of ["/", "/portfolio", "/services", "/privacy"]) {
    await page.goto(path);
    await expect(page.locator("body"), path).toHaveCSS("background-color", IVORY);
  }
});
