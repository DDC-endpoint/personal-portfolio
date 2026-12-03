import { test, expect } from "@playwright/test";
import { SOCIALS, NAV_LINKS, WHATSAPP_LINK } from "../lib/site.js";

// V5 § 5.5 (revised 2026-12-01): a rounded card on a page-coloured surround,
// on every page. It follows the light/dark toggle like the rest of the page,
// and carries the contact links: the email and WhatsApp beside it. It is the
// target of every "Let's talk".
const IVORY = "rgb(246, 246, 241)";
const DARK = "rgb(6, 20, 42)";

for (const path of ["/", "/portfolio", "/services", "/privacy"]) {
  test(`${path}: the footer card has the pages, socials, email, WhatsApp, Request CV and the version`, async ({ page }) => {
    await page.goto(path);
    const footer = page.locator("footer");
    await expect(footer).toHaveAttribute("id", "footer");
    await expect(footer).toHaveCSS("background-color", IVORY);
    const card = footer.locator("[data-footer-card]");
    await expect(card).toHaveCount(1);
    for (const l of NAV_LINKS) await expect(card.locator(`a[href="${l.href}"]`)).toHaveText(l.label);
    for (const s of SOCIALS) await expect(card.locator(`a[href="${s.href}"]`)).toContainText(s.label);
    const mail = card.locator('a[href^="mailto:hello@damiandc.com"]');
    await expect(mail.filter({ hasText: "Request CV" })).toHaveCount(1);
    await expect(card.locator('a[href="mailto:hello@damiandc.com"]')).toHaveText("hello@damiandc.com");
    const wa = card.locator('a[href^="https://wa.me"]');
    await expect(wa).toHaveCount(1);
    await expect(wa).toHaveAttribute("href", WHATSAPP_LINK);
    await expect(wa).toHaveAttribute("target", "_blank");
    await expect(wa).toContainText(/whatsapp/i);
    await expect(card).toContainText("v:05");
    await expect(card).toContainText("© 2026");
    await expect(card).toContainText("Damian De Cruz");
  });
}

test("the footer follows the theme: the card is not navy in light, and the page's dark in dark", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("theme", "light"));
  await page.goto("/privacy");
  const card = page.locator("footer [data-footer-card]");
  const light = await card.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(light).not.toBe("rgb(11, 31, 58)");
  await expect(card.locator("a", { hasText: "Privacy" })).toHaveCSS("color", "rgb(11, 31, 58)");
  await page.evaluate(() => document.documentElement.classList.add("dark"));
  await expect(page.locator("footer")).toHaveCSS("background-color", DARK);
  const dark = await card.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(dark).not.toBe(DARK);
  expect(dark).not.toBe(light);
  await expect(card.locator("a", { hasText: "Privacy" })).toHaveCSS("color", IVORY);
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

// Q7: the socials are pills with a monochrome logo and the network's name,
// distinct from the plain mono nav links (their own border box).
for (const path of ["/", "/services"]) {
  test(`${path}: each footer social is a bordered pill with an svg logo and its name`, async ({ page }) => {
    await page.goto(path);
    const card = page.locator("footer [data-footer-card]");
    const navLink = card.locator("nav a").first();
    const navBorder = await navLink.evaluate((el) => getComputedStyle(el).borderTopWidth);
    expect(navBorder).toBe("0px");
    for (const s of SOCIALS) {
      const a = card.locator(`a[href="${s.href}"]`);
      await expect(a).toHaveCount(1);
      await expect(a).toHaveAccessibleName(new RegExp(`^${s.label}`));
      await expect(a).toHaveAttribute("target", "_blank");
      await expect(a).toHaveAttribute("rel", /noopener/);
      const svg = a.locator("svg");
      await expect(svg).toHaveCount(1);
      await expect(svg).toHaveAttribute("aria-hidden", "true");
      // monochrome: the mark paints with the pill's own text colour (fill or stroke)
      const paint = await svg.evaluate((el) => {
        const c = getComputedStyle(el);
        return { fill: c.fill, stroke: c.stroke, color: getComputedStyle(el.parentElement).color };
      });
      expect([paint.fill, paint.stroke]).toContain(paint.color);
      const css = await a.evaluate((el) => {
        const c = getComputedStyle(el);
        return { w: c.borderTopWidth, r: parseFloat(c.borderTopLeftRadius) };
      });
      expect(css.w).toBe("1px");
      expect(css.r).toBeGreaterThan(10);
      const box = await a.boundingBox();
      expect(box.height).toBeGreaterThanOrEqual(36);
    }
  });
}
