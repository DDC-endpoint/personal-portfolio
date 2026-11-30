import { test, expect } from "@playwright/test";
import { trackErrors } from "./helpers";

// V5 nav and full-screen menu (docs/v5/design.md § 5.3): "DDC" on the left;
// Work · Services (desktop), the Let's talk pill and the menu button on the
// right. The menu is a navy overlay with the four pages, the socials, the
// email and the theme toggle.

const PAGES = ["/", "/portfolio", "/services", "/privacy"];
const MENU_LINKS = ["Home", "Work", "Services", "Privacy"];
const settle = (page) => expect(page.locator("[data-curtain]")).toHaveAttribute("data-curtain", "idle", { timeout: 20_000 });
const button = (page) => page.locator('header button[aria-controls="site-menu"]');
const menu = (page) => page.locator("#site-menu");
const hrefs = (loc) => loc.evaluateAll((els) => els.map((a) => a.getAttribute("href")));
// Where focus is: inside the menu, the menu button, or elsewhere.
const focusIn = (page) =>
  page.evaluate(() => {
    const a = document.activeElement;
    if (a?.closest("#site-menu")) return "menu";
    if (a?.getAttribute("aria-controls") === "site-menu") return "button";
    return a?.tagName ?? "none";
  });

async function openMenu(page) {
  await button(page).click();
  await expect(menu(page)).toBeVisible();
  await expect(button(page)).toHaveAttribute("aria-expanded", "true");
}

