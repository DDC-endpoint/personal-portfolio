import { test, expect } from "@playwright/test";
import { trackErrors } from "./helpers";

// V5 nav (docs/v5/design.md § 5.3, revised 2026-12-01): "DDC" on the left;
// Home · Work · Services · Privacy, the theme toggle and the Let's talk pill
// on desktop, with no Menu button. Phones keep the full-screen menu: the four
// pages, the socials, the email and the theme toggle, on the theme's colours.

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

test("the bar: DDC, the four pages, the toggle and the pill on desktop; the Menu button on phones", async ({ page, isMobile }) => {
  const errors = trackErrors(page);
  await page.goto("/");
  await settle(page);
  const header = page.locator("header");
  const logo = header.locator("a").first();
  await expect(logo).toContainText("DDC");
  await expect(logo).toHaveAttribute("href", "#top");

  const pages = [["Home", "/"], ["Work", "/portfolio"], ["Services", "/services"], ["Privacy", "/privacy"]];
  for (const [label, href] of pages) {
    const link = header.locator("nav[aria-label='Primary']").getByRole("link", { name: label, exact: true });
    if (isMobile) {
      await expect(link).toBeHidden();
    } else {
      await expect(link).toBeVisible();
      await expect(link).toHaveAttribute("href", href);
    }
  }
  const talk = header.getByRole("link", { name: /Let's talk/ });
  await expect(talk).toBeVisible();
  await expect(talk).toHaveAttribute("href", "#footer");

  if (isMobile) {
    await expect(button(page)).toBeVisible();
    await expect(button(page)).toHaveText("Menu");
    await expect(button(page)).toHaveAttribute("aria-expanded", "false");
    await expect(header.getByRole("button", { name: /Switch to (dark|light) mode/ })).toBeHidden();
  } else {
    // No Menu button on desktop; the theme toggle sits in the bar.
    await expect(button(page)).toBeHidden();
    await expect(header.getByRole("button", { name: "Menu" })).toHaveCount(0);
    await expect(header.getByRole("button", { name: /Switch to (dark|light) mode/ })).toBeVisible();
  }
  // The no-JS menu link is for no-JS visitors only.
  await expect(header.locator('a[href="#site-menu"]')).toBeHidden();

  // The Availability pill is retired.
  await expect(header.locator("[data-availability]")).toHaveCount(0);
  await expect(header).not.toContainText("Available");
  await expect(menu(page)).not.toContainText("Available");
  expect(errors).toEqual([]);
});

for (const path of ["/", "/services", "/work/aloys-travels"]) {
  test(`${path}: "Let's talk" lands on the footer, on the same page`, async ({ page }) => {
    await page.goto(path);
    await settle(page);
    await page.locator("header").getByRole("link", { name: /Let's talk/ }).click();
    await expect(page.locator("footer#footer")).toBeInViewport({ timeout: 8000 });
    await expect.poll(() => new URL(page.url()).pathname).toBe(path);
  });
}

test("the desktop toggle switches the theme", async ({ page, isMobile }) => {
  test.skip(isMobile, "desktop bar");
  await page.goto("/privacy");
  await settle(page);
  const toggle = page.locator("header").getByRole("button", { name: "Switch to dark mode" });
  await toggle.click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(6, 20, 42)", { timeout: 5000 });
});

test("off Home, the logo goes Home and the current page is marked", async ({ page, isMobile }) => {
  await page.goto("/services");
  await settle(page);
  if (!isMobile) {
    await expect(page.locator('header nav a[aria-current="page"]')).toHaveText("Services");
    await expect(page.locator('header nav a[aria-current="page"]')).toHaveCSS("color", "rgb(37, 99, 235)");
  }
  if (isMobile) {
    await openMenu(page);
    await expect(menu(page).locator('a[aria-current="page"]')).toContainText("Services");
    await page.keyboard.press("Escape");
  }
  await page.locator("header a").first().click();
  await expect(page).toHaveURL(/\/$/);
});

test("the menu opens as a dialog, traps focus, and Esc closes it", async ({ page, isMobile }) => {
  test.skip(!isMobile, "the full-screen menu is for phones");
  const errors = trackErrors(page);
  await page.goto("/privacy");
  await settle(page);
  await expect(menu(page)).toBeHidden();

  await openMenu(page);
  await expect(button(page)).toHaveText("Close");
  await expect(menu(page)).toHaveAttribute("role", "dialog");
  await expect(menu(page)).toHaveAttribute("aria-modal", "true");
  await expect(menu(page)).toHaveCSS("background-color", "rgb(246, 246, 241)");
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
test("the dialog has its own close for screen readers, off the Tab order", async ({ page, isMobile }) => {
  test.skip(!isMobile, "the full-screen menu is for phones");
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

test("the menu's links wipe in each time it opens", async ({ page, isMobile }) => {
  test.skip(!isMobile, "the full-screen menu is for phones");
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

test("the theme toggle in the menu flips the theme", async ({ page, isMobile }) => {
  test.skip(!isMobile, "the full-screen menu is for phones");
  const errors = trackErrors(page);
  await page.goto("/");
  await settle(page);
  // next dev's badge (bottom right) can sit over the toggle; it isn't the site.
  await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
  await openMenu(page);
  const toggle = menu(page).getByRole("button", { name: /Switch to (dark|light) mode/ });
  await toggle.click();
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  await expect(page.locator(".crt:not([hidden])")).toHaveCount(0, { timeout: 4000 }); // the channel change has ended
  // The menu takes the page's own colours: the dark theme's background.
  await expect(menu(page)).toHaveCSS("background-color", "rgb(6, 20, 42)");
  await toggle.click();
  await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
  await expect(menu(page)).toBeVisible();
  expect(errors).toEqual([]);
});

test("a menu link closes the menu and the curtain takes the page change", async ({ page, isMobile }) => {
  test.skip(!isMobile, "the full-screen menu is for phones");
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

test("a menu link to the page you're on closes the menu and scrolls there", async ({ page, isMobile }) => {
  test.skip(!isMobile, "the full-screen menu is for phones");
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

test("on a short screen the menu scrolls below the bar, not under it", async ({ page, isMobile }) => {
  test.skip(!isMobile, "the full-screen menu is for phones");
  // A landscape phone below md (from md up the bar has the links, no Menu).
  await page.setViewportSize({ width: 740, height: 360 });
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
    if (!isMobile) {
      for (const label of MENU_LINKS) await expect(header.getByRole("link", { name: label, exact: true })).toBeVisible();
      return;
    }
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

test("the nav reads the same all the way down Home", async ({ page }) => {
  await page.goto("/");
  await settle(page);
  const ink = () => page.locator("header").getByRole("link", { name: /Let's talk/ }).evaluate((a) => getComputedStyle(a).color);
  const top = await ink();
  await page.evaluate(() => {
    const r = document.querySelector("#work").getBoundingClientRect();
    window.scrollTo(0, window.scrollY + r.top + r.height / 2 - window.innerHeight / 2);
  });
  await page.waitForTimeout(900);
  expect(await ink()).toBe(top);
  await expect(page.locator("html")).not.toHaveAttribute("data-chapter-now", /.*/);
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
test("the open menu makes the footer inert, and closing it lifts that", async ({ page, isMobile }) => {
  test.skip(!isMobile, "the full-screen menu is for phones");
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
