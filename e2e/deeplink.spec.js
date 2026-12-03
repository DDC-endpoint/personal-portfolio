import { test, expect } from "@playwright/test";
import { layoutSettled, trackErrors } from "./helpers";

// Deep links, reloads and Back below the pinned sections (V5 final review I1).
// Selected Work's arc and the Lens viewfinder pick their layout with the device
// tier, after load, and their pins add thousands of px on desktop: the
// browser's own fragment scroll and scroll restoration have already run by
// then, so the tier provider keeps what the visitor was looking at in place
// (components/three/LayoutAnchor.jsx). Both projects: the deck on phones, the
// arc on desktop, the viewfinder on both (?tier unset: the real path).

const NAV_OFFSET = 80; // the fixed nav (lib/scrollTarget.js)
const idle = (page) => expect(page.locator("[data-curtain]")).toHaveAttribute("data-curtain", "idle", { timeout: 10_000 });
const topOf = (page, id) => page.evaluate((i) => Math.round(document.getElementById(i).getBoundingClientRect().top), id);

// Lands within 100 px of the nav offset (the browser's own fragment scroll
// puts the target at 0, an in-page link at 80), and stays there.
async function expectLanded(page, id, at = NAV_OFFSET, tolerance = 100) {
  await expect.poll(() => topOf(page, id)).toBeGreaterThanOrEqual(at - tolerance);
  expect(await topOf(page, id)).toBeLessThanOrEqual(at + tolerance);
  await page.waitForTimeout(1500);
  const top = await topOf(page, id);
  expect(top).toBeGreaterThanOrEqual(at - tolerance);
  expect(top).toBeLessThanOrEqual(at + tolerance);
}

// Puts section `id` at the top of the screen (Lenis follows a native scroll)
// and returns where it sits.
async function scrollToSection(page, id) {
  await page.evaluate((i) => {
    const y = document.getElementById(i).getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: y, behavior: "instant" });
  }, id);
  await page.waitForTimeout(600);
  return topOf(page, id);
}

for (const id of ["about", "timeline", "lens"]) {
  test(`a first load of /#${id} lands on it`, async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto(`/#${id}`);
    await layoutSettled(page);
    await expectLanded(page, id);
    expect(errors).toEqual([]);
  });
}

for (const id of ["about", "lens"]) {
  test(`a reload at #${id} comes back to it`, async ({ page }) => {
    await page.goto("/");
    await layoutSettled(page);
    await idle(page);
    const before = await scrollToSection(page, id);
    await page.reload();
    await layoutSettled(page);
    await expectLanded(page, id, before);
  });
}

// Mid-way through the Lens's pinned viewfinder: a reload comes back to the
// same point of the pin (the same frame in the viewfinder), not just to the
// section.
test("a reload mid-way through the Lens viewfinder comes back to the same point and frame", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "phones have no Lens pin (a Next frame pill instead)");
  await page.goto("/");
  await layoutSettled(page);
  await idle(page);
  const at = async () =>
    page.evaluate(() => {
      const t = document.querySelector("#lens [data-lens-track]");
      if (!t) return null;
      const f = document.querySelector("#lens [data-lens-frame]");
      return -t.getBoundingClientRect().top / (t.offsetHeight - f.offsetHeight);
    });
  await page.evaluate(() => {
    const t = document.querySelector("#lens [data-lens-track]");
    const f = document.querySelector("#lens [data-lens-frame]");
    const top = t.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: Math.round(top + 0.55 * (t.offsetHeight - f.offsetHeight)), behavior: "instant" });
  });
  await page.waitForTimeout(600);
  const before = await at();
  expect(before).toBeGreaterThan(0.5);
  const shown = page.locator("#lens [data-viewfinder]");
  await expect(shown).toHaveAttribute("data-shown", "06");
  await page.reload();
  await layoutSettled(page);
  await expect.poll(async () => Math.abs((await at()) - before)).toBeLessThan(0.02);
  await page.waitForTimeout(1500);
  expect(Math.abs((await at()) - before)).toBeLessThan(0.02);
  await expect(shown).toHaveAttribute("data-shown", "06");
  await expect(page.locator("#lens [data-hud-counter]")).toHaveText("06 / 10");
});

test("Back to Home from another page returns below #work", async ({ page }) => {
  await page.goto("/");
  await layoutSettled(page);
  await idle(page);
  // Past the frame probe's verdict (headless desktop drops to "lite"): the
  // layout Back finds must still be the one the visitor left.
  await page.waitForTimeout(3000);
  const before = await scrollToSection(page, "timeline");
  await page.evaluate(() => document.querySelector('a[href="/services"]').click());
  await expect(page).toHaveURL(/\/services$/);
  await idle(page);
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await idle(page);
  await expectLanded(page, "timeline", before);
});
