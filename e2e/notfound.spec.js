import { test, expect } from "@playwright/test";
import { trackErrors } from "./helpers";

// The V5 404: a big "404" that wipes in (serif: the wipe, never noise), a
// short line, three links. No board.
const big = (page) => page.locator("main h1");
const links = (page) => page.locator("main a");

test("the 404 has the number, a line and three links, and no board", async ({ page }) => {
  const errors = trackErrors(page);
  const res = await page.goto("/no-such-page");
  expect(res.status()).toBe(404);
  await expect(big(page)).toHaveAccessibleName("404");
  await expect(page.locator("main")).toContainText("404");
  await expect(links(page)).toHaveCount(3);
  await expect(links(page).nth(0)).toHaveAttribute("href", "/");
  await expect(links(page).nth(1)).toHaveAttribute("href", "/portfolio");
  await expect(links(page).nth(1)).toHaveText("Work");
  await expect(links(page).nth(2)).toHaveAttribute("href", "/services");
  await expect(page.locator("[data-iso-board]")).toHaveCount(0);
  await expect(page.locator("[data-iso]")).toHaveCount(0);
  // The 404 status itself logs a failed resource: not ours.
  expect(errors.filter((e) => !/404|Failed to load resource/.test(e))).toEqual([]);
});

test("the server HTML has the number and all three links", async ({ page }) => {
  const html = await (await page.request.get("/no-such-page")).text();
  expect(html).toMatch(/<h1[^>]*>[\s\S]*404[\s\S]*<\/h1>/);
  for (const href of ["/", "/portfolio", "/services"]) expect(html).toContain(`href="${href}"`);
  expect(html).not.toContain("data-iso-board");
});

test("the number wipes in with no noise and ends on 404", async ({ page }) => {
  await page.addInitScript(() => {
    window.__seen = [];
    const tick = () => {
      const h = document.querySelector("main h1");
      const o = h?.querySelector("[data-overlay]");
      if (o && o.textContent) window.__seen.push(o.textContent);
      if (h?.dataset.wipe !== "done") requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.goto("/no-such-page");
  await expect(big(page)).toHaveAttribute("data-wipe", "done", { timeout: 15000 });
  const seen = await page.evaluate(() => window.__seen);
  // Serif text wipes: every frame holds a real prefix of "404", never glyph noise.
  expect(seen.length).toBeGreaterThan(0);
  for (const t of seen) expect("404".startsWith(t), t).toBe(true);
  await expect(page.locator("main h1 [data-wipe-block]")).toHaveCount(0);
  await expect(big(page)).toHaveAccessibleName("404");
  await expect(page.getByRole("heading", { level: 1, name: "404", exact: true })).toBeVisible();
});

test("reduced motion: 404 shows still, no wipe", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/no-such-page");
  await expect(big(page)).toHaveAttribute("data-wipe", "done", { timeout: 1000 });
  await expect(big(page)).toBeVisible();
  await expect(page.locator("main h1 [data-wipe-block]")).toHaveCount(0);
});

// The 404 used to reach the browser as Next's empty error shell and render
// client-side, so the layout's pre-paint script never ran: <html> had no
// `js` or `dark`, the 404 was always light, and the curtain (nojs:hidden)
// stayed hidden on every page after it. app/global-not-found.jsx renders it
// on the server, in the site's layout.
test("the 404 is server-rendered in the site's layout, theme included", async ({ page }) => {
  const html = await (await page.request.get("/no-such-page")).text();
  expect(html).not.toContain("__next_error__");
  expect(html).toMatch(/<div[^>]*data-curtain="intro"/);
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/no-such-page");
  const has = (name) => page.evaluate((n) => document.documentElement.classList.contains(n), name);
  expect(await has("js")).toBe(true);
  expect(await has("dark")).toBe(true);
});

// The curtain is moving in or covering, and it shows: its root isn't hidden,
// and a panel is on screen.
const curtainShows = (page) =>
  page.waitForFunction(
    () => {
      const c = document.querySelector("[data-curtain]");
      if (!["covering", "covered"].includes(c?.dataset.curtain) || getComputedStyle(c).display === "none") return false;
      return [...c.querySelectorAll("[data-panel]")].some((p) => {
        const r = p.getBoundingClientRect();
        return getComputedStyle(p).display !== "none" && r.top < innerHeight - 50;
      });
    },
    null,
    { timeout: 8000 },
  );
const settled = async (page) => {
  await page.waitForFunction(() => document.documentElement.dataset.transitions === "ready", null, { timeout: 15000 });
  await expect(page.locator("[data-curtain]")).toHaveAttribute("data-curtain", "idle", { timeout: 9000 });
};

// The 404 is its own document, so the link home is a full load under the
// curtain (Damian: keep the loader beat). Page changes after it keep theirs.
test("the link home is covered by the curtain, and later page changes are too", async ({ page, isMobile }) => {
  test.skip(isMobile, "one check is enough");
  await page.goto("/no-such-page");
  await settled(page);
  await page.locator("main").getByRole("link", { name: "Home" }).click();
  await curtainShows(page);
  await page.waitForURL((url) => url.pathname === "/");
  await settled(page);
  await page.locator("header").getByRole("link", { name: /services/i }).first().click();
  await curtainShows(page);
  await page.waitForURL((url) => url.pathname === "/services");
});

// Next reserves /404 and serves its built-in page there; proxy.js sends it
// to the styled one instead.
test("/404 itself is the styled 404", async ({ page }) => {
  const res = await page.goto("/404");
  expect(res.status()).toBe(404);
  await expect(big(page)).toHaveAccessibleName("404");
});

test("the lab demo still renders, in its own look", async ({ page, isMobile }) => {
  test.skip(isMobile, "one check is enough");
  const errors = trackErrors(page);
  await page.goto("http://lab.localhost:4224/isometric-board");
  await expect(page.getByText("Iso / 5×5")).toBeVisible({ timeout: 15000 });
  expect(errors).toEqual([]);
});
