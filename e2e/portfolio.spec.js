import { test, expect } from "@playwright/test";
import { trackErrors } from "./helpers";

// /portfolio, V5 (docs/v5/design.md § 8): "Work (08)" and a grid of 8:5 cards
// (the shape of Home's arc cards): three columns on desktop, two on tablet, one
// on a phone. Nothing here is pinned or late-laying-out (no arc, no
// Lens), so layoutSettled() isn't needed: the grid's height is final once the
// page has hydrated (`ready`).
const TITLES = [
  "Interact District 3220",
  "Aloys Travels",
  "Danella De Cruz",
  "Spades Solutions",
  "Kahatagaha Graphite",
  "This Portfolio",
  "Personal Dashboard",
  "ai-studio",
];
// "In progress" has no chip while nothing is in progress (visibleFilters()).
const CHIPS = [
  ["All", 8],
  ["Client", 4],
  ["Concept", 1],
  ["Personal", 3],
];

const cards = (page) => page.locator("[data-work-card]");
const cardOf = (page, title) => cards(page).filter({ has: page.locator("h3", { hasText: title }) });
const chip = (page, name) => page.getByRole("group", { name: "Filter the work" }).getByRole("button", { name: new RegExp(`^${name}`) });
const viewButton = (page, name) => page.getByRole("group", { name: "View" }).getByRole("button", { name });
const ready = (page) => page.waitForFunction(() => document.querySelector("[data-work]")?.dataset.ready === "true");
const heading = (page) => page.getByRole("heading", { level: 1 });
// Every card's stagger delay (--in-delay), read once each has risen.
async function delays(page) {
  const out = [];
  for (let i = 0; i < 8; i++) {
    const card = cards(page).nth(i);
    await card.scrollIntoViewIfNeeded();
    await expect(card).toHaveAttribute("data-in", "", { timeout: 4000 });
    out.push(await card.evaluate((el) => el.style.getPropertyValue("--in-delay")));
  }
  return out;
}

test("the heading reads Work (08), and the count follows the filter", async ({ page }) => {
  await page.goto("/portfolio");
  await ready(page);
  await expect(heading(page)).toContainText("Work");
  await expect(heading(page)).toContainText("(08)");
  await expect(page.getByText("Client sites, concepts and my own tools, newest first.")).toBeVisible();
  await chip(page, "Client").click();
  await expect(heading(page)).toContainText("(04)");
  await expect(cards(page)).toHaveCount(4);
  await chip(page, "All").click();
  await expect(heading(page)).toContainText("(08)");
});

test("chips come from visibleFilters(): no In progress chip, counts as before", async ({ page }) => {
  await page.goto("/portfolio");
  for (const [name, n] of CHIPS) await expect(chip(page, name)).toHaveText(`${name}${n}`);
  await expect(page.getByRole("button", { name: /In progress/ })).toHaveCount(0);
  await expect(chip(page, "All")).toHaveAttribute("aria-pressed", "true");
});

test("each filter shows the right cards", async ({ page }) => {
  await page.goto("/portfolio");
  await ready(page);
  const expected = {
    Client: ["Interact District 3220", "Aloys Travels", "Danella De Cruz", "Spades Solutions"],
    Concept: ["Kahatagaha Graphite"],
    Personal: ["This Portfolio", "Personal Dashboard", "ai-studio"],
    All: TITLES,
  };
  for (const [name, titles] of Object.entries(expected)) {
    await chip(page, name).click();
    await expect(chip(page, name)).toHaveAttribute("aria-pressed", "true");
    await expect(cards(page).locator("h3")).toHaveText(titles);
  }
});

