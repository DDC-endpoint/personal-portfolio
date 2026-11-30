import { test, expect } from "@playwright/test";
import { trackErrors } from "./helpers";

// Chapter colours (lib/chapters.js, components/ChapterBackdrop.jsx). Probed on
// a temporary pair of sections on /privacy until Task 16 gives Home its real
// chapters (move this there then).
const URL = "/privacy";
const NAVY = "rgb(11, 31, 58)";
const DEEP = "rgb(6, 20, 42)";
const IVORY = "rgb(246, 246, 241)";

const backdrop = (page) => page.locator(".chapter-backdrop");
const navy = (page) => page.getByTestId("chapter-navy");
const settle = (page) => expect(page.locator("[data-curtain]")).toHaveAttribute("data-curtain", "idle", { timeout: 20_000 });
// The toggle is in the menu (V5, Task 6): opens it first if it's closed.
async function toggle(page) {
  const button = page.locator('header button[aria-controls="site-menu"]');
  if ((await button.getAttribute("aria-expanded")) !== "true") await button.click();
  return page.locator("#site-menu").getByRole("button", { name: /Switch to (dark|light) mode/ });
}
// The red channel of an element's computed colour (or background).
const red = (loc, prop = "color") => loc.evaluate((el, prop) => Number(getComputedStyle(el)[prop].match(/\d+/)[0]), prop);

// Puts the middle of the navy section at the middle of the viewport.
async function toNavy(page) {
  await page.evaluate(() => {
    const r = document.querySelector('[data-testid="chapter-navy"]').getBoundingClientRect();
    window.scrollTo(0, window.scrollY + r.top + r.height / 2 - window.innerHeight / 2);
  });
  await expect(page.locator("html")).toHaveAttribute("data-chapter-now", "navy");
}

test("the page starts ivory, and the backdrop shows through the body", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto(URL);
  await settle(page);
  await expect(page.locator("html")).toHaveAttribute("data-chapter-now", "ivory");
  await expect(backdrop(page)).toHaveCSS("background-color", IVORY);
  await expect(page.locator("body")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  expect(errors).toEqual([]);
});

test("scrolling a navy section to mid-viewport turns the page navy", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto(URL);
  await settle(page);
  await toNavy(page);
  await expect(backdrop(page)).toHaveCSS("background-color", NAVY);
  // Its text turns with it, and so does all the page's content, tagged or
  // not: the untagged section above, the privacy copy and the nav.
  await expect(navy(page).locator("h2")).toHaveCSS("color", IVORY);
  await expect(page.getByTestId("chapter-ivory").locator("h2")).toHaveCSS("color", IVORY);
  await expect(page.locator("main h2").first()).toHaveCSS("color", IVORY);
  // (The footer card is the exception: navy on an ivory surround, whatever
  // the chapter. Task 7.)
  await expect(page.locator("footer")).toHaveCSS("background-color", IVORY);
  await expect(page.locator("footer [data-chapter-fixed=navy]")).toHaveCSS("background-color", NAVY);
  await expect.poll(() => red(page.locator("header a").first())).toBeGreaterThan(200);
  // The colours eased only while the chapter changed: at rest, a hover's
  // colour keeps its own timing.
  await expect(page.locator("html")).not.toHaveAttribute("data-chapter-switching", /.*/);
  const props = await navy(page).locator("h2").evaluate((el) => getComputedStyle(el).transitionProperty.split(", "));
  expect(props).not.toContain("color");
  // Back up: ivory again.
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.locator("html")).toHaveAttribute("data-chapter-now", "ivory");
  await expect(backdrop(page)).toHaveCSS("background-color", IVORY);
  await expect(navy(page).locator("h2")).toHaveCSS("color", NAVY);
  expect(errors).toEqual([]);
});

test("in the dark theme a navy chapter is the deep ink", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("theme", "dark"));
  await page.goto(URL);
  await settle(page);
  await expect(backdrop(page)).toHaveCSS("background-color", NAVY);
  await toNavy(page);
  await expect(backdrop(page)).toHaveCSS("background-color", DEEP);
  await expect(navy(page).locator("h2")).toHaveCSS("color", IVORY);
});