test("the bar: DDC, the primary links on desktop, the pill, the menu button", async ({ page, isMobile }) => {
  const errors = trackErrors(page);
  await page.goto("/");
  await settle(page);
  const header = page.locator("header");
  const logo = header.locator("a").first();
  await expect(logo).toContainText("DDC");
  await expect(logo).toHaveAttribute("href", "#top");

  const work = header.getByRole("link", { name: "Work", exact: true });
  const services = header.getByRole("link", { name: "Services", exact: true });
  if (isMobile) {
    await expect(work).toBeHidden();
    await expect(services).toBeHidden();
  } else {
    await expect(work).toBeVisible();
    await expect(work).toHaveAttribute("href", "/portfolio");
    await expect(services).toBeVisible();
    await expect(services).toHaveAttribute("href", "/services");
  }
  const talk = header.getByRole("link", { name: /Let's talk/ });
  await expect(talk).toBeVisible();
  await expect(talk).toHaveAttribute("href", "/#contact");

  await expect(button(page)).toBeVisible();
  await expect(button(page)).toHaveText("Menu");
  await expect(button(page)).toHaveAttribute("aria-expanded", "false");
  // The no-JS menu link is for no-JS visitors only.
  await expect(header.locator('a[href="#site-menu"]')).toBeHidden();

  // The Availability pill is retired.
  await expect(header.locator("[data-availability]")).toHaveCount(0);
  await expect(header).not.toContainText("Available");
  await expect(menu(page)).not.toContainText("Available");
  expect(errors).toEqual([]);
});

test("off Home, the logo goes Home and the current page is marked", async ({ page, isMobile }) => {
  await page.goto("/services");
  await settle(page);
  if (!isMobile) {
    await expect(page.locator('header nav a[aria-current="page"]')).toHaveText("Services");
    await expect(page.locator('header nav a[aria-current="page"]')).toHaveCSS("color", "rgb(37, 99, 235)");
  }
  await openMenu(page);
  await expect(menu(page).locator('a[aria-current="page"]')).toContainText("Services");
  await page.keyboard.press("Escape");
  await page.locator("header a").first().click();
  await expect(page).toHaveURL(/\/$/);
});

test("the menu opens as a navy dialog, traps focus, and Esc closes it", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/privacy");
  await settle(page);
  await expect(menu(page)).toBeHidden();

  await openMenu(page);
  await expect(button(page)).toHaveText("Close");
  await expect(menu(page)).toHaveAttribute("role", "dialog");
  await expect(menu(page)).toHaveAttribute("aria-modal", "true");
  await expect(menu(page)).toHaveAttribute("data-chapter-fixed", "navy");
  await expect(menu(page)).toHaveCSS("background-color", "rgb(11, 31, 58)");
  // Its pages, socials and the business email.
  const links = menu(page).locator("nav a");
  await expect(links).toHaveCount(4);
  for (const [i, label] of MENU_LINKS.entries()) await expect(links.nth(i)).toContainText(label);
  expect(await hrefs(links)).toEqual(PAGES);
  for (const href of ["https://github.com/DDC-endpoint", "https://www.linkedin.com/in/damian-de-cruz/"]) {
    await expect(menu(page).locator(`a[href="${href}"]`)).toHaveCount(1);
  }
  await expect(menu(page).locator('a[href^="mailto:hello@damiandc.com"]')).toHaveCount(1);
  await expect(menu(page).getByRole("button", { name: /Switch to (dark|light) mode/ })).toBeVisible();

  // Focus moves inside; Tab and Shift+Tab stay in the menu (and its button).
  expect(await focusIn(page)).toBe("menu");
  const count = await menu(page).locator("a[href], button").count();
  for (let i = 0; i < count + 3; i++) {
    await page.keyboard.press("Tab");
    expect(["menu", "button"]).toContain(await focusIn(page));
  }
  for (let i = 0; i < count + 3; i++) {
    await page.keyboard.press("Shift+Tab");
    expect(["menu", "button"]).toContain(await focusIn(page));
  }
  // The page under it is locked and inert.
  await expect(page.locator("body")).toHaveCSS("overflow", "hidden");
  await expect(page.locator("main")).toHaveAttribute("inert", "");

  await page.keyboard.press("Escape");
  await expect(menu(page)).toBeHidden();
  await expect(button(page)).toHaveAttribute("aria-expanded", "false");
  await expect(button(page)).toHaveText("Menu");
  expect(await focusIn(page)).toBe("button");
  await expect(page.locator("body")).not.toHaveCSS("overflow", "hidden");
  await expect(page.locator("main")).not.toHaveAttribute("inert", /.*/);
  expect(errors).toEqual([]);
});

// aria-modal keeps a screen reader inside the dialog, away from the bar's
// button, and iOS VoiceOver has no Esc: the dialog holds its own close.
test("the dialog has its own close for screen readers, off the Tab order", async ({ page }) => {
  await page.goto("/privacy");
  await settle(page);
  await openMenu(page);
  const close = page.getByRole("dialog").getByRole("button", { name: /close/i });
  await expect(close).toHaveCount(1);
  await expect(close).toHaveAttribute("tabindex", "-1");
  // Tab never lands on it.
  const count = await menu(page).locator("a[href], button").count();
  for (let i = 0; i < count + 2; i++) {
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => document.activeElement?.textContent)).not.toBe("Close menu");
  }
  // A screen reader activates it with a click event (it is sr-only, so no
  // pointer can reach it).
  await close.dispatchEvent("click");
  await expect(menu(page)).toBeHidden();
  await expect(button(page)).toHaveAttribute("aria-expanded", "false");
  expect(await focusIn(page)).toBe("button");
});