test("eight cards, newest first, each linking to /work/<slug> with its zoom shot", async ({ page }) => {
  await page.goto("/portfolio");
  await expect(cards(page).locator("h3")).toHaveText(TITLES);
  const hrefs = await cards(page).evaluateAll((els) => els.map((el) => el.querySelector("a").getAttribute("href")));
  expect(hrefs).toHaveLength(8);
  for (const h of hrefs) expect(h).toMatch(/^\/work\/[a-z0-9-]+$/);
  expect(hrefs[1]).toBe("/work/aloys-travels");
  expect(hrefs[5]).toBe("/work/portfolio");
  const zooms = await cards(page).evaluateAll((els) => els.map((el) => el.querySelector("[data-zoom]")?.dataset.zoom));
  expect(zooms).toEqual(hrefs.map((h) => h.replace("/work/", "")));
  // A card is a full-bleed shot with its title, categories and "+".
  const aloys = cardOf(page, "Aloys Travels");
  // shotsFor(): hero.webp in a build; `next dev` has no asset map, so it falls back to the home shot.
  await expect(aloys.locator("img")).toHaveAttribute("src", /^\/projects\/aloys-travels(\/hero)?\.webp(\?v=\w+)?$/);
  await expect(aloys.locator("[data-tags]")).toContainText("Client Work");
  await expect(aloys.locator("[data-plus]")).toHaveText("+");
});

const columns = (page) => cards(page).evaluateAll((els) => new Set(els.map((el) => Math.round(el.getBoundingClientRect().left))).size);
const ratios = (page) => cards(page).evaluateAll((els) => els.map((el) => { const r = el.querySelector("[data-face]").getBoundingClientRect(); return r.width / r.height; }));

test("desktop: three columns of 8:5 cards, rows aligned, stagger 0/110/220", async ({ page, isMobile }) => {
  test.skip(isMobile, "desktop layout");
  await page.goto("/portfolio");
  await ready(page);
  expect(await columns(page)).toBe(3);
  // Home's arc card shape (CARD 2 x 1.25), and small enough to see a row at once.
  for (const r of await ratios(page)) expect(Math.abs(r - 1.6)).toBeLessThan(0.02);
  const h = await cards(page).first().evaluate((el) => el.getBoundingClientRect().height);
  expect(h).toBeLessThan(900 * 0.6);
  // No offset: a row's cards share a top.
  const tops = await cards(page).evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top + scrollY)));
  expect(tops[0]).toBe(tops[1]);
  expect(tops[1]).toBe(tops[2]);
  expect(tops[3]).toBeGreaterThan(tops[2]);
  // The stagger: a card's place in its row (0, 110, 220 ms).
  expect(await delays(page)).toEqual([0, 1, 2, 0, 1, 2, 0, 1].map((c) => `${c * 110}ms`));
});

test("tablet: two columns of 8:5 cards", async ({ page, isMobile }) => {
  test.skip(isMobile, "desktop browser, resized");
  await page.setViewportSize({ width: 900, height: 1000 });
  await page.goto("/portfolio");
  await ready(page);
  expect(await columns(page)).toBe(2);
  for (const r of await ratios(page)) expect(Math.abs(r - 1.6)).toBeLessThan(0.02);
  expect(await delays(page)).toEqual([0, 1, 0, 1, 0, 1, 0, 1].map((c) => `${c * 110}ms`));
});

test("mobile: one column of 8:5 cards, no stagger", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phone layout");
  await page.goto("/portfolio");
  await ready(page);
  expect(await columns(page)).toBe(1);
  for (const r of await ratios(page)) expect(Math.abs(r - 1.6)).toBeLessThan(0.02);
  expect(await delays(page)).toEqual(Array(8).fill("0ms"));
});

test("the first row lands only as the curtain lifts", async ({ page }) => {
  await page.addInitScript(() => {
    new MutationObserver(() => {
      const c = document.querySelector("[data-curtain]");
      if (!c || window.__atLift !== undefined) return;
      if (c.dataset.curtain === "covered") window.__covered = [...document.querySelectorAll("[data-work-card]")].slice(0, 3).map((el) => el.hasAttribute("data-in"));
      if (c.dataset.curtain === "lifting") window.__atLift = true;
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ["data-curtain"] });
  });
  await page.goto("/portfolio");
  await expect(page.locator(".morph-loader")).toHaveCount(0, { timeout: 9000 });
  expect(await page.evaluate(() => window.__covered)).toEqual([false, false, false]);
  await expect(cards(page).first()).toHaveAttribute("data-in", "", { timeout: 4000 });
});

test("cards further down still rise when reached, however long the visitor waits", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/portfolio");
  await ready(page);
  await page.waitForTimeout(15500); // past the pre-hydration failsafe
  const last = cardOf(page, "ai-studio");
  await expect(last).not.toHaveAttribute("data-in", "");
  await last.scrollIntoViewIfNeeded();
  await expect(last).toHaveAttribute("data-in", "", { timeout: 4000 });
});