// Toggles the theme and samples the backdrop from the moment html.dark flips:
// that frame and the next five. Returns the samples.
async function toggleAndSample(page, toDark) {
  await page.evaluate((toDark) => {
    window.__bd = [];
    const bd = document.querySelector(".chapter-backdrop");
    const sample = () => window.__bd.push(getComputedStyle(bd).backgroundColor);
    const mo = new MutationObserver(() => {
      if (document.documentElement.classList.contains("dark") !== toDark) return;
      mo.disconnect();
      sample();
      let n = 0;
      const tick = () => {
        sample();
        if (++n < 5) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  }, toDark);
  await (await toggle(page)).click();
  await expect.poll(() => page.evaluate(() => window.__bd.length)).toBe(6);
  return page.evaluate(() => window.__bd);
}

test("toggling the theme in a navy chapter goes straight to the other navy, both ways", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto(URL);
  await settle(page);
  await toNavy(page);
  await expect(backdrop(page)).toHaveCSS("background-color", NAVY);

  // Light → dark: navy → deep, never through ivory.
  for (const f of await toggleAndSample(page, true)) expect(Number(f.match(/\d+/)[0])).toBeLessThanOrEqual(100);
  await expect(backdrop(page)).toHaveCSS("background-color", DEEP);
  await expect(page.locator("html")).not.toHaveClass(/ink-switch/, { timeout: 4000 });

  // Dark → light: deep → navy, never through ivory.
  for (const f of await toggleAndSample(page, false)) expect(Number(f.match(/\d+/)[0])).toBeLessThanOrEqual(100);
  await expect(backdrop(page)).toHaveCSS("background-color", NAVY);
  await expect(page.locator("html")).not.toHaveClass(/ink-switch/, { timeout: 4000 });
  expect(errors).toEqual([]);
});

test("a reload mid-chapter starts on navy, with no ivory veil", async ({ page }) => {
  await page.goto(URL);
  await settle(page);
  await toNavy(page);
  await page.waitForTimeout(800);
  // Every frame from the one where the backdrop takes over.
  await page.addInitScript(() => {
    window.__f = [];
    const t0 = performance.now();
    const tick = () => {
      const bd = document.querySelector(".chapter-backdrop");
      if (bd && document.documentElement.dataset.chapterNow) {
        window.__f.push([getComputedStyle(bd).backgroundColor, getComputedStyle(document.body).backgroundColor, document.documentElement.dataset.chapterNow]);
      }
      if (performance.now() - t0 < 2500) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.reload();
  await page.waitForTimeout(3000);
  const frames = await page.evaluate(() => window.__f);
  expect(frames.length).toBeGreaterThan(10);
  for (const [bd, body, now] of frames) {
    expect(now).toBe("navy");
    expect(bd).toBe(NAVY);
    expect(body).toBe("rgba(0, 0, 0, 0)");
  }
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("native scroll drives it, and the colour lands without easing", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto(URL);
    await expect(page.locator("html")).toHaveAttribute("data-chapter-now", "ivory");
    await toNavy(page);
    // No easing: the colour is there by the next frame.
    const bg = await page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => r(getComputedStyle(document.querySelector(".chapter-backdrop")).backgroundColor)))
    );
    expect(bg).toBe(NAVY);
    await expect(backdrop(page)).not.toHaveAttribute("data-live", "");
    expect(errors).toEqual([]);
  });
});

test.describe("no JS", () => {
  test.use({ javaScriptEnabled: false });

  test("a navy section paints itself navy and its text reads", async ({ page }) => {
    await page.goto(URL);
    await expect(page.locator("html")).not.toHaveAttribute("data-chapter-now", /.*/);
    await expect(navy(page)).toHaveCSS("background-color", NAVY);
    await expect(navy(page).locator("h2")).toHaveCSS("color", IVORY);
    await expect(page.getByTestId("chapter-ivory").locator("h2")).toHaveCSS("color", NAVY);
    await expect(page.locator("footer [data-chapter-fixed=navy] .text-ink").first()).toHaveCSS("color", IVORY);
    await expect(page.locator("body")).toHaveCSS("background-color", IVORY);
  });
});

test("a page without chapters is untouched", async ({ page }) => {
  await page.goto("/services");
  await settle(page);
  await expect(page.locator("html")).not.toHaveAttribute("data-chapter-now", /.*/);
  await expect(page.locator(".chapter-backdrop")).toHaveCount(0);
  await expect(page.locator("body")).toHaveCSS("background-color", IVORY);
});
