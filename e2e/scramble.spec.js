import { test, expect } from "@playwright/test";

test.beforeEach(({}, info) => test.skip(info.project.name !== "desktop", "hover/scroll checks run on desktop"));

// The footer's WhatsApp button (a mono pill; the Résumé section's Request CV
// button it stood in for is gone, the CV link lives in the footer now), so it scrambles.
const cvButton = (page) => page.locator("footer a[href^='https://wa.me']");
// Scrambling text is the bare aria-hidden span (the arrow span beside it has a class); a static sr-only copy carries the name.
const visible = (el) => el.locator(':scope > span[aria-hidden="true"]:not([class])');

// Samples an element's text every 50 ms for 600 ms.
async function samples(loc) {
  const out = [];
  for (let i = 0; i < 12; i++) {
    out.push(await loc.innerText());
    await loc.page().waitForTimeout(50);
  }
  return out;
}

test("section label decodes on entry", async ({ page }) => {
  await page.goto("/");
  const label = page.locator("#about h2.section-label");
  await label.scrollIntoViewIfNeeded();
  await expect.poll(() => label.getAttribute("aria-busy"), { timeout: 3000 }).toBe("true");
  await expect(label.locator("[data-letters]")).toHaveText("§ 01 — About", { timeout: 1500 });
  await expect(label).not.toHaveAttribute("aria-busy");
});

test("screen readers get the real section label mid-decode", async ({ page }) => {
  await page.goto("/");
  const label = page.locator("#about h2.section-label");
  await label.scrollIntoViewIfNeeded();
  await expect.poll(() => label.getAttribute("aria-busy"), { timeout: 3000 }).toBe("true");
  expect(await page.locator("#about").ariaSnapshot()).toContain('heading "§ 01 — About" [level=2]');
});

test("mono button scrambles without moving", async ({ page }) => {
  await page.goto("/");
  const button = cvButton(page);
  await button.scrollIntoViewIfNeeded();
  await expect(button).toBeVisible({ timeout: 5000 });
  const w = (await button.boundingBox()).width;
  await button.hover();
  await expect.poll(() => visible(button).innerText(), { timeout: 1000 }).not.toBe("WHATSAPP");
  expect(Math.abs((await button.boundingBox()).width - w)).toBeLessThanOrEqual(0.5);
  await expect(page.getByRole("link", { name: /^WhatsApp/ })).toBeVisible();
  await expect.poll(() => visible(button).innerText(), { timeout: 1000 }).toBe("WHATSAPP");
});

test("underlined links keep their underline and never scramble", async ({ page }) => {
  await page.goto("/");
  const work = page.locator('header nav a[href="/portfolio"]');
  await work.hover();
  expect(new Set(await samples(work))).toEqual(new Set(["WORK"]));
  const pricing = page.locator("#about a[href='/services']");
  await pricing.scrollIntoViewIfNeeded();
  await pricing.hover();
  expect(new Set(await samples(pricing))).toEqual(new Set(["SERVICES & PRICING\n→"]));
});

test("reduced motion never scrambles", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const button = cvButton(page);
  await button.scrollIntoViewIfNeeded();
  await button.hover();
  expect(new Set(await samples(visible(button)))).toEqual(new Set(["WHATSAPP"]));
});

// One effect per font: serif text wipes, mono text decodes. Mono labels show
// no wipe block, and nothing that wipes is mono or that decodes is serif.
test("a mono label decodes with no wipe block on it", async ({ page }) => {
  await page.goto("/");
  const label = page.locator("#about h2.section-label");
  // Record the label's state from before the scroll, so a short decode between polls is still seen.
  await label.evaluate((el) => {
    const h = (window.__labelHistory = { busy: false, blocks: 0 });
    const look = () => {
      if (el.getAttribute("aria-busy") === "true") h.busy = true;
      h.blocks += el.querySelectorAll("[data-wipe-block], [data-wipe]").length;
    };
    new MutationObserver(look).observe(el, { attributes: true, childList: true, subtree: true, characterData: true });
    look();
  });
  await label.scrollIntoViewIfNeeded();
  await expect.poll(() => page.evaluate(() => window.__labelHistory.busy), { timeout: 3000 }).toBe(true);
  expect(await label.evaluate((el) => /mono/i.test(getComputedStyle(el).fontFamily) || /jetbrains/i.test(getComputedStyle(el).fontFamily))).toBe(true);
  await expect(label.locator("[data-letters]")).toHaveText("§ 01 — About", { timeout: 1500 });
  await expect(label.locator("[data-wipe-block], [data-wipe]")).toHaveCount(0);
  expect(await page.evaluate(() => window.__labelHistory.blocks)).toBe(0);
});

test("site-wide: nothing that wipes is mono, nothing that decodes is serif", async ({ page }) => {
  for (const path of ["/", "/services", "/work/aloys-travels", "/portfolio", "/privacy", "/no-such-page-q7"]) {
    await page.goto(path);
    // Let the page's sections mount: scroll through once.
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += innerHeight) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 60));
      }
      window.scrollTo(0, 0);
    });
    const bad = await page.evaluate(() => {
      const family = (el) => getComputedStyle(el).fontFamily;
      const mono = (f) => /jetbrains|mono/i.test(f);
      const serif = (f) => /instrument/i.test(f);
      const out = [];
      for (const el of document.querySelectorAll("[data-wipe]")) if (mono(family(el))) out.push(`wipe+mono: ${el.textContent.slice(0, 30)}`);
      // Every decode surface: DecodeLabel, the HUD, the Timeline year, the YearCounter caption, the loader's text.
      const decode = "[data-letters], [data-hud-decode], [data-year], [data-counter-caption], [data-decode-text]";
      for (const el of document.querySelectorAll(decode)) if (serif(family(el))) out.push(`decode+serif: ${el.textContent.slice(0, 30)}`);
      // Q7: body copy (Manrope) never decodes, whatever carries the attributes.
      const bodyFont = (f) => !mono(f) && !serif(f);
      for (const el of document.querySelectorAll(`${decode}, [data-noise], [data-decoding]`)) if (bodyFont(family(el))) out.push(`decode+body: ${el.textContent.slice(0, 30)}`);
      return out;
    });
    expect(bad, path).toEqual([]);
  }
});