const rowOf = (page, slug) => page.locator(`[data-row="${slug}"]`);
test("List turns the cards into numbered hairline rows, and Grid back", async ({ page }) => {
  await page.goto("/portfolio");
  await ready(page);
  await expect(viewButton(page, "Grid")).toHaveAttribute("aria-pressed", "true");
  await viewButton(page, "List").click();
  await expect(page.locator("[data-work]")).toHaveAttribute("data-view", "list");
  await expect(page.locator("[data-row]")).toHaveCount(8);
  // Each row shows its number, title, categories and year, and links to /work/<slug>.
  const rows = await page.locator("[data-row]").evaluateAll((els) =>
    els.map((el) => ({
      slug: el.dataset.row,
      href: el.querySelector("a").getAttribute("href"),
      n: el.querySelector("[data-n]")?.textContent,
      title: el.querySelector("h3")?.textContent,
      tags: el.querySelector("[data-tags]")?.textContent,
      year: el.querySelector("[data-year]")?.textContent,
      border: getComputedStyle(el).borderBottomWidth,
    }))
  );
  expect(rows.map((r) => r.title)).toEqual(TITLES);
  expect(rows.map((r) => r.n)).toEqual(["01", "02", "03", "04", "05", "06", "07", "08"]);
  for (const r of rows) {
    expect(r.href).toBe(`/work/${r.slug}`);
    expect(r.year).toMatch(/^20\d\d$/);
    expect(r.border).toBe("1px");
  }
  expect(rows[1].slug).toBe("aloys-travels");
  expect(rows[1].tags).toContain("Client Work");
  expect(rows[5].href).toBe("/work/portfolio");
  // Switching back and forth keeps working, and the filter still filters the list.
  await viewButton(page, "Grid").click();
  await expect(page.locator("[data-work]")).toHaveAttribute("data-view", "grid");
  await expect(page.locator("[data-row]")).toHaveCount(0);
  await viewButton(page, "List").click();
  await expect(page.locator("[data-row]")).toHaveCount(8);
  await chip(page, "Client").click();
  await expect(page.locator("[data-row]")).toHaveCount(4);
  await expect(heading(page)).toContainText("(04)");
  await chip(page, "All").click();
  await expect(page.locator("[data-row]")).toHaveCount(8);
  await expect(heading(page)).toContainText("(08)");
});

test("desktop list: the preview follows the pointer and shows the hovered row's shot", async ({ page, isMobile }) => {
  test.skip(isMobile, "pointer preview is hover-capable desktop only");
  await page.goto("/portfolio");
  await ready(page);
  await viewButton(page, "List").click();
  const preview = page.locator("[data-preview]");
  await expect(preview).toHaveAttribute("aria-hidden", "true");
  await expect(preview).toHaveCSS("pointer-events", "none");
  await expect(preview).toHaveCSS("opacity", "0");
  const row2 = rowOf(page, "aloys-travels");
  await row2.scrollIntoViewIfNeeded();
  const box = await row2.boundingBox();
  await page.mouse.move(300, box.y + box.height / 2);
  await page.mouse.move(420, box.y + box.height / 2, { steps: 4 });
  await expect(preview.locator("img")).toHaveAttribute("data-shot", "aloys-travels");
  await expect(preview).toHaveCSS("opacity", "1");
  const at = () => preview.evaluate((el) => el.getBoundingClientRect().left);
  const x1 = await at();
  await page.mouse.move(900, box.y + box.height / 2, { steps: 6 });
  await expect.poll(at, { timeout: 3000 }).toBeGreaterThan(x1 + 200);
  // Another row swaps the shot; leaving the list hides it.
  const row5 = rowOf(page, "kahatagaha-graphite");
  await row5.scrollIntoViewIfNeeded();
  const b5 = await row5.boundingBox();
  await page.mouse.move(600, b5.y + b5.height / 2, { steps: 4 });
  await expect(preview.locator("img")).toHaveAttribute("data-shot", "kahatagaha-graphite");
  await page.mouse.move(600, 20, { steps: 4 });
  await expect(preview).toHaveCSS("opacity", "0");
  // Back to the grid: no preview left behind.
  await viewButton(page, "Grid").click();
  await expect(page.locator("[data-preview]")).toHaveCount(0);
});

