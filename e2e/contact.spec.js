import { test, expect } from "@playwright/test";
import { layoutSettled } from "./helpers";

const card = (page) => page.locator("[data-contact-card]");
const clip = (page) => card(page).evaluate((el) => getComputedStyle(el).clipPath);
const rightInset = async (page) => parseFloat((await clip(page)).match(/^inset\(\S+ (\S+)/)[1]);
// Computed style serialises the full clip in its shortest form.
const FULL = /^inset\(0px( 0px){0,3} round 8px\)$/;
const desktopOnly = (info) => test.skip(info.project.name !== "desktop", "desktop");

// Scrolls so the card's top sits at fraction f of the viewport height, once
// the pinned sections above have their final height.
async function cardTopAt(page, f) {
  await layoutSettled(page);
  await page.evaluate((ff) => {
    const r = document.querySelector("[data-contact-card]").getBoundingClientRect();
    window.scrollTo(0, r.top + window.scrollY - ff * innerHeight);
  }, f);
}

// The growth effect is live once it has written the first clip.
const grown = (page) => expect.poll(() => clip(page)).toMatch(/^inset/);

test("card grows with scroll and shrinks back", async ({ page }, info) => {
  desktopOnly(info);
  await page.goto("/");
  await cardTopAt(page, 0.9);
  await grown(page);
  await expect.poll(() => rightInset(page)).toBeGreaterThan(500);
  await cardTopAt(page, 0.2);
  await expect.poll(() => clip(page)).toMatch(FULL);
  await cardTopAt(page, 0.9);
  await expect.poll(() => rightInset(page)).toBeGreaterThan(500);
});

test("content and links", async ({ page }) => {
  await page.goto("/");
  const c = card(page);
  // The headline is a WipeLines: its real text is the sr-only copy.
  await expect(c.locator("h2 > .sr-only")).toHaveText("Got something in mind?");
  await expect(c.getByRole("link", { name: /hello@damiandc\.com/ })).toHaveAttribute("href", /^mailto:hello@damiandc\.com/);
  await expect(c.getByRole("link", { name: /WhatsApp/ })).toHaveAttribute("href", /^https:\/\/wa\.me\//);
  await expect(c.locator("[data-social]")).toHaveCount(4);
  await expect(c.locator("[data-availability]")).toHaveText("Available · 2026");
});

test("clock shows Colombo time", async ({ page }) => {
  await page.goto("/");
  await expect(card(page).locator("[data-clock]")).toHaveText(/^Colombo · \d{2}:\d{2}$/, { timeout: 2000 });
});

test("focus opens the card", async ({ page }, info) => {
  desktopOnly(info);
  await page.goto("/");
  await cardTopAt(page, 0.9);
  await grown(page);
  await expect.poll(() => rightInset(page)).toBeGreaterThan(500);
  const email = card(page).getByRole("link", { name: /hello@damiandc\.com/ });
  await email.evaluate((el) => el.focus({ preventScroll: true }));
  await expect.poll(() => clip(page)).toMatch(FULL);
  const content = card(page).locator("[data-contact-content]");
  await expect.poll(() => content.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  // still held open while focus stays inside, even as scroll moves
  await page.mouse.wheel(0, -40);
  await page.waitForTimeout(300);
  expect(await clip(page)).toMatch(FULL);
  // focus leaving the card hands it back to scroll
  await page.evaluate(() => document.activeElement.blur());
  await cardTopAt(page, 0.9);
  await expect.poll(() => rightInset(page)).toBeGreaterThan(500);
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });
  test("reduced motion is full width", async ({ page }, info) => {
    desktopOnly(info);
    await page.goto("/");
    await cardTopAt(page, 0.9);
    await page.waitForTimeout(500);
    expect(await clip(page)).toBe("none");
  });
});

test.describe("no JS", () => {
  test.use({ javaScriptEnabled: false });
  test("no-JS is full width", async ({ page }, info) => {
    desktopOnly(info);
    await page.goto("/");
    expect(await clip(page)).toBe("none");
    expect(await card(page).locator("[data-contact-content]").evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  });
});

test("buttons keep their width while scrambling", async ({ page }, info) => {
  desktopOnly(info);
  await page.goto("/");
  await cardTopAt(page, 0.2);
  await expect.poll(() => clip(page)).toMatch(FULL);
  const email = card(page).getByRole("link", { name: /hello@damiandc\.com/ });
  const before = (await email.boundingBox()).width;
  await email.hover();
  const widths = [];
  for (let i = 0; i < 10; i++) {
    widths.push((await email.boundingBox()).width);
    await page.waitForTimeout(30);
  }
  expect(widths).toEqual(Array(10).fill(before));
});

test("keyboard focus ring shows on the electric card", async ({ page }, info) => {
  desktopOnly(info);
  await page.goto("/");
  await cardTopAt(page, 0.2);
  // Start on the card's email pill (the Résumé section's Request CV link,
  // which Tab used to start from, is gone: the CV link is in the footer).
  await page.locator("[data-contact-card] a[href^='mailto:']").first().focus();
  const seen = {};
  const read = () =>
    page.evaluate(() => {
      const a = document.activeElement;
      if (!a.closest("[data-contact-card]")) return null;
      const cs = getComputedStyle(a);
      const bg = getComputedStyle(document.querySelector("[data-contact-card]")).backgroundColor;
      return { name: a.textContent, ring: cs.outlineColor, bg, radius: cs.borderTopLeftRadius, pill: a.classList.contains("rounded-full") };
    });
  for (let i = 0; i < 30 && Object.keys(seen).length < 2; i++) {
    const s = await read();
    if (s && /hello@/.test(s.name)) seen.email = s;
    if (s && /LinkedIn/.test(s.name)) seen.social = s;
    await page.keyboard.press("Tab");
  }
  for (const s of Object.values(seen)) expect(s.ring).not.toBe(s.bg);
  expect(seen.email.ring).toBe("rgb(246, 246, 241)");
  expect(parseFloat(seen.email.radius)).toBeGreaterThan(20); // the pill keeps its shape
  expect(seen.social.ring).toBe("rgb(246, 246, 241)");
});

for (const size of [{ width: 2560, height: 1600 }, { width: 1024, height: 1366 }]) {
  test(`card opens fully at the bottom of a ${size.width}×${size.height} page`, async ({ page }, info) => {
    desktopOnly(info);
    await page.setViewportSize(size);
    await page.goto("/");
    await cardTopAt(page, 0.9);
    await grown(page);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect.poll(() => clip(page)).toMatch(FULL);
    await expect
      .poll(() => card(page).locator("[data-contact-content]").evaluate((el) => getComputedStyle(el).opacity))
      .toBe("1");
  });
}

test("card text is full ivory, not dimmed", async ({ page }, info) => {
  desktopOnly(info);
  await page.goto("/");
  await cardTopAt(page, 0.2);
  await expect.poll(() => clip(page)).toMatch(FULL);
  const looks = await card(page).evaluate((c) =>
    [...c.querySelectorAll("p, [data-clock], [data-availability], h2")].map((el) => {
      let o = 1;
      for (let n = el; n && n !== c; n = n.parentElement) o *= parseFloat(getComputedStyle(n).opacity);
      return [o, getComputedStyle(el).color];
    })
  );
  for (const [o, colour] of looks) {
    expect(o).toBe(1);
    expect(colour).toBe("rgb(246, 246, 241)");
  }
});

// Damian: the card keeps the light-mode electric (#2563EB) in dark mode too,
// so its small labels and body copy pass AA (the brightened #3B82F6 gave ~3.4:1).
test.describe("dark mode", () => {
  test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem("theme", "dark")));

  test("card text passes AA on the card", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveClass(/dark/);
    const { bg, colours } = await card(page).evaluate((c) => ({
      bg: getComputedStyle(c).backgroundColor,
      colours: [...c.querySelectorAll("p, [data-clock], [data-availability], h2")].map((el) => getComputedStyle(el).color),
    }));
    expect(bg).toBe("rgb(37, 99, 235)");
    const lum = (s) => {
      const [r, g, b] = s.match(/\d+/g).map(Number).map((v) => {
        v /= 255;
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    for (const colour of colours) {
      const [hi, lo] = [lum(colour), lum(bg)].sort((a, b) => b - a);
      expect((hi + 0.05) / (lo + 0.05)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
