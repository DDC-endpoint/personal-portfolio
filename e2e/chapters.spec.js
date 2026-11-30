import { test, expect } from "@playwright/test";
import { trackErrors } from "./helpers";

// Chapter colours (lib/chapters.js, components/ChapterBackdrop.jsx), on Home's
// real sections: Selected Work (#work) is navy, About (#about) and the Lens
// (#lens) are ivory (docs/v5/design.md section 5.2).
const URL = "/";
const NAVY = "rgb(11, 31, 58)";
const DEEP = "rgb(6, 20, 42)";
const IVORY = "rgb(246, 246, 241)";

const backdrop = (page) => page.locator(".chapter-backdrop");
const navy = (page) => page.locator("#work");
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
    const r = document.querySelector("#work").getBoundingClientRect();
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
  // not: the ivory sections and the nav.
  await expect(navy(page).locator("h2").first()).toHaveCSS("color", IVORY);
  await expect(page.locator("#about [data-handoff-target]")).toHaveCSS("color", IVORY);
  // (The footer card is the exception: navy on an ivory surround, whatever
  // the chapter. Task 7.)
  await expect(page.locator("footer")).toHaveCSS("background-color", IVORY);
  await expect(page.locator("footer [data-chapter-fixed=navy]")).toHaveCSS("background-color", NAVY);
  await expect.poll(() => red(page.locator("header a").first())).toBeGreaterThan(200);
  // The colours eased only while the chapter changed: at rest, a hover's
  // colour keeps its own timing.
  await expect(page.locator("html")).not.toHaveAttribute("data-chapter-switching", /.*/);
  const props = await navy(page).locator("h2").first().evaluate((el) => getComputedStyle(el).transitionProperty.split(", "));
  expect(props).not.toContain("color");
  // Back up: ivory again.
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.locator("html")).toHaveAttribute("data-chapter-now", "ivory");
  await expect(backdrop(page)).toHaveCSS("background-color", IVORY);
  await expect(navy(page).locator("h2").first()).toHaveCSS("color", NAVY);
  expect(errors).toEqual([]);
});

test("Home's chapters: Work, Skills, Timeline and Contact are navy; Hero, About and Lens are ivory", async ({ page }) => {
  await page.goto(URL);
  await settle(page);
  const tags = await page.locator("main > section[id]").evaluateAll((els) => els.map((el) => [el.id, el.dataset.chapter]));
  expect(tags).toEqual([
    ["top", "ivory"],
    ["about", "ivory"],
    ["work", "navy"],
    ["skills", "navy"],
    ["timeline", "navy"],
    ["lens", "ivory"],
    ["contact", "navy"],
  ]);
  for (const [id, want] of [["#about", "ivory"], ["#work", "navy"], ["#skills", "navy"], ["#timeline", "navy"], ["#lens", "ivory"], ["#contact", "navy"]]) {
    await page.evaluate((sel) => {
      const r = document.querySelector(sel).getBoundingClientRect();
      window.scrollTo(0, window.scrollY + r.top + r.height / 2 - window.innerHeight / 2);
    }, id);
    await expect(page.locator("html"), id).toHaveAttribute("data-chapter-now", want);
  }
});

test("a navy chapter's dark: styles follow the chapter, in the light theme", async ({ page }) => {
  await page.goto(URL);
  await settle(page);
  await page.evaluate(() => {
    const r = document.querySelector("#skills").getBoundingClientRect();
    window.scrollTo(0, window.scrollY + r.top + r.height / 2 - window.innerHeight / 2);
  });
  await expect(page.locator("html")).toHaveAttribute("data-chapter-now", "navy");
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  // The Skills terminal's panel has a lifted fill in dark.
  const panel = page.locator("#skills [class*='font-mono'][class*='rounded-lg']").first();
  await expect(panel).toHaveCSS("background-color", "rgb(17, 38, 70)");
  // The Contact card is the electric blue with ivory ink, as in the dark theme.
  await page.evaluate(() => {
    const r = document.querySelector("#contact").getBoundingClientRect();
    window.scrollTo(0, window.scrollY + r.top + r.height / 2 - window.innerHeight / 2);
  });
  await expect(page.locator("html")).toHaveAttribute("data-chapter-now", "navy");
  const card = page.locator("[data-contact-card]");
  await expect(card).toHaveCSS("background-color", "rgb(37, 99, 235)");
  await expect(card).toHaveCSS("color", IVORY);
  await expect(card.locator("a[href^='mailto:']").first()).toHaveCSS("background-color", IVORY);
});

