import { test, expect } from "@playwright/test";
import snapshot from "../lib/contributions.json";

// § 03's GitHub contribution calendar (components/skills/Contributions.jsx).
const TOTAL = snapshot.counts.reduce((a, b) => a + b, 0).toLocaleString("en-US");
const DAYS = snapshot.counts.length;

const card = (page) => page.locator("[data-contrib]");
const toCard = (page) => card(page).evaluate((el) => el.scrollIntoView({ block: "center" }));
const shownTotal = (page) => page.locator("[data-contrib-total]").textContent();
const hydrated = (page) => page.waitForFunction(() => document.querySelector("[data-contrib-total]")?.textContent === "0");

test.describe("no JS", () => {
  test.use({ javaScriptEnabled: false });
  test("server HTML has the finished card", async ({ page }) => {
    await page.goto("/");
    const c = card(page);
    await expect(c).toContainText(`${TOTAL} contributions.`);
    await expect(c).toContainText("Longest streak");
    await expect(c).toContainText("Current streak");
    await expect(c).toContainText("Best day");
    await expect(c.locator("[data-day]")).toHaveCount(DAYS);
    await expect(c.locator("[data-day]").first()).toHaveCSS("opacity", "1");
    await expect(c.locator("[data-today]")).toHaveCount(1);
    await expect(c.getByRole("link", { name: /^contributions/ })).toHaveAttribute("href", "https://github.com/DDC-endpoint");
  });
});

test.describe("motion", () => {
  test("cells wait hidden, then reveal left to right as the total counts up", async ({ page }) => {
    await page.goto("/");
    await hydrated(page);
    await expect(card(page)).toHaveAttribute("data-shown", "false");
    // The wave runs per week column (the column carries the opacity).
    await expect(page.locator('[data-week="0"]')).toHaveCSS("opacity", "0");
    await toCard(page);
    await expect(card(page)).toHaveAttribute("data-shown", "true");
    // Mid-reveal the first week is further in than the last.
    await page.waitForTimeout(400);
    const [first, last] = await page.evaluate(() => { const w = document.querySelectorAll("[data-week]"); return [0, w.length - 1].map((i) => Number(getComputedStyle(w[i]).opacity)); });
    expect(first).toBeGreaterThan(last);
    await expect.poll(() => shownTotal(page), { timeout: 4000 }).toBe(TOTAL);
    await expect(page.locator("[data-week]").last()).toHaveCSS("opacity", "1");
    // The screen-reader copy always holds the total.
    await expect(card(page).locator(".sr-only").first()).toHaveText(TOTAL);
  });

  test("hovering a day shows its count and date", async ({ page, isMobile }) => {
    test.skip(isMobile, "hover only");
    await page.goto("/");
    await hydrated(page);
    await toCard(page);
    await expect.poll(() => shownTotal(page), { timeout: 4000 }).toBe(TOTAL);
    const best = snapshot.counts.indexOf(Math.max(...snapshot.counts));
    const tip = page.locator("[data-contrib-tip]");
    await page.locator(`[data-day="${best}"]`).hover();
    await expect(tip).toHaveCSS("opacity", "1");
    await expect(tip).toContainText(`${Math.max(...snapshot.counts)} contributions · `);
    await expect(tip).toContainText(/\w{3} \d{1,2} \w{3} \d{4}/);
    await page.mouse.move(5, 5);
    await expect(tip).toHaveCSS("opacity", "0");
  });

  test("the tooltip stays inside the card at the grid's corners", async ({ page, isMobile }) => {
    test.skip(isMobile, "hover only");
    for (const width of [1440, 800]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/");
      await hydrated(page);
      await toCard(page);
      await expect.poll(() => shownTotal(page), { timeout: 4000 }).toBe(TOTAL);
      const box = await card(page).boundingBox();
      const tip = page.locator("[data-contrib-tip] > div");
      // First and last week, top and bottom rows (the last week may be short).
      const lastWeekTop = DAYS - 1 - ((DAYS - 1) % 7);
      for (const day of [0, 6, lastWeekTop, DAYS - 1]) {
        await page.locator(`[data-day="${day}"]`).hover();
        await expect(page.locator("[data-contrib-tip]")).toHaveCSS("opacity", "1");
        const t = await tip.boundingBox();
        expect(t.x, `day ${day} at ${width}px: left edge`).toBeGreaterThanOrEqual(box.x);
        expect(t.x + t.width, `day ${day} at ${width}px: right edge`).toBeLessThanOrEqual(box.x + box.width);
        expect(t.y, `day ${day} at ${width}px: top edge`).toBeGreaterThanOrEqual(box.y);
        // It doesn't cover its own day.
        const c = await page.locator(`[data-day="${day}"]`).boundingBox();
        expect(t.y + t.height <= c.y || t.y >= c.y + c.height).toBe(true);
      }
    }
  });

  test("phones start the grid at the latest weeks", async ({ page, isMobile }) => {
    test.skip(!isMobile, "phones only");
    await page.goto("/");
    await hydrated(page);
    const { left, max } = await page.locator("[data-contrib-scroll]").evaluate((el) => ({ left: el.scrollLeft, max: el.scrollWidth - el.clientWidth }));
    expect(max).toBeGreaterThan(0);
    expect(left).toBeGreaterThanOrEqual(max - 1);
  });
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });
  test("the finished card: no reveal, the total at once", async ({ page }) => {
    await page.goto("/");
    await expect(card(page)).toHaveAttribute("data-shown", "true");
    expect(await shownTotal(page)).toBe(TOTAL);
    await expect(page.locator('[data-week="0"]')).toHaveCSS("opacity", "1");
    await expect(page.locator('[data-week="0"]')).toHaveCSS("scale", "none");
  });
});
