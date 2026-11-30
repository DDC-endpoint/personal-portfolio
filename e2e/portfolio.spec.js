import { test, expect } from "@playwright/test";
import { trackErrors } from "./helpers";

// /portfolio (docs/v3/plan-phase-6.md → Task 5).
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
const CHIPS = [
  ["All", 8],
  ["Client", 4],
  ["Concept", 1],
  ["Personal", 3],
  // V5: every project is live. The chip still renders until Task 22's
  // grid takes its chips from visibleFilters(), which hides it.
  ["In progress", 0],
];

const cards = (page) => page.locator("[data-work-card]");
const shown = (page) => page.locator("[data-work-card]:not([hidden])");
const cardOf = (page, title) => cards(page).filter({ has: page.locator("h3", { hasText: title }) });
const chip = (page, name) => page.getByRole("group", { name: "Filter the work" }).getByRole("button", { name: new RegExp(`^${name}`) });
const viewButton = (page, name) => page.getByRole("group", { name: "View" }).getByRole("button", { name });
const ready = (page) => page.waitForFunction(() => document.querySelector("[data-work]")?.dataset.ready === "true");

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

test("rows further down still rise when reached, however long the visitor waits", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/portfolio");
  await ready(page);
  await page.waitForTimeout(15500); // past the pre-hydration failsafe
  const last = cardOf(page, "ai-studio");
  await expect(last).not.toHaveAttribute("data-in", "");
  expect(await last.evaluate((el) => getComputedStyle(el).opacity)).toBe("0");
  await last.scrollIntoViewIfNeeded();
  await expect(last).toHaveAttribute("data-in", "", { timeout: 4000 });
  await expect(last).toHaveCSS("opacity", "1", { timeout: 4000 });
});

test("hero: the count, the title and the lede", async ({ page }) => {
  await page.goto("/portfolio");
  await expect(page.locator("[data-work-count]")).toHaveText("08 live · 00 on the way");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("All work.");
  await expect(page.getByText("Client sites, concepts and my own tools, newest first.")).toBeVisible();
});

test("eight cards, newest first, with the chips' counts", async ({ page }) => {
  await page.goto("/portfolio");
  await expect(cards(page).locator("h3")).toHaveText(TITLES);
  for (const [name, n] of CHIPS) await expect(chip(page, name)).toHaveText(`${name}${n}`);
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
    await expect(shown(page).locator("h3")).toHaveText(titles);
    for (const [other] of CHIPS) if (other !== name) await expect(chip(page, other)).toHaveAttribute("aria-pressed", "false");
  }
});

test("List turns every card into a row, and Grid back", async ({ page, isMobile }) => {
  await page.goto("/portfolio");
  await ready(page);
  await expect(viewButton(page, "Grid")).toHaveAttribute("aria-pressed", "true");
  await viewButton(page, "List").click();
  await expect(viewButton(page, "List")).toHaveAttribute("aria-pressed", "true");
  await expect(viewButton(page, "Grid")).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("[data-work]")).toHaveAttribute("data-view", "list");
  await page.waitForTimeout(1200); // the morph
  const rows = await cards(page).evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      const f = el.querySelector("[data-frame]").getBoundingClientRect();
      return { w: r.width, h: r.height, fw: f.width };
    })
  );
  const width = await page.locator("[data-work]").evaluate((el) => el.clientWidth);
  for (const r of rows) {
    expect(r.w).toBeGreaterThan(width * 0.95); // full-width rows
    expect(r.fw).toBeLessThan(isMobile ? 100 : 140); // a thumbnail
  }
  // Rows: number, name, first tag (desktop), year and ↗; no blurb.
  const aloys = cardOf(page, "Aloys Travels");
  await expect(aloys.locator("[data-blurb]")).toBeHidden();
  if (!isMobile) await expect(aloys.locator("[data-tags] > :visible")).toHaveText(["Client Work"]);
  await viewButton(page, "Grid").click();
  await expect(page.locator("[data-work]")).toHaveAttribute("data-view", "grid");
  await page.waitForTimeout(1200);
  await expect(aloys.locator("[data-blurb]")).toBeVisible();
});

test("live cards open in a new tab, This Portfolio goes Home", async ({ page }) => {
  await page.goto("/portfolio");
  const aloys = cardOf(page, "Aloys Travels").getByRole("link");
  await expect(aloys).toHaveAttribute("href", "https://aloys-travels.com/");
  await expect(aloys).toHaveAttribute("target", "_blank");
  await expect(aloys).toHaveAttribute("rel", /noopener/);
  const self = cardOf(page, "This Portfolio").getByRole("link");
  await expect(self).toHaveAttribute("href", "/");
  await expect(self).not.toHaveAttribute("target", /.*/);
  // ai-studio went live (V5, 2026-11-30).
  const studio = cardOf(page, "ai-studio").getByRole("link");
  await expect(studio).toHaveAttribute("href", "https://studio.damiandc.com/");
  await expect(studio).toHaveAttribute("target", "_blank");
});

test("the address bar types; the live dot only on live cards", async ({ page }) => {
  await page.goto("/portfolio");
  const address = cardOf(page, "Interact District 3220").locator("[data-address]");
  // It starts empty and types in once the card lands.
  await expect.poll(() => address.textContent(), { timeout: 4000 }).toMatch(/^.{1,23}$/);
  await expect(address).toHaveText("interactdistrict3220.org", { timeout: 4000 });
  // Every project is live now (V5): every card has the dot.
  for (const t of TITLES) await expect(cardOf(page, t).locator("[data-status]")).toHaveAttribute("data-live", "true");
});

