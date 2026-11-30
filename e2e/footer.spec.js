import { test, expect } from "@playwright/test";
import { SOCIALS, NAV_LINKS } from "../lib/site.js";

// V5 § 5.5: a navy card on an ivory surround, on every page.
const IVORY = "rgb(246, 246, 241)";
const NAVY = "rgb(11, 31, 58)";

for (const path of ["/", "/portfolio", "/services", "/privacy"]) {
  test(`${path}: the footer card has the pages, socials, email, Request CV and the version`, async ({ page }) => {
    await page.goto(path);
    const footer = page.locator("footer");
    await expect(footer).toHaveCSS("background-color", IVORY);
    const card = footer.locator('[data-chapter-fixed="navy"]');
    await expect(card).toHaveCount(1);
    await expect(card).toHaveCSS("background-color", NAVY);
    for (const l of NAV_LINKS) await expect(card.locator(`a[href="${l.href}"]`)).toHaveText(l.label);
    for (const s of SOCIALS) await expect(card.locator(`a[href="${s.href}"]`)).toHaveText(s.label);
    const mail = card.locator('a[href^="mailto:hello@damiandc.com"]');
    await expect(mail.filter({ hasText: "Request CV" })).toHaveCount(1);
    await expect(card.locator('a[href="mailto:hello@damiandc.com"]')).toHaveText("hello@damiandc.com");
    await expect(card).toContainText("v:05");
    await expect(card).toContainText("© 2026");
    await expect(card).toContainText("Damian De Cruz");
    // never counted as a chapter
    await expect(footer.locator('[data-chapter="navy"]')).toHaveCount(0);
  });
}

test("the card stays navy on an ivory surround while the page is in a navy chapter", async ({ page }) => {
  await page.goto("/");
  await page.locator('#work').scrollIntoViewIfNeeded();
  await page.locator('#work').evaluate((el) => el.scrollIntoView({ block: "center" }));
  await expect(page.locator("html")).toHaveAttribute("data-chapter-now", "navy");
  const footer = page.locator("footer");
  await expect(footer).toHaveCSS("background-color", IVORY);
  await expect(footer.locator("[data-chapter-fixed=navy]")).toHaveCSS("background-color", NAVY);
});

test("no JS: the wordmark and links are in the server HTML and visible", async ({ browser }) => {
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.goto("/services");
  await expect(page.locator("footer").getByText("Damian De Cruz").first()).toBeVisible();
  await expect(page.locator("footer a[href='/privacy']")).toBeVisible();
  await ctx.close();
});

// The wordmark rises from behind its mask once the footer is in view (and the
// curtain has cleared): its box ends up inside the mask box.
const wordmark = (page) => page.locator("footer [data-shown]");
async function insideMask(page) {
  return wordmark(page).evaluate((el) => {
    const w = el.getBoundingClientRect();
    const m = el.parentElement.getBoundingClientRect();
    return w.top >= m.top - 1 && w.bottom <= m.bottom + 1 && w.height > 0;
  });
}

test("with JS the wordmark rises into its mask when the footer scrolls into view", async ({ page }) => {
  await page.goto("/services");
  // It starts hidden below its mask, until the footer is in view.
  await expect(wordmark(page)).toHaveAttribute("data-shown", "false");
  await expect.poll(() => insideMask(page)).toBe(false);
  await page.locator("footer").evaluate((el) => el.scrollIntoView({ block: "end" }));
  await expect(wordmark(page)).toHaveAttribute("data-shown", "true", { timeout: 10_000 });
  await expect.poll(() => insideMask(page)).toBe(true);
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });
  test("the wordmark is in place without scrolling", async ({ page }) => {
    await page.goto("/services");
    await expect.poll(() => insideMask(page)).toBe(true);
  });
});