test("mobile list: no preview is visible", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phone layout");
  await page.goto("/portfolio");
  await ready(page);
  await viewButton(page, "List").click();
  await expect(page.locator("[data-row]")).toHaveCount(8);
  await expect(page.locator("[data-preview]:visible")).toHaveCount(0);
});

test("reduced motion list: the preview snaps to the pointer, no transition", async ({ page, isMobile }) => {
  test.skip(isMobile, "desktop only");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/portfolio");
  await ready(page);
  await viewButton(page, "List").click();
  const row = rowOf(page, "aloys-travels");
  await row.scrollIntoViewIfNeeded();
  const box = await row.boundingBox();
  await page.mouse.move(500, box.y + box.height / 2);
  await page.mouse.move(520, box.y + box.height / 2);
  const preview = page.locator("[data-preview]");
  await expect(preview).toHaveCSS("opacity", "1");
  await expect(preview).toHaveCSS("transition-duration", /^(0s|1e-06s)$/);
  await page.mouse.move(1000, box.y + box.height / 2);
  // Snapped: right of the pointer straight away (no lerp to wait for).
  // Straight after one move, not a frame later: it already sits GAP (44px) right of the pointer.
  const left = await preview.evaluate((el) => el.getBoundingClientRect().left);
  expect(Math.abs(left - 1044)).toBeLessThan(1.5);
});

test("desktop list: the preview survives a filter change", async ({ page, isMobile }) => {
  test.skip(isMobile, "desktop only");
  await page.goto("/portfolio");
  await ready(page);
  await viewButton(page, "List").click();
  await chip(page, "Personal").click();
  await expect(page.locator("[data-row]")).toHaveCount(3);
  const row = rowOf(page, "personal-dashboard");
  await row.scrollIntoViewIfNeeded();
  const box = await row.boundingBox();
  await page.mouse.move(300, box.y + box.height / 2);
  await page.mouse.move(420, box.y + box.height / 2, { steps: 4 });
  const preview = page.locator("[data-preview]");
  await expect(preview.locator("img")).toHaveAttribute("data-shot", "personal-dashboard");
  await expect(preview).toHaveCSS("opacity", "1");
});

test("desktop list: no ghost preview when the pointer left the list and the page scrolls", async ({ page, isMobile }) => {
  test.skip(isMobile, "desktop only");
  await page.goto("/portfolio");
  await ready(page);
  await viewButton(page, "List").click();
  const preview = page.locator("[data-preview]");
  const row = rowOf(page, "aloys-travels");
  await row.scrollIntoViewIfNeeded();
  const box = await row.boundingBox();
  await page.mouse.move(300, box.y + box.height / 2);
  await page.mouse.move(420, box.y + box.height / 2, { steps: 4 });
  await expect(preview).toHaveCSS("opacity", "1");
  // Out over the header, then scroll with the wheel (Lenis drives it).
  await page.mouse.move(420, 20, { steps: 4 });
  await expect(preview).toHaveCSS("opacity", "0");
  const y0 = await page.evaluate(() => scrollY);
  await page.mouse.wheel(0, 90);
  await expect.poll(() => page.evaluate(() => scrollY)).not.toBe(y0);
  await page.waitForTimeout(400);
  await expect(preview).toHaveCSS("opacity", "0");
});

test("desktop list: a wheel scroll under a still pointer swaps the shot (scroll events fire under Lenis)", async ({ page, isMobile }) => {
  test.skip(isMobile, "desktop only");
  await page.goto("/portfolio");
  await ready(page);
  await viewButton(page, "List").click();
  const row = rowOf(page, "aloys-travels");
  await row.scrollIntoViewIfNeeded();
  const box = await row.boundingBox();
  const y = box.y + box.height / 2;
  await page.mouse.move(300, y);
  await page.mouse.move(420, y, { steps: 4 });
  const preview = page.locator("[data-preview] img");
  await expect(preview).toHaveAttribute("data-shot", "aloys-travels");
  await page.mouse.wheel(0, 76);
  await expect(preview).not.toHaveAttribute("data-shot", "aloys-travels", { timeout: 4000 });
});

