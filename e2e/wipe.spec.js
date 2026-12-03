import { test, expect } from "@playwright/test";
import { blockCurtain, trackErrors } from "./helpers";

// WipeLines (components/WipeLines.jsx), probed on /privacy's h1. Serif text
// wipes: the letters appear as the block passes, with no glyph noise.
const TEXT = "Privacy";
const heading = (page) => page.locator("main h1");
const blocks = (page) => page.locator("main h1 [data-wipe-block]");
// What's on screen: everything but the sr-only copy is aria-hidden.
const visual = (page) => page.locator('main h1 > [aria-hidden="true"]');
const shown = (page) => visual(page).evaluate((el) => el.textContent);
const idle = (page) => expect(page.locator("[data-curtain]")).toHaveAttribute("data-curtain", "idle", { timeout: 9000 });

// Records every frame of the h1 until it's done: the frame's time, its
// data-wipe, its text, whether a block is showing, and where the curtain was.
async function recordWipe(page) {
  await page.addInitScript(() => {
    window.__wipe = [];
    const snap = (at) => {
      const h = document.querySelector("main h1[data-wipe]");
      if (!h) return requestAnimationFrame(snap);
      const block = [...h.querySelectorAll("[data-wipe-block]")].some((b) => b.style.visibility === "visible");
      window.__wipe.push({
        at,
        state: h.dataset.wipe,
        text: [...h.querySelectorAll("[data-overlay]")].map((o) => o.textContent).join("\n"),
        block,
        curtain: document.querySelector("[data-curtain]")?.dataset.curtain ?? "gone",
      });
      if (h.dataset.wipe !== "done") requestAnimationFrame(snap);
    };
    requestAnimationFrame(snap);
  });
}

test("the server HTML has the full heading text, hidden only under js:", async ({ page }) => {
  const html = await (await page.request.get("/privacy")).text();
  const h1 = html.match(/<h1([^>]*)>([\s\S]*?)<\/h1>/);
  expect(h1[1]).toContain('data-wipe="idle"');
  const sr = `<span class="sr-only">${TEXT}</span>`;
  expect(h1[2].startsWith(sr)).toBe(true);
  const rest = h1[2].slice(sr.length);
  expect(rest).toMatch(/^<span aria-hidden="true"/);
  expect(rest).toContain("js:motion-safe:invisible");
  expect(rest.replace(/<[^>]+>/g, "")).toBe(TEXT);
});

test("screen readers get the real text while the heading waits", async ({ page }) => {
  // Hydration held: the page stays the server HTML, visual layer hidden.
  await blockCurtain(page);
  await page.goto("/privacy");
  const h1 = heading(page);
  await expect(h1).toHaveAttribute("data-wipe", "idle");
  await expect(visual(page)).toBeHidden();
  await expect(h1).toHaveAccessibleName(TEXT);
  await expect(page.getByRole("heading", { level: 1, name: TEXT, exact: true })).toHaveCount(1);
});

test("plays after the curtain clears and ends on the real text", async ({ page }) => {
  const errors = trackErrors(page);
  await recordWipe(page);
  await page.goto("/privacy");
  await idle(page);
  const h1 = heading(page);
  await h1.scrollIntoViewIfNeeded();
  await expect(h1).toHaveAttribute("data-wipe", "done", { timeout: 3000 });
  expect(await shown(page)).toBe(TEXT);
  await expect(h1).toHaveAccessibleName(TEXT);
  await expect(page.getByRole("heading", { level: 1, name: TEXT, exact: true })).toBeVisible();
  await expect(blocks(page)).toHaveCount(0);

  const frames = await page.evaluate(() => window.__wipe);
  const running = frames.filter((f) => f.state === "running");
  expect(running.length).toBeGreaterThan(0);
  // Never under the first-load curtain.
  for (const f of running) expect(f.curtain).not.toMatch(/^(intro|covered)$/);
  // Mid-wipe: the block rides the line, and every frame's text is a prefix of
  // the real heading: no glyph noise, ever, in serif text.
  expect(running.some((f) => f.block)).toBe(true);
  expect(running.some((f) => f.text.length > 0 && f.text.length < TEXT.length)).toBe(true);
  for (const f of running) expect(TEXT.startsWith(f.text), `noise in the wipe: "${f.text}"`).toBe(true);
  // Done when the block leaves the line (lib/wipe.js: endMs, no resolve tail):
  // one line of 7 characters crosses in 7 × 22 = 154 ms. The tolerance is
  // one frame's quantisation, downward only.
  const done = frames.find((f) => f.state === "done");
  expect(done.at - running[0].at).toBeGreaterThanOrEqual(7 * 22 - 17);
  expect(errors).toEqual([]);
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("the text simply shows: done at once, no block", async ({ page }) => {
    const errors = trackErrors(page);
    await recordWipe(page);
    await page.goto("/privacy");
    const h1 = heading(page);
    await expect(h1).toHaveAttribute("data-wipe", "done", { timeout: 1000 });
    await expect(h1).toBeVisible();
    expect(await shown(page)).toBe(TEXT);
    await expect(h1).toHaveAccessibleName(TEXT);
    await expect(blocks(page)).toHaveCount(0);
    const frames = await page.evaluate(() => window.__wipe);
    expect(frames.some((f) => f.state === "running")).toBe(false);
    expect(errors).toEqual([]);
  });
});

test.describe("no JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the heading is visible", async ({ page }) => {
    await page.goto("/privacy");
    await expect(visual(page)).toBeVisible();
    expect(await shown(page)).toBe(TEXT);
  });
});
