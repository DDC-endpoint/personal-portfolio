import { test, expect } from "@playwright/test";
import { trackErrors } from "./helpers";

// WipeLines (components/WipeLines.jsx), probed on /privacy's h1 until
// Task 27 converts the rest of the page.
const TEXT = "Privacy";
const heading = (page) => page.locator("main h1");
const blocks = (page) => page.locator("main h1 [data-wipe-block]");
const idle = (page) => expect(page.locator("[data-curtain]")).toHaveAttribute("data-curtain", "idle", { timeout: 9000 });

// Records every frame of the h1 while it isn't done: its data-wipe, its text,
// whether a block is showing, and where the curtain was at that moment.
async function recordWipe(page) {
  await page.addInitScript(() => {
    window.__wipe = [];
    const snap = () => {
      const h = document.querySelector("main h1[data-wipe]");
      if (!h) return requestAnimationFrame(snap);
      const block = [...h.querySelectorAll("[data-wipe-block]")].some((b) => b.style.visibility === "visible");
      window.__wipe.push({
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
  expect(h1[1]).toContain(`aria-label="${TEXT}"`);
  expect(h1[2].replace(/<[^>]+>/g, "")).toBe(TEXT);
});

test("plays after the curtain clears and ends on the real text", async ({ page }) => {
  const errors = trackErrors(page);
  await recordWipe(page);
  await page.goto("/privacy");
  await idle(page);
  const h1 = heading(page);
  await h1.scrollIntoViewIfNeeded();
  await expect(h1).toHaveAttribute("data-wipe", "done", { timeout: 3000 });
  expect(await h1.evaluate((el) => el.textContent)).toBe(TEXT);
  await expect(page.getByRole("heading", { level: 1, name: TEXT })).toBeVisible();
  await expect(blocks(page)).toHaveCount(0);

  const frames = await page.evaluate(() => window.__wipe);
  const running = frames.filter((f) => f.state === "running");
  expect(running.length).toBeGreaterThan(0);
  // Never under the first-load curtain.
  for (const f of running) expect(f.curtain).not.toMatch(/^(intro|covered)$/);
  // Mid-wipe: the block rides the line and the letters behind it are noise.
  expect(running.some((f) => f.block)).toBe(true);
  expect(running.some((f) => f.text.length > 0 && f.text !== TEXT.slice(0, f.text.length))).toBe(true);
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
    expect(await h1.evaluate((el) => el.textContent)).toBe(TEXT);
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
    await expect(heading(page)).toBeVisible();
    await expect(heading(page)).toHaveText(TEXT);
  });
});