// Nothing is in progress (V5), so no card shows the build loop: ai-studio
// shows its supplied screenshot. UpcomingBuild stays for the next one.
test("no build loop while nothing is upcoming; ai-studio shows its shot", async ({ page }) => {
  await page.goto("/portfolio");
  await expect(page.locator("[data-build]")).toHaveCount(0);
  await expect(cardOf(page, "ai-studio").locator("[data-preview]")).toHaveAttribute("src", /^\/projects\/ai-studio\.webp(\?v=\w+)?$/);
});

test("the loops run only on screen", async ({ page }) => {
  await page.goto("/portfolio");
  await ready(page);
  // The live dot's pulse (the build loop's test went with the last upcoming
  // card, V5): the last card's dot sleeps at the top and runs once reached.
  const last = cardOf(page, "ai-studio");
  const state = () => last.locator("[data-status]").evaluate((el) => getComputedStyle(el).animationPlayState);
  await page.evaluate(() => scrollTo(0, 0));
  await expect(last).toHaveAttribute("data-onscreen", "false");
  expect(await state()).toBe("paused");
  await last.scrollIntoViewIfNeeded();
  await expect(last).toHaveAttribute("data-onscreen", "true");
  expect(await state()).toBe("running");
  const dot = cardOf(page, "Aloys Travels").locator("[data-status]");
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await expect(cardOf(page, "Aloys Travels")).toHaveAttribute("data-onscreen", "false");
  expect(await dot.evaluate((el) => getComputedStyle(el).animationPlayState)).toBe("paused");
});

// Damian, 2026-10-30: no scroll-through preview (its swap to the full-page
// capture flashed). A card shows its site's top screenshot, still, whether a
// pointer rests on it or it sits at the centre of a phone's screen.
test("a card's screenshot stays its top shot, still, under a resting pointer or at the centre", async ({ page, isMobile }) => {
  await page.goto("/portfolio");
  await ready(page);
  const card = cardOf(page, "Aloys Travels");
  const img = card.locator("[data-preview]");
  if (isMobile) await card.evaluate((el) => el.scrollIntoView({ block: "center" }));
  else {
    const box = await card.locator("[data-frame]").boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  }
  await page.waitForTimeout(1500);
  await expect(img).toHaveAttribute("src", /^\/projects\/aloys-travels\.webp(\?v=\w+)?$/);
  // No pan and no zoom: the card lifts, its shot stays still (Damian, 2026-11-15).
  expect(await img.evaluate((el) => getComputedStyle(el).transform)).toBe("none");
});

test("the end card types your-site.com and links to Contact", async ({ page }) => {
  await page.goto("/portfolio");
  const end = page.locator("[data-portfolio-end]");
  await end.scrollIntoViewIfNeeded();
  await expect(end.getByText("Your project next.")).toBeVisible();
  await expect(end.locator("[data-address]")).toHaveText("your-site.com", { timeout: 4000 });
  await expect(end.getByRole("link", { name: "Start a project" })).toHaveAttribute("href", "/#contact");
});

test("reduced motion: everything in place", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/portfolio");
  await ready(page);
  await expect(cardOf(page, "Aloys Travels").locator("[data-address]")).toHaveText("aloys-travels.com");
  for (const t of TITLES) {
    await expect(cardOf(page, t)).toHaveCSS("opacity", "1");
    await expect(cardOf(page, t)).toHaveCSS("transform", "none");
  }
  expect(await cardOf(page, "Aloys Travels").locator("[data-status]").evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
  // Filters change instantly.
  await chip(page, "Concept").click();
  await expect(shown(page).locator("h3")).toHaveText(["Kahatagaha Graphite"]);
});

test("without JS: all eight cards, no chips or view switch", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/portfolio");
  await expect(cards(page).locator("h3")).toHaveText(TITLES);
  for (const t of TITLES) await expect(cardOf(page, t)).toBeVisible();
  await expect(page.getByRole("group", { name: "Filter the work" })).toBeHidden();
  await expect(page.getByRole("group", { name: "View" })).toBeHidden();
  await expect(cardOf(page, "Aloys Travels").locator("[data-address]")).toHaveText("aloys-travels.com");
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

// Grid hover (Damian, 2026-11-15): a linked card's window lifts on a deeper
// shadow and its name turns electric. (Upcoming cards stay; none exist now,
// V5, so ai-studio, the last card, lifts too.)
test("grid hover lifts a live card", async ({ page, isMobile }) => {
  test.skip(isMobile, "pointer hover");
  await page.goto("/portfolio");
  await ready(page);
  const look = (t) =>
    cardOf(page, t).evaluate((el) => ({
      lift: getComputedStyle(el.querySelector("[data-frame] > div")).transform,
      title: getComputedStyle(el.querySelector("h3")).color,
    }));
  expect((await look("Aloys Travels")).lift).toBe("none");
  const box = await cardOf(page, "Aloys Travels").locator("[data-frame]").boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await expect.poll(async () => (await look("Aloys Travels")).lift).toBe("matrix(1, 0, 0, 1, 0, -6)");
  await expect.poll(async () => (await look("Aloys Travels")).title).toBe("rgb(37, 99, 235)");
  const last = cardOf(page, "ai-studio");
  await last.scrollIntoViewIfNeeded();
  const lb = await last.locator("[data-frame]").boundingBox();
  await page.mouse.move(lb.x + lb.width / 2, lb.y + lb.height / 2);
  await expect.poll(async () => (await look("ai-studio")).lift).toBe("matrix(1, 0, 0, 1, 0, -6)");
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

test("“See the full portfolio” on /services lands here", async ({ page }) => {
  await page.goto("/services");
  const link = page.getByRole("link", { name: /See the full portfolio/ });
  await link.scrollIntoViewIfNeeded();
  await link.click();
  await expect(page).toHaveURL(/\/portfolio$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("All work.");
});