test("desktop list: keyboard focus shows that row's preview beside the row, blur hides it", async ({ page, isMobile }) => {
  test.skip(isMobile, "desktop only");
  await page.goto("/portfolio");
  await ready(page);
  await viewButton(page, "List").click();
  await rowOf(page, "interact-district-3220").locator("a").focus();
  await page.keyboard.press("Tab");
  const preview = page.locator("[data-preview]");
  await expect(preview.locator("img")).toHaveAttribute("data-shot", "aloys-travels");
  await expect(preview).toHaveCSS("opacity", "1");
  const rb = await rowOf(page, "aloys-travels").boundingBox();
  await expect
    .poll(async () => {
      const b = await preview.boundingBox();
      return Math.abs(b.y + b.height / 2 - (rb.y + rb.height / 2)) < 12;
    })
    .toBe(true);
  await page.locator("h1").focus().catch(() => {});
  await page.evaluate(() => document.activeElement?.blur());
  await expect(preview).toHaveCSS("opacity", "0");
});

test("desktop list: the pointer leaving returns the preview to the focused row", async ({ page, isMobile }) => {
  test.skip(isMobile, "desktop only");
  await page.goto("/portfolio");
  await ready(page);
  await viewButton(page, "List").click();
  const preview = page.locator("[data-preview]");
  await rowOf(page, "interact-district-3220").locator("a").focus();
  await page.keyboard.press("Tab"); // focus-visible on row 2
  await expect(preview.locator("img")).toHaveAttribute("data-shot", "aloys-travels");
  const hover = rowOf(page, "kahatagaha-graphite");
  await hover.scrollIntoViewIfNeeded();
  const hb = await hover.boundingBox();
  await page.mouse.move(300, hb.y + hb.height / 2);
  await page.mouse.move(420, hb.y + hb.height / 2, { steps: 3 });
  await expect(preview.locator("img")).toHaveAttribute("data-shot", "kahatagaha-graphite");
  await page.mouse.move(420, 20, { steps: 4 }); // out of the list
  await expect(preview.locator("img")).toHaveAttribute("data-shot", "aloys-travels");
  await expect(preview).toHaveCSS("opacity", "1");
});

test("desktop list: tabbing row to row never dips the preview's opacity", async ({ page, isMobile }) => {
  test.skip(isMobile, "desktop only");
  await page.goto("/portfolio");
  await ready(page);
  await viewButton(page, "List").click();
  const preview = page.locator("[data-preview]");
  await rowOf(page, "interact-district-3220").locator("a").focus();
  await page.keyboard.press("Tab");
  await expect(preview.locator("img")).toHaveAttribute("data-shot", "aloys-travels");
  await expect(preview).toHaveCSS("opacity", "1");
  await page.evaluate(() => {
    window.__ops = [];
    const el = document.querySelector("[data-preview]");
    const loop = () => {
      window.__ops.push(el.style.opacity + "|" + getComputedStyle(el).opacity);
      window.__raf = requestAnimationFrame(loop);
    };
    loop();
  });
  await page.keyboard.press("Tab");
  await expect(preview.locator("img")).toHaveAttribute("data-shot", "danella-de-cruz");
  await page.waitForTimeout(300);
  const ops = await page.evaluate(() => (cancelAnimationFrame(window.__raf), window.__ops));
  expect(ops.length).toBeGreaterThan(3);
  expect(ops.every((o) => o === "1|1")).toBe(true);
});

test("desktop list: categories are not clipped at 1440", async ({ page, isMobile }) => {
  test.skip(isMobile, "desktop only");
  await page.goto("/portfolio");
  await ready(page);
  await viewButton(page, "List").click();
  const clipped = await page.locator("[data-row] [data-tags]").evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent));
  expect(clipped).toEqual([]);
});

test("reduced motion: cards shown without the wipe", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/portfolio");
  await ready(page);
  for (const t of TITLES) {
    await expect(cardOf(page, t).locator("[data-face]")).toHaveCSS("clip-path", "none");
    await expect(cardOf(page, t)).toBeVisible();
  }
  await chip(page, "Concept").click();
  await expect(cards(page).locator("h3")).toHaveText(["Kahatagaha Graphite"]);
});

test("without JS: all eight cards, no chips or view switch", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/portfolio");
  await expect(cards(page).locator("h3")).toHaveText(TITLES);
  for (const t of TITLES) {
    await expect(cardOf(page, t)).toBeVisible();
    await expect(cardOf(page, t).locator("img")).toBeVisible();
  }
  await expect(heading(page)).toContainText("Work (08)");
  await expect(page.getByRole("group", { name: "Filter the work" })).toBeHidden();
  await expect(page.getByRole("group", { name: "View" })).toBeHidden();
  await context.close();
});