test("the bar's text swaps colour as the menu's fade passes half way, not before", async ({ page }) => {
  await page.goto("/privacy");
  await settle(page);
  // Every frame of each fade: the overlay's opacity and the button's colour.
  const sample = () =>
    page.evaluate(() => {
      window.__s = [];
      const m = document.getElementById("site-menu");
      const b = document.querySelector('header button[aria-controls="site-menu"]');
      const t0 = performance.now();
      const tick = () => {
        const cs = getComputedStyle(m);
        window.__s.push([cs.visibility === "hidden" ? 0 : Number(cs.opacity), getComputedStyle(b).color]);
        if (performance.now() - t0 < 700) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  const frames = async () => {
    await page.waitForTimeout(800);
    return page.evaluate(() => window.__s);
  };
  const IVORY = "rgb(246, 246, 241)";
  const NAVY = "rgb(11, 31, 58)";
  await sample();
  await button(page).click();
  for (const [o, c] of await frames()) {
    // Navy text while the overlay is mostly see-through, ivory once mostly navy.
    if (o < 0.3) expect(c).toBe(NAVY);
    if (o > 0.8) expect(c).toBe(IVORY);
  }
  await sample();
  await page.keyboard.press("Escape");
  for (const [o, c] of await frames()) {
    if (o > 0.8) expect(c).toBe(IVORY);
    if (o < 0.3) expect(c).toBe(NAVY);
  }
});

test("the menu's links wipe in each time it opens", async ({ page }) => {
  await page.goto("/privacy");
  await settle(page);
  const states = () =>
    page.evaluate(() => {
      window.__wipe = new Set();
      const mo = new MutationObserver(() => {
        for (const el of document.querySelectorAll("#site-menu nav [data-wipe]")) window.__wipe.add(el.dataset.wipe);
      });
      mo.observe(document.getElementById("site-menu"), { subtree: true, childList: true, attributes: true, attributeFilter: ["data-wipe"] });
      window.__wipeMo = mo;
    });
  for (let round = 0; round < 2; round++) {
    await states();
    await openMenu(page);
    await expect(menu(page).locator("nav [data-wipe]")).toHaveCount(4);
    await expect(menu(page).locator('nav [data-wipe="done"]')).toHaveCount(4, { timeout: 5000 });
    expect(await page.evaluate(() => [...window.__wipe])).toContain("running");
    await page.evaluate(() => window.__wipeMo.disconnect());
    await page.keyboard.press("Escape");
    await expect(menu(page)).toBeHidden();
  }
});

test("the theme toggle in the menu flips the theme", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/");
  await settle(page);
  await openMenu(page);
  const toggle = menu(page).getByRole("button", { name: /Switch to (dark|light) mode/ });
  await toggle.click();
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  await expect(page.locator("html")).not.toHaveClass(/ink-switch/, { timeout: 4000 });
  // The dark theme's navy chapter: the deeper ink.
  await expect(menu(page)).toHaveCSS("background-color", "rgb(6, 20, 42)");
  await toggle.click();
  await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
  await expect(menu(page)).toBeVisible();
  expect(errors).toEqual([]);
});

test("a menu link closes the menu and the curtain takes the page change", async ({ page }) => {
  await page.goto("/privacy");
  await settle(page);
  await page.evaluate(() => {
    window.__marker = 1;
    window.__curtain = [];
    const c = document.querySelector("[data-curtain]");
    new MutationObserver(() => window.__curtain.push(c.dataset.curtain)).observe(c, { attributes: true, attributeFilter: ["data-curtain"] });
  });
  await openMenu(page);
  await menu(page).getByRole("link", { name: "Services", exact: true }).click();
  await expect(page).toHaveURL(/\/services$/);
  await settle(page);
  expect(await page.evaluate(() => window.__marker)).toBe(1);
  expect(await page.evaluate(() => window.__curtain)).toContain("covered");
  await expect(menu(page)).toBeHidden();
  await expect(button(page)).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator("body")).not.toHaveCSS("overflow", "hidden");
});

test("a menu link to the page you're on closes the menu and scrolls there", async ({ page }) => {
  await page.goto("/");
  await settle(page);
  await page.evaluate(() => window.scrollTo(0, 1500));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(1000);
  await openMenu(page);
  await menu(page).getByRole("link", { name: "Home", exact: true }).click();
  await expect(menu(page)).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 5000 }).toBeLessThan(5);
});