test("in the dark theme a navy chapter is the deep ink", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("theme", "dark"));
  await page.goto(URL);
  await settle(page);
  await expect(backdrop(page)).toHaveCSS("background-color", NAVY);
  await toNavy(page);
  await expect(backdrop(page)).toHaveCSS("background-color", DEEP);
  await expect(navy(page).locator("h2").first()).toHaveCSS("color", IVORY);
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
    await expect(navy(page).locator("h2").first()).toHaveCSS("color", IVORY);
    await expect(page.locator("#about [data-handoff-target]")).toHaveCSS("color", NAVY);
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

// Samples the backdrop's colour (red channel) and data-live every frame for
// `ms`, from the next frame on. Resolves with the samples.
const sampleBackdrop = (page, ms) =>
  page.evaluate(
    (ms) =>
      new Promise((resolve) => {
        const bd = document.querySelector(".chapter-backdrop");
        const out = [];
        const t0 = performance.now();
        const tick = () => {
          out.push({ red: Number(getComputedStyle(bd).backgroundColor.match(/\d+/)[0]), live: "live" in bd.dataset, switching: "chapterSwitching" in document.documentElement.dataset });
          if (performance.now() - t0 < ms) requestAnimationFrame(tick);
          else resolve(out);
        };
        requestAnimationFrame(tick);
      }),
    ms
  );
const workMidScroll = (page, offset = 0) =>
  page.evaluate((offset) => {
    const r = document.querySelector("#work").getBoundingClientRect();
    return Math.round(scrollY + r.top + r.height / 2 - innerHeight / 2 + offset);
  }, offset);

// ChapterBackdrop's jump guard: a scroll jump of more than a screen and a half
// (a back navigation restoring its scroll after mount) lands the colour at
// once; a small step still eases.
test("an instant jump of more than 1.5 screens lands navy at once, with no easing", async ({ page }) => {
  await page.goto(URL);
  await settle(page);
  await expect(backdrop(page)).toHaveAttribute("data-live", "");
  const y = await workMidScroll(page);
  expect(y).toBeGreaterThan((await page.evaluate(() => innerHeight)) * 1.5);
  const sampling = sampleBackdrop(page, 900);
  await page.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), y);
  const frames = await sampling;
  await expect(page.locator("html")).toHaveAttribute("data-chapter-now", "navy");
  for (const f of frames) {
    expect([246, 11]).toContain(f.red); // ivory or navy, never between
    expect(f.switching).toBe(false);
  }
  expect(frames.at(-1).red).toBe(11);
  await expect(backdrop(page)).toHaveAttribute("data-live", ""); // re-armed for the next change
});

test("a small scroll step across a chapter edge still eases", async ({ page }) => {
  await page.goto(URL);
  await settle(page);
  // Just before #contact: its top 60px below the middle of the viewport.
  const edge = await page.evaluate(() => {
    const r = document.querySelector("#contact").getBoundingClientRect();
    return Math.round(scrollY + r.top - innerHeight / 2 - 60);
  });
  await page.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), edge);
  await expect(page.locator("html")).toHaveAttribute("data-chapter-now", "ivory");
  await page.waitForTimeout(1000);
  await expect(backdrop(page)).toHaveAttribute("data-live", "");
  const sampling = sampleBackdrop(page, 1000);
  await page.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), edge + 120);
  const frames = await sampling;
  await expect(page.locator("html")).toHaveAttribute("data-chapter-now", "navy");
  expect(frames.some((f) => f.red > 20 && f.red < 240)).toBe(true); // passed through between
  expect(frames.some((f) => f.live)).toBe(true);
  await expect(backdrop(page)).toHaveCSS("background-color", NAVY);
});