test("SEO: title, canonical and the CollectionPage", async ({ page }) => {
  await page.goto("/portfolio");
  await expect(page).toHaveTitle("Portfolio: Websites by Damian De Cruz | DDC Web Services");
  expect(await page.locator('link[rel="canonical"]').getAttribute("href")).toBe("https://damiandc.com/portfolio");
  expect(await page.locator('meta[name="description"]').getAttribute("content")).toBe(
    "Every website I’ve designed and built: client sites, concepts and my own tools, from Colombo, Sri Lanka."
  );
  const graphs = await page.locator('script[type="application/ld+json"]').evaluateAll((els) => els.map((e) => JSON.parse(e.textContent)));
  const page_ = graphs.flatMap((g) => g["@graph"] ?? [g]).find((n) => n["@type"] === "CollectionPage");
  expect(page_.mainEntity.itemListElement).toHaveLength(8);
});

test("no console errors", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/portfolio");
  await ready(page);
  await chip(page, "Client").click();
  await viewButton(page, "List").click();
  await page.waitForTimeout(800);
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(500);
  expect(errors).toEqual([]);
});

test("the end card types your-site.com and links to the footer", async ({ page }) => {
  await page.goto("/portfolio");
  const end = page.locator("[data-portfolio-end]");
  await end.scrollIntoViewIfNeeded();
  await expect(end.getByText("Your project next.")).toBeVisible();
  await expect(end.locator("[data-address]")).toHaveText("your-site.com", { timeout: 4000 });
  await expect(end.getByRole("link", { name: "Start a project" })).toHaveAttribute("href", "#footer");
});

test("“See the full portfolio” on /services lands here", async ({ page }) => {
  await page.goto("/services");
  const link = page.getByRole("link", { name: /See the full portfolio/ });
  await link.scrollIntoViewIfNeeded();
  await link.click();
  await expect(page).toHaveURL(/\/portfolio$/);
  await expect(heading(page)).toContainText("Work");
});

test("a card whose top an instant jump skipped still reveals within 1.5 s", async ({ page }) => {
  await page.goto("/portfolio");
  await ready(page);
  await page.waitForTimeout(2500);
  // a card well down the grid (the last row, three columns wide)
  const last = cardOf(page, "ai-studio");
  await expect(last).not.toHaveAttribute("data-in", "");
  // land with the card's top above the viewport and its body in view
  await last.evaluate((el) => window.scrollTo(0, scrollY + el.getBoundingClientRect().bottom - 80));
  await expect(last).toHaveAttribute("data-in", "", { timeout: 1500 });
});

// Damian, 2026-12-01: the top row didn't appear on load, and a card didn't
// expand into its case study.
test("the top row of cards is shown on a fresh load, with no scroll", async ({ page }) => {
  await page.goto("/portfolio");
  await ready(page);
  const first = cards(page).first();
  await expect(first).toHaveAttribute("data-in", "", { timeout: 15_000 });
  await page.waitForTimeout(1600); // the wipe's own 1.1 s plus the stagger
  expect(await page.evaluate(() => scrollY)).toBe(0);
  // every card whose top starts in the first screen has finished its wipe
  const rows = await cards(page).evaluateAll((els) =>
    els
      .filter((el) => el.getBoundingClientRect().top < innerHeight * 0.9)
      .map((el) => [el.hasAttribute("data-in"), getComputedStyle(el.querySelector("[data-face]")).clipPath]),
  );
  expect(rows.length).toBeGreaterThan(0);
  for (const [inn, clip] of rows) {
    expect(inn).toBe(true);
    expect(clip).toBe("inset(0px)");
  }
});