test("at 320px the bar fits on one line", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/privacy");
  await settle(page);
  const pill = page.locator("header [data-pill]");
  expect((await pill.boundingBox()).height).toBeLessThan(40);
  const fits = await page.evaluate(() => {
    const bar = document.querySelector("header > div");
    return bar.scrollWidth <= bar.clientWidth;
  });
  expect(fits).toBe(true);
});

test("on a short screen the menu scrolls below the bar, not under it", async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto("/privacy");
  await settle(page);
  await openMenu(page);
  const area = await page.evaluate(() => {
    const s = document.querySelector("#site-menu > div");
    return { top: s.getBoundingClientRect().top, scrolls: s.scrollHeight > s.clientHeight };
  });
  expect(area.top).toBeGreaterThanOrEqual(80);
  expect(area.scrolls).toBe(true);
});

test.describe("no JS", () => {
  test.use({ javaScriptEnabled: false });

  test("the bar's links work and the menu opens as a #target", async ({ page, isMobile }) => {
    await page.goto("/privacy");
    const header = page.locator("header");
    await expect(header.getByRole("link", { name: /Let's talk/ })).toBeVisible();
    if (!isMobile) await expect(header.getByRole("link", { name: "Work", exact: true })).toBeVisible();
    // The JS button is hidden; a plain link opens the menu instead.
    await expect(button(page)).toBeHidden();
    await expect(menu(page)).toBeHidden();
    await header.locator('a[href="#site-menu"]').click();
    await expect(menu(page)).toBeVisible();
    const links = menu(page).locator("nav a");
    for (const [i, label] of MENU_LINKS.entries()) await expect(links.nth(i)).toHaveText(new RegExp(label));
    await expect(links.first()).toBeVisible();
    await menu(page).getByRole("link", { name: "Close menu" }).click();
    await expect(menu(page)).toBeHidden();
  });
});

test("the nav reads on a navy chapter", async ({ page }) => {
  await page.goto("/");
  await settle(page);
  await page.evaluate(() => {
    const r = document.querySelector('#work').getBoundingClientRect();
    window.scrollTo(0, window.scrollY + r.top + r.height / 2 - window.innerHeight / 2);
  });
  await expect(page.locator("html")).toHaveAttribute("data-chapter-now", "navy");
  // Ivory text, painted as it is (no blend mode hiding it).
  await expect(page.locator("header")).toHaveCSS("mix-blend-mode", "normal");
  await expect(button(page)).toHaveCSS("color", "rgb(246, 246, 241)");
  await expect(page.locator("header").getByRole("link", { name: /Let's talk/ })).toHaveCSS("color", "rgb(246, 246, 241)");
});

for (const path of ["/", "/services", "/privacy"]) {
  test(`${path}: the footer card carries the four page links too`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator("footer nav[aria-label='Footer'] a")).toHaveText(["Home", "Work", "Services", "Privacy"]);
  });
}

test("the hero has no SERVICES button", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('#top a[href="/services"]')).toHaveCount(0);
});

test("/services has no Portfolio button and links to /portfolio", async ({ page }) => {
  await page.goto("/services");
  await expect(page.locator('#top a[href="/"]')).toHaveCount(0);
  const full = page.getByRole("link", { name: /See the full portfolio/ });
  await expect(full).toHaveAttribute("href", "/portfolio");
});

// The footer is outside <main> (the contentinfo landmark), so the open menu
// inerts it too: its links must not be reachable behind the modal.
test("the open menu makes the footer inert, and closing it lifts that", async ({ page }) => {
  await page.goto("/");
  await settle(page);
  const footer = page.locator("body > footer");
  await expect(footer).not.toHaveAttribute("inert", /.*/);
  await openMenu(page);
  await expect(footer).toHaveAttribute("inert", "");
  await expect(page.locator("main")).toHaveAttribute("inert", "");
  await page.keyboard.press("Escape");
  await expect(menu(page)).toBeHidden();
  await expect(footer).not.toHaveAttribute("inert", /.*/);
  await expect(page.locator("main")).not.toHaveAttribute("inert", /.*/);
});