test("clicking a card expands it into its case study (a zoom, no curtain)", async ({ page }) => {
  await page.addInitScript(() => {
    window.__vt = 0;
    window.__flights = [];
    const start = Document.prototype.startViewTransition;
    if (start)
      Document.prototype.startViewTransition = function (...args) {
        window.__vt++;
        return start.apply(this, args);
      };
    // Each zoom flight (components/transition/zoomFlight.js): its overlay joins the body.
    const watch = () =>
      new MutationObserver((ms) => {
        for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1 && n.classList.contains("zoom-flight")) window.__flights.push(n.dataset.zoomFlight);
      }).observe(document.body, { childList: true });
    if (document.body) watch();
    else document.addEventListener("DOMContentLoaded", watch);
  });
  await page.goto("/portfolio");
  await ready(page);
  const first = cards(page).first();
  await expect(first).toHaveAttribute("data-in", "", { timeout: 15_000 });
  await page.waitForTimeout(1600);
  await first.locator("a").click();
  await expect(page).toHaveURL(/\/work\/interact-district-3220$/, { timeout: 15_000 });
  // The zoom's flight, with no view transition.
  expect(await page.evaluate(() => window.__flights)).toEqual(["interact-district-3220"]);
  expect(await page.evaluate(() => window.__vt)).toBe(0);
  await expect(page.locator('img[data-zoom-target="interact-district-3220"]')).toBeInViewport();
});

// Damian, 2026-12-02: "it sometimes loads sometimes doesn't": the heading, the
// chips and the switch, and no cards under them, for good. A card read only
// the first entry of each IntersectionObserver callback. Arriving by the nav
// from a scrolled page, the grid mounts at the old scroll (its top row above
// the screen: "out") and the curtain then lands it at the top ("in"). When the
// main thread is busy (next dev, a slow device) both entries arrive in one
// callback, [out, in]: the card read "out" and never heard from its observer
// again. The init script holds every observer's deliveries for 400 ms, as a
// busy main thread does, so the two always arrive together.
const batchObservers = (page) =>
  page.addInitScript(() => {
    const Native = window.IntersectionObserver;
    window.IntersectionObserver = class extends Native {
      constructor(cb, opts) {
        let held = [];
        let timer = 0;
        super((entries, obs) => {
          held.push(...entries);
          if (timer) return;
          timer = setTimeout(() => {
            const batch = held;
            held = [];
            timer = 0;
            cb(batch, obs);
          }, 400);
        }, opts);
        this.disconnect = () => {
          clearTimeout(timer);
          timer = 0;
          held = [];
          Native.prototype.disconnect.call(this);
        };
      }
    };
    // Where the grid's first card was as the grid mounted.
    new MutationObserver((_, mo) => {
      const card = document.querySelector("[data-work-card]");
      if (!card || location.pathname !== "/portfolio") return;
      window.__mountedAbove = card.getBoundingClientRect().bottom <= 0;
      mo.disconnect();
    }).observe(document, { childList: true, subtree: true });
  });

test("arriving by the nav from a scrolled page, the top row lands (observer entries batched)", async ({ page }) => {
  test.setTimeout(60_000);
  await batchObservers(page);
  await page.goto("/");
  await page.waitForFunction(() => document.documentElement.dataset.transitions === "ready", null, { timeout: 20_000 });
  await expect(page.locator("[data-curtain]")).toHaveAttribute("data-curtain", "idle", { timeout: 15_000 });
  await page.evaluate(() => window.scrollTo({ top: 2600, behavior: "instant" }));
  await page.waitForTimeout(400);
  await page.evaluate(() => document.querySelector('[data-site-nav] a[href="/portfolio"]').click());
  await expect(page).toHaveURL(/\/portfolio$/, { timeout: 15_000 });
  await expect(page.locator("[data-curtain]")).toHaveAttribute("data-curtain", "idle", { timeout: 15_000 });
  // The order that lost the cards: mounted with the top row above the screen.
  expect(await page.evaluate(() => window.__mountedAbove)).toBe(true);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  const first = cards(page).first();
  await expect(first).toHaveAttribute("data-in", "", { timeout: 4000 });
  await page.waitForTimeout(1600);
  await expect(first.locator("[data-face]")).toHaveCSS("clip-path", "inset(0px)");
});

// The trace (as Home's arc cards, components/work/ArcScene.jsx): hovering or
// focusing a card traces an electric outline round it, clockwise from the top
// left, a small gap outside its edge; it traces in over 0.45 s and back out
// over 0.25 s. Reduced motion: it shows at once.
const trace = (card) => card.locator("[data-trace] rect");
const dashOffset = (card) => trace(card).evaluate((el) => parseFloat(getComputedStyle(el).strokeDashoffset));
async function risenFirst(page) {
  await page.goto("/portfolio");
  await ready(page);
  const first = cards(page).first();
  await expect(first).toHaveAttribute("data-in", "", { timeout: 15_000 });
  await page.waitForTimeout(1600);
  return first;
}

test("desktop: hovering a card traces its outline in, and leaving traces it back out", async ({ page, isMobile }) => {
  test.skip(isMobile, "hover is a desktop pointer");
  const first = await risenFirst(page);
  expect(await dashOffset(first)).toBe(1); // untraced at rest
  await expect(trace(first)).toHaveCSS("transition-duration", "0.25s");
  await first.locator("[data-face]").hover();
  await expect(trace(first)).toHaveCSS("transition-duration", "0.45s");
  await expect.poll(() => dashOffset(first), { timeout: 2000 }).toBe(0);
  // It sits just outside the card (gap ~1.6% of the width), never clipped.
  const geo = await first.evaluate((card) => {
    const face = card.querySelector("[data-face]").getBoundingClientRect();
    const svg = card.querySelector("[data-trace]");
    const box = svg.querySelector("rect").getBoundingClientRect();
    const clippers = [];
    for (let el = svg.parentElement; el && el !== document.documentElement; el = el.parentElement) {
      const cs = getComputedStyle(el);
      if (cs.overflowX === "visible" && cs.overflowY === "visible" && cs.clipPath === "none") continue;
      const r = el.getBoundingClientRect();
      if (box.left < r.left || box.right > r.right || box.top < r.top || box.bottom > r.bottom) clippers.push(el.tagName);
    }
    const sw = parseFloat(getComputedStyle(svg.querySelector("rect")).strokeWidth);
    return { gap: (face.left - box.left) / face.width, width: sw / face.width, top: face.top - box.top, clippers, stroke: getComputedStyle(svg.querySelector("rect")).stroke };
  });
  expect(geo.gap).toBeGreaterThan(0.012);
  expect(geo.gap).toBeLessThan(0.03);
  expect(geo.width).toBeGreaterThan(0.004);
  expect(geo.width).toBeLessThan(0.01);
  expect(geo.top).toBeGreaterThan(0);
  expect(geo.clippers).toEqual([]);
  expect(geo.stroke).toMatch(/^rgb\(/);
  await page.mouse.move(5, 5);
  await expect.poll(() => dashOffset(first), { timeout: 2000 }).toBe(1);
});

test("keyboard focus traces the card's outline too", async ({ page }) => {
  const first = await risenFirst(page);
  await viewButton(page, "List").focus();
  await page.keyboard.press("Tab");
  await expect(first.locator("a")).toBeFocused();
  await expect.poll(() => dashOffset(first), { timeout: 2000 }).toBe(0);
  // The trace is the ring: the site's own outline turns transparent here.
  await expect(first.locator("a")).toHaveCSS("outline-color", "rgba(0, 0, 0, 0)");
});

test("reduced motion: the trace shows at once", async ({ page, isMobile }) => {
  test.skip(isMobile, "hover is a desktop pointer");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/portfolio");
  await ready(page);
  const first = cards(page).first();
  // The site's reduced-motion rule makes every transition near-instant.
  const duration = await trace(first).evaluate((el) => parseFloat(getComputedStyle(el).transitionDuration));
  expect(duration).toBeLessThan(0.01);
  await first.locator("[data-face]").hover();
  await expect.poll(() => dashOffset(first), { timeout: 200 }).toBe(0);
});

// Damian, 2026-12-02: "there isn't a zoom btw in the portfolio page. zoom only
// works on the 'other projects' section": More projects' shots scale up on
// hover; /portfolio's didn't.
test("desktop: hovering a card zooms its shot, as More projects' do", async ({ page, isMobile }) => {
  test.skip(isMobile, "hover is a desktop pointer");
  const first = await risenFirst(page);
  // The scale is on the shot's <picture> (components/Shot.jsx): the zoom's
  // shared element, so it carries the transform. Tailwind's scale-* sets the
  // scale property, not transform.
  const img = first.locator("[data-face] picture");
  await expect(img).toHaveCSS("scale", "none");
  await first.locator("[data-face]").hover();
  await expect(img).toHaveCSS("scale", "1.02", { timeout: 2000 });
});
