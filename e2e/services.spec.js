import { test, expect } from "@playwright/test";
import { trackErrors } from "./helpers";
import { SERVICES as SERVICES_LIST, FAQS as FAQS_LIST, STEPS as STEPS_LIST } from "../lib/services.js";

const squash = (s) => s.replace(/\s+/g, " ").trim();

test("FAQ JSON-LD matches the page", async ({ page }) => {
  await page.goto("/services");
  const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
  const faq = blocks.map((b) => JSON.parse(b)).find((d) => d["@type"] === "FAQPage");
  expect(faq).toBeTruthy();

  const items = page.locator("#faq details");
  await expect(items).toHaveCount(faq.mainEntity.length);
  for (let i = 0; i < faq.mainEntity.length; i++) {
    // The summary also holds the "+" toggle; the question is its text node.
    const q = await items.nth(i).locator("summary").evaluate((el) => el.firstChild.textContent);
    const a = await items.nth(i).locator("p").textContent();
    expect(faq.mainEntity[i].name).toBe(squash(q));
    expect(faq.mainEntity[i].acceptedAnswer.text).toBe(squash(a));
  }
});

// Scrambling text lives in an aria-hidden span; a static sr-only copy carries the name.
const scrambling = (el) => el.locator('[aria-hidden="true"]').first();

test.describe("motion basics (desktop)", () => {
  test.skip(({ isMobile }) => isMobile);

  test("section labels decode", async ({ page }) => {
    await page.goto("/services");
    const labels = page.locator(".section-label", { hasText: "§" });
    await expect(labels).toHaveCount(5);
    for (let i = 0; i < 5; i++) {
      const label = labels.nth(i);
      const final = (await label.locator(".sr-only").textContent()) ?? "";
      await expect(label.locator("[data-letters]")).toHaveCount(1);
      await label.scrollIntoViewIfNeeded();
      await expect(label.locator("[data-letters]")).toHaveText(final, { timeout: 3000 });
    }
  });

  test("a section label scrambles before it settles", async ({ page }) => {
    await page.goto("/services");
    const label = page.locator("#faq .section-label");
    await label.scrollIntoViewIfNeeded();
    await expect.poll(() => label.getAttribute("aria-busy"), { timeout: 3000 }).toBe("true");
    await expect(label.locator("[data-letters]")).toHaveText("§ 04 — FAQ", { timeout: 1500 });
  });

  test("mono buttons scramble without moving", async ({ page }) => {
    await page.goto("/services");
    const buttons = [
      page.locator("#top a[href^='https://wa.me']"),
      page.locator("#top a[href^='mailto:']"),
    ];
    for (const b of buttons) {
      await expect(b).toBeVisible();
      const label = scrambling(b);
      const final = await label.innerText();
      const widths = [];
      await b.hover();
      let changed = false;
      for (let i = 0; i < 10; i++) {
        widths.push((await b.boundingBox()).width);
        if ((await label.innerText()) !== final) changed = true;
        await page.waitForTimeout(20);
      }
      expect(changed, final).toBe(true);
      expect(Math.max(...widths) - Math.min(...widths), final).toBeLessThanOrEqual(0.5);
      // the arrow sits outside the scrambling span
      expect(await label.innerText()).not.toMatch(/[→↗]/);
      await page.mouse.move(0, 0);
    }
  });

  test("underlined links don't scramble", async ({ page }) => {
    await page.goto("/services");
    const links = [page.locator('header nav a[href="/portfolio"]'), page.locator("#recent a.link-line").first()];
    for (const l of links) {
      await l.scrollIntoViewIfNeeded();
      await l.hover();
      const seen = new Set();
      for (let i = 0; i < 10; i++) {
        seen.add(await l.innerText());
        await page.waitForTimeout(30);
      }
      expect(seen.size).toBe(1);
    }
  });
});

// § 02 How it works (revisions R11): a four-column step band under one electric
// line that draws as the section scrolls in. No pin, no sticky counter.
const steps = (page) => page.locator("#process [data-step]");
const stepLine = (page) => page.locator("#process [data-step-line]");

// The drawn fraction of the electric line: its scale along the band's axis
// (x on desktop, y when stacked); "none" is fully drawn.
const drawnOf = (page) =>
  stepLine(page).evaluate((el) => {
    const t = getComputedStyle(el).transform;
    if (t === "none") return 1;
    const m = new DOMMatrix(t);
    return Math.min(m.a, m.d); // the scaled axis is below 1, the other stays 1
  });

// Scrolls so the band's top sits at `frac` of the viewport height.
const bandAt = (page, frac) =>
  page.evaluate((f) => {
    const r = document.querySelector("#process [data-steps]").getBoundingClientRect();
    window.scrollTo(0, scrollY + r.top - f * innerHeight);
  }, frac);

test.describe("How it works (desktop)", () => {
  test.skip(({ isMobile }) => isMobile);

  test("four steps in one row, equal tops, in order", async ({ page }) => {
    await page.goto("/services");
    await expect(steps(page)).toHaveCount(4);
    const boxes = await steps(page).evaluateAll((els) => els.map((el) => el.getBoundingClientRect()));
    for (const b of boxes) expect(Math.abs(b.top - boxes[0].top)).toBeLessThanOrEqual(4);
    for (let i = 1; i < 4; i++) expect(boxes[i].left).toBeGreaterThan(boxes[i - 1].left + 100);
    for (const [i, s] of STEPS_LIST.entries()) {
      await expect(steps(page).nth(i)).toContainText(s.n);
      await expect(steps(page).nth(i)).toContainText(s.title);
      await expect(steps(page).nth(i)).toContainText(s.desc);
    }
  });

  test("the line's drawn length grows while scrolling in", async ({ page }) => {
    await page.goto("/services");
    await bandAt(page, 1.05);
    await expect.poll(() => drawnOf(page), { timeout: 4000 }).toBeLessThan(0.1);
    await bandAt(page, 0.6);
    await page.waitForTimeout(900);
    const mid = await drawnOf(page);
    expect(mid).toBeGreaterThan(0.05);
    expect(mid).toBeLessThan(0.98);
    await bandAt(page, 0.1);
    await expect.poll(() => drawnOf(page), { timeout: 4000 }).toBeGreaterThan(0.97);
  });
});

test("How it works has no sticky counter and pins nothing", async ({ page }) => {
  await page.goto("/services");
  await expect(page.locator("[data-step-counter]")).toHaveCount(0);
  const sticky = await page.locator("#process *").evaluateAll((els) => els.filter((el) => getComputedStyle(el).position === "sticky").length);
  expect(sticky).toBe(0);
});

test("on phones the steps stack and the line runs vertically", async ({ page, isMobile }) => {
  test.skip(!isMobile);
  await page.goto("/services");
  const boxes = await steps(page).evaluateAll((els) => els.map((el) => el.getBoundingClientRect()));
  for (let i = 1; i < 4; i++) expect(boxes[i].top).toBeGreaterThan(boxes[i - 1].bottom - 1);
  const line = await stepLine(page).evaluate((el) => {
    return { w: el.offsetWidth, h: el.offsetHeight }; // layout size: the scale doesn't change it
  });
  expect(line.h).toBeGreaterThan(line.w * 10);
  await bandAt(page, 0.1);
  await expect.poll(() => drawnOf(page), { timeout: 4000 }).toBeGreaterThan(0.97);
});

test("reduced motion: the line is fully drawn and the steps are in place", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/services");
  await page.locator("#process").scrollIntoViewIfNeeded();
  expect(await drawnOf(page)).toBe(1);
  await expect(steps(page)).toHaveCount(4);
  for (const s of await steps(page).all()) await expect(s).toBeVisible();
});

test.describe("How it works without JS", () => {
  test.use({ javaScriptEnabled: false });
  test("shows the finished line and every step", async ({ page }) => {
    await page.goto("/services");
    await expect(stepLine(page)).toBeVisible();
    expect(await drawnOf(page)).toBe(1);
    for (const s of await steps(page).all()) await expect(s).toBeVisible();
  });
});

test("no other section label pins", async ({ page, isMobile }) => {
  test.skip(isMobile);
  for (const [path, ids] of [["/services", ["top", "what-i-do", "process", "recent", "faq", "start"]], ["/", ["about"]]]) {
    await page.goto(path);
    for (const id of ids) {
      const sticky = await page.locator(`#${id} *`).evaluateAll((els) => els.filter((el) => getComputedStyle(el).position === "sticky").length);
      expect(sticky, `#${id}`).toBe(0);
    }
  }
});


// § 03 Recent work: full-width editorial rows (Damian), each a browser frame
// beside its number, title, tag, blurb and "Visit the site" link, swapping
// sides down the list. V5 (Task 26): the screenshot is a plain image (no
// decode) that zooms into the project's case study; the text link still
// visits the live site. The text side always shows.
const workCards = (page) => page.locator("#recent [data-card]");
const rowLinks = (page) => page.locator("#recent [data-row-link]");
const SLUGS = ["portfolio", "interact-district-3220", "spades-solutions", "aloys-travels", "danella-de-cruz"];

test("recent work: five rows in order with the right links", async ({ page }) => {
  await page.goto("/services");
  const cards = workCards(page);
  await expect(cards).toHaveCount(5);
  await expect(cards.locator("[data-row-n]")).toHaveText(["01", "02", "03", "04", "05"]);
  await expect(cards.locator("[data-row-title]")).toHaveText(["This Portfolio", "Interact District 3220", "Spades Solutions", "Aloys Travels", "Danella De Cruz"]);
  const HREFS = ["/", "https://www.interactdistrict3220.org/", "https://ddc-endpoint.github.io/spades-solutions/index.html", "https://aloys-travels.com/", "https://danelladc.com"];
  const links = rowLinks(page);
  expect(await links.evaluateAll((els) => els.map((el) => el.getAttribute("href")))).toEqual(HREFS);
  await expect(links.first()).not.toHaveAttribute("target", /.*/);
  for (const i of [1, 2, 3, 4]) {
    await expect(links.nth(i)).toHaveAttribute("target", "_blank");
    await expect(links.nth(i)).toHaveAttribute("rel", /noopener/);
  }
  await expect(links.first()).toContainText("This Portfolio, 2026 (portfolio home)");
  await expect(links.nth(3)).toContainText("Aloys Travels, 2026 (opens in a new tab)");
  // Every shot links to its case study (the zoom), hidden from keyboards and
  // screen readers as a duplicate of the text link.
  const shots = page.locator("#recent a[data-row-frame]");
  expect(await shots.evaluateAll((els) => els.map((el) => el.getAttribute("href")))).toEqual(SLUGS.map((s) => `/work/${s}`));
  expect(await shots.evaluateAll((els) => els.map((el) => el.dataset.zoom))).toEqual(SLUGS);
  for (const a of await shots.all()) {
    await expect(a).toHaveAttribute("tabindex", "-1");
    await expect(a).toHaveAttribute("aria-hidden", "true");
  }
  // The shot is the case study's hero (or, in dev, the card's webp): a plain image.
  for (const [i, s] of SLUGS.entries()) {
    const src = await cards.nth(i).locator("img").getAttribute("src");
    expect(src).toMatch(new RegExp(`/projects/${s}(/hero)?[^/]*\\.webp`));
  }
  // The rows themselves aren't links.
  expect(await cards.evaluateAll((els) => els.map((el) => el.tagName))).toEqual(Array(5).fill("ARTICLE"));
});

test("recent work: no decode anywhere (no data-decode, canvas or skeleton)", async ({ page }) => {
  await page.goto("/services");
  await expect(workCards(page)).toHaveCount(5);
  await expect(page.locator("#recent [data-decode]")).toHaveCount(0);
  await expect(page.locator("#recent canvas")).toHaveCount(0);
  await expect(page.locator("#recent [data-skeleton]")).toHaveCount(0);
  // Resting over a shot changes nothing.
  const card = workCards(page).nth(3);
  await card.scrollIntoViewIfNeeded();
  const box = await card.locator("[data-shot-area]").boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(600);
  await expect(page.locator("#recent [data-decode]")).toHaveCount(0);
});

test("recent work: reduced motion shows every shot, unclipped", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/services");
  const ops = await workCards(page).locator("img").evaluateAll((els) => els.map((el) => getComputedStyle(el).opacity));
  expect(ops).toEqual(["1", "1", "1", "1", "1"]);
  const clips = await workCards(page).locator("[data-enter]").evaluateAll((els) => els.map((el) => getComputedStyle(el).clipPath));
  expect(clips).toEqual(Array(5).fill("none"));
});

test("recent work: a shot lands through a mask wipe once it is in view", async ({ page }) => {
  await page.goto("/services");
  const wipe = workCards(page).nth(4).locator("[data-enter='mask']");
  await expect(wipe).toHaveCount(1);
  // Out of view: hidden under js (the start state).
  expect(await wipe.evaluate((el) => getComputedStyle(el).clipPath)).toMatch(/^inset\(0px 0px 100%/);
  await workCards(page).nth(4).scrollIntoViewIfNeeded();
  await expect(wipe).toHaveAttribute("data-in", "", { timeout: 8000 });
  await expect.poll(() => wipe.evaluate((el) => getComputedStyle(el).clipPath), { timeout: 4000 }).toBe("inset(0px)");
});

test.describe("recent work (desktop)", () => {
  test.skip(({ isMobile }) => isMobile);

  test("rows span the full width and swap sides", async ({ page }) => {
    await page.goto("/services");
    // The page's width: the window less the scrollbar's room (globals.css →
    // scrollbar-gutter).
    const vw = await page.evaluate(() => document.body.getBoundingClientRect().width);
    for (let i = 0; i < 5; i++) {
      const row = workCards(page).nth(i);
      const box = await row.boundingBox();
      expect(Math.round(box.x)).toBe(40);
      expect(Math.round(box.width)).toBe(vw - 80);
      const frame = await row.locator("[data-shot-area]").boundingBox();
      const text = await row.locator("[data-row-title]").boundingBox();
      // Damian: a bit shorter than the first cut (a 7-column frame, ~480 px tall here).
      expect(frame.height).toBeLessThan(430);
      if (i % 2 === 0) expect(frame.x).toBeLessThan(text.x);
      else expect(frame.x).toBeGreaterThan(text.x);
    }
  });

  test("the text side shows without hover", async ({ page }) => {
    await page.goto("/services");
    const row = workCards(page).nth(3);
    await row.scrollIntoViewIfNeeded();
    await page.mouse.move(5, 5);
    await expect(row.locator("[data-row-blurb]")).toBeVisible();
    await expect.poll(() => row.locator("[data-row-blurb]").evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
    await expect(row.getByText("Travel site")).toBeVisible();
  });

  test("each row's Visit link is the electric pill, as on the case studies", async ({ page }) => {
    await page.goto("/services");
    await expect(page.locator("#recent [data-visit-live]")).toHaveCount(5);
    const link = rowLinks(page).nth(3);
    await expect(link).toHaveAttribute("data-visit-live", "");
    await expect(link).toContainText("Visit live");
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    await expect(link.locator(".sr-only")).toHaveText(/opens in a new tab/);
    expect(await link.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(37, 99, 235)");
    // the portfolio's own row stays in this tab
    await expect(rowLinks(page).first()).toContainText("See the portfolio");
    await expect(rowLinks(page).first()).not.toHaveAttribute("target", /.*/);
  });

  test("a shot is at most 55% of the viewport height at 1440x900", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/services");
    for (let i = 0; i < 5; i++) {
      const box = await workCards(page).nth(i).locator("[data-tilt-host]").boundingBox();
      expect(box.height).toBeLessThanOrEqual(900 * 0.55);
    }
  });

  test("hover tilts the frame toward the cursor (max 6deg) and lifts it, then settles back", async ({ page }) => {
    await page.goto("/services");
    const row = workCards(page).nth(1);
    await row.scrollIntoViewIfNeeded();
    const tilt = row.locator("[data-tilt]");
    const host = row.locator("[data-tilt-host]");
    const tf = () => tilt.evaluate((el) => getComputedStyle(el).transform);
    expect(await tf()).toBe("none");
    const box = await host.boundingBox();
    await page.mouse.move(box.x + box.width * 0.9, box.y + box.height * 0.15);
    await expect.poll(tf).toMatch(/^matrix3d/);
    // transform comes from the inline style: rotateY positive (right), rotateX positive (cursor above)
    const inline = await tilt.evaluate((el) => el.style.transform);
    const [rx, ry] = [/rotateX\((-?[\d.]+)deg\)/, /rotateY\((-?[\d.]+)deg\)/].map((r) => Number(inline.match(r)[1]));
    expect(ry).toBeGreaterThan(0);
    expect(rx).toBeGreaterThan(0);
    expect(Math.max(Math.abs(rx), Math.abs(ry))).toBeLessThanOrEqual(6);
    expect(inline).toMatch(/translate3d\(0(px)?, -8px, 0(px)?\)/); // a lift
    await page.mouse.move(box.x + box.width * 0.1, box.y + box.height * 0.85);
    await expect.poll(async () => Number((await tilt.evaluate((el) => el.style.transform)).match(/rotateY\((-?[\d.]+)deg\)/)[1])).toBeLessThan(0);
    await page.mouse.move(5, 5);
    await expect.poll(tf).toBe("none");
  });

  test("a pointer that arrives and rests still tilts; pointerdown untilts at once", async ({ page }) => {
    await page.goto("/services");
    const row = workCards(page).nth(1);
    await row.scrollIntoViewIfNeeded();
    const tilt = row.locator("[data-tilt]");
    const box = await row.locator("[data-tilt-host]").boundingBox();
    await page.mouse.move(0, 0);
    await page.mouse.move(box.x + box.width * 0.85, box.y + box.height * 0.2); // one move: the enter
    await expect.poll(() => tilt.evaluate((el) => getComputedStyle(el).transform)).toMatch(/^matrix3d/);
    await page.mouse.down();
    // no waiting: the computed transform is already untilted
    expect(await tilt.evaluate((el) => getComputedStyle(el).transform)).toBe("none");
    await page.mouse.up();
  });

  test("reduced motion: the frame never tilts", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/services");
    const row = workCards(page).nth(1);
    await row.scrollIntoViewIfNeeded();
    const box = await row.locator("[data-tilt-host]").boundingBox();
    await page.mouse.move(box.x + box.width * 0.9, box.y + box.height * 0.15);
    await page.waitForTimeout(600);
    expect(await row.locator("[data-tilt]").evaluate((el) => getComputedStyle(el).transform)).toBe("none");
  });

  test("keyboard focus on a Visit pill lifts its frame without a tilt", async ({ page }) => {
    await page.goto("/services");
    const row = workCards(page).nth(2);
    await row.scrollIntoViewIfNeeded();
    await rowLinks(page).nth(1).focus();
    await page.keyboard.press("Tab"); // focus-visible needs a key
    await expect(rowLinks(page).nth(2)).toBeFocused();
    await expect.poll(() => row.locator("[data-tilt]").evaluate((el) => getComputedStyle(el).transform)).toMatch(/^matrix\(1, 0, 0, 1, 0, -8\)/);
  });
  test("keyboard reaches every row's link in order, and Enter opens it", async ({ page }) => {
    await page.goto("/services");
    await page.locator("#recent a.link-line").first().focus();
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press("Tab");
      await expect(rowLinks(page).nth(i)).toBeFocused();
    }
    await rowLinks(page).first().focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/$/);
  });
});

test("on phones each row is its frame, then its text", async ({ page, isMobile }) => {
  test.skip(!isMobile);
  await page.goto("/services");
  for (let i = 0; i < 5; i++) {
    const row = workCards(page).nth(i);
    const frame = await row.locator("[data-shot-area]").boundingBox();
    const title = await row.locator("[data-row-title]").boundingBox();
    expect(title.y).toBeGreaterThan(frame.y + frame.height);
  }
});

// The zoom (Task 25): a shot zooms into its case study with no curtain, and
// Back returns to /services.
test.describe("recent work zoom (desktop)", () => {
  test.skip(({ isMobile }) => isMobile);

  test("clicking a shot zooms into its case study (curtain idle), and Back returns to /services", async ({ page }) => {
    const errors = trackErrors(page);
    await page.addInitScript(() => {
      window.__vt = [];
      const start = Document.prototype.startViewTransition;
      if (!start) return;
      Document.prototype.startViewTransition = function (arg) {
        window.__vt.push(Array.from(arg?.types ?? []));
        return start.call(this, arg);
      };
    });
    await page.goto("/services");
    await expect(page.locator(".morph-loader")).toHaveCount(0, { timeout: 15_000 });
    await page.waitForFunction(() => document.documentElement.dataset.transitions === "ready", null, { timeout: 20_000 });
    await expect(page.locator("[data-curtain]")).toHaveAttribute("data-curtain", "idle", { timeout: 10_000 });
    const card = workCards(page).nth(3);
    await card.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1500); // its wipe has finished
    const y = await page.evaluate(() => scrollY);
    await page.evaluate(() => {
      const c = document.querySelector("[data-curtain]");
      window.__curtain = [c.dataset.curtain];
      window.__marker = 1;
      new MutationObserver(() => {
        if (window.__curtain.at(-1) !== c.dataset.curtain) window.__curtain.push(c.dataset.curtain);
      }).observe(c, { attributes: true, attributeFilter: ["data-curtain"] });
    });
    await card.locator("[data-shot-area]").click();
    await expect(page).toHaveURL(/\/work\/aloys-travels$/, { timeout: 15_000 });
    await expect(page.getByRole("heading", { level: 1, name: "Aloys Travels", exact: true })).toHaveCount(1);
    await page.waitForTimeout(900);
    expect(await page.evaluate(() => window.__curtain)).toEqual(["idle"]);
    expect(await page.evaluate(() => window.__marker)).toBe(1); // a client-side change
    expect(await page.evaluate(() => window.__vt.some((t) => t.includes("zoom")))).toBe(true);
    await page.goBack();
    await expect(page).toHaveURL(/\/services$/);
    await expect(workCards(page).nth(3)).toBeInViewport();
    expect(Math.abs((await page.evaluate(() => scrollY)) - y)).toBeLessThanOrEqual(4);
    expect(await page.evaluate(() => window.__curtain)).toEqual(["idle"]);
    expect(errors).toEqual([]);
  });
});

// Headings use the cursor wipe (Task 26): WipeLines, not SplitLines.
test("section headings use the cursor wipe", async ({ page }) => {
  await page.goto("/services");
  await expect(page.locator("#top h1 [data-wipe]")).toHaveCount(1);
  for (const id of ["what-i-do", "recent", "faq"]) await expect(page.locator(`#${id} h2[data-wipe]`)).toHaveCount(1);
});

// § 01 (revisions R11): seven compact raised cards in a 3-column grid under two
// mono group headings. The cards rise in 110 ms apart; their text comes with
// them (no per-card wipe or decode).
const offers = (page) => page.locator("#what-i-do [data-offer]");

test("seven offer cards in two groups (4 + 3) under their headings", async ({ page }) => {
  await page.goto("/services");
  const groups = page.locator("#what-i-do [data-offer-group]");
  await expect(groups).toHaveCount(2);
  await expect(groups.nth(0).locator("h3")).toContainText("BUILD");
  await expect(groups.nth(0).locator("h3")).toContainText("01–04");
  await expect(groups.nth(1).locator("h3")).toContainText("SEARCH & AI");
  await expect(groups.nth(1).locator("h3")).toContainText("05–07");
  await expect(groups.nth(0).locator("[data-offer]")).toHaveCount(4);
  await expect(groups.nth(1).locator("[data-offer]")).toHaveCount(3);
  await expect(offers(page)).toHaveCount(SERVICES_LIST.length);
});

test("the offer cards rise in a stagger, 110 ms apart, with no per-card wipe or decode", async ({ page }) => {
  await page.goto("/services");
  await expect(offers(page)).toHaveCount(SERVICES_LIST.length);
  const rise = page.locator("#what-i-do [data-enter='rise'][data-offer]");
  await expect(rise).toHaveCount(SERVICES_LIST.length);
  const delays = await rise.evaluateAll((els) => els.map((el) => el.style.getPropertyValue("--in-delay")));
  expect(delays).toEqual(["0ms", "110ms", "220ms", "0ms", "0ms", "110ms", "220ms"]);
  await expect(page.locator("#what-i-do [data-offer] [data-decode], #what-i-do [data-offer] [data-wipe], #what-i-do [data-enter='mask']")).toHaveCount(0);
  const last = rise.nth(SERVICES_LIST.length - 1);
  await last.scrollIntoViewIfNeeded();
  await expect(last).toHaveAttribute("data-in", "", { timeout: 8000 });
});

test("the prices and copy still match lib/services.js", async ({ page }) => {
  await page.goto("/services");
  for (const [i, s] of SERVICES_LIST.entries()) {
    const card = offers(page).nth(i);
    await expect(card).toContainText(s.n);
    await expect(card).toContainText(s.title);
    await expect(card).toContainText(s.desc);
    for (const it of s.includes) await expect(card).toContainText(it);
    await expect(card).toContainText(s.fromLKR);
    await expect(card).toContainText(s.fromUSD);
    await expect(card).toContainText(s.turnaround);
  }
});

test("desktop: three cards share a row, each under 60% of the viewport", async ({ page, isMobile }) => {
  test.skip(isMobile);
  await page.goto("/services");
  const vh = page.viewportSize().height;
  const boxes = await offers(page).evaluateAll((els) => els.map((el) => el.getBoundingClientRect()));
  for (const i of [1, 2]) expect(Math.abs(boxes[i].top - boxes[0].top)).toBeLessThanOrEqual(1);
  expect(boxes[3].top).toBeGreaterThan(boxes[0].bottom - 1); // the fourth wraps to a second row
  expect(Math.abs(boxes[5].top - boxes[4].top)).toBeLessThanOrEqual(1); // SEARCH & AI starts a fresh row of three
  expect(Math.abs(boxes[6].top - boxes[4].top)).toBeLessThanOrEqual(1);
  for (const b of boxes) expect(b.height).toBeLessThan(0.6 * vh);
});

test("phones: one card at a time, each under 75% of the viewport", async ({ page, isMobile }) => {
  test.skip(!isMobile);
  await page.goto("/services");
  const vh = page.viewportSize().height;
  const boxes = await offers(page).evaluateAll((els) => els.map((el) => el.getBoundingClientRect()));
  for (let i = 1; i < boxes.length; i++) expect(boxes[i].top).toBeGreaterThan(boxes[i - 1].bottom - 1);
  for (const b of boxes) expect(b.height).toBeLessThan(0.75 * vh);
});

test.describe("offer card hover (desktop)", () => {
  test.skip(({ isMobile }) => isMobile);
  const probe = (card) =>
    card.evaluate((el) => {
      const cs = getComputedStyle(el.querySelector("[data-offer-body]"));
      // Tailwind lifts with the `translate` property, which `transform` doesn't report.
      return { transform: `${cs.transform}|${cs.translate}`, lift: parseFloat(cs.translate.split(" ")[1] || "0") || 0, border: cs.borderTopColor };
    });

  test("hover lifts the card and gives it an electric edge", async ({ page }) => {
    await page.goto("/services");
    const card = offers(page).nth(1);
    await card.scrollIntoViewIfNeeded();
    await expect(card).toHaveAttribute("data-in", "", { timeout: 8000 });
    await page.waitForTimeout(1300);
    const rest = await probe(card);
    await card.hover();
    await page.waitForTimeout(500);
    const over = await probe(card);
    expect(over.transform).not.toBe(rest.transform);
    expect(over.lift).toBeLessThan(-1);
    expect(over.border).not.toBe(rest.border);
    expect(over.border).toBe("rgb(37, 99, 235)");
  });

  test("reduced motion: the card does not lift on hover", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/services");
    const card = offers(page).nth(1);
    await card.scrollIntoViewIfNeeded();
    await card.hover();
    await page.waitForTimeout(500);
    expect((await probe(card)).lift).toBe(0);
  });

  test("keyboard focus within a card shows a visible state", async ({ page }) => {
    await page.goto("/services");
    const card = offers(page).nth(2);
    const body = card.locator("[data-offer-body]");
    await card.scrollIntoViewIfNeeded();
    await expect(card).toHaveAttribute("data-in", "", { timeout: 8000 }); // the card has settled, so a re-render can't drop the probe
    await body.evaluate((el) => {
      const b = document.createElement("button");
      b.textContent = "probe";
      el.appendChild(b);
    });
    await body.locator("button").focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect.poll(() => body.evaluate((el) => getComputedStyle(el).borderTopColor)).toBe("rgb(37, 99, 235)");
  });
});

test("offer cards without JS are all in place", async ({ browser }) => {
  const ctx = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto("http://localhost:3000/services");
  for (const c of await offers(page).all()) await expect(c).toBeVisible();
  await ctx.close();
});

// FAQ (Task 26): details[data-faq] opens with a smooth height change while the
// answer decodes over 400 ms. Native details/summary underneath.
// 440 wraps "on-page" (answer 1) at its hyphen; 360 and 610 wrap "two-way" (answer 2)
const WIDTHS = [320, 360, 390, 440, 610, 768, 1440];
test.describe("FAQ open", () => {
  const faq = (page, i) => page.locator("#faq details[data-faq]").nth(i);
  const watchHeight = (item) =>
    item.evaluate((el) => {
      window.__h = [];
      const t0 = performance.now();
      const tick = () => {
        window.__h.push(Math.round(el.getBoundingClientRect().height));
        if (performance.now() - t0 < 1200) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });

  test("the height grows over more than one frame, and the answer settles to the source", async ({ page }) => {
    await page.goto("/services");
    await expect(page.locator("#faq details[data-faq]")).toHaveCount(FAQS_LIST.length);
    const item = faq(page, 0);
    await item.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1200);
    await watchHeight(item);
    await item.locator("summary").click();
    await expect(item.locator("p")).toHaveText(FAQS_LIST[0].a, { timeout: 3000 });
    await page.waitForTimeout(1000);
    const hs = await page.evaluate(() => window.__h);
    const final = hs.at(-1);
    expect(final).toBeGreaterThan(hs[0] + 40);
    // frames strictly between the closed and the open height: a real animation
    expect(hs.filter((h) => h > hs[0] + 2 && h < final - 2).length).toBeGreaterThan(1);
    expect(await item.getAttribute("open")).not.toBeNull();
  });

  test("the answer decodes: noise shows early, the paragraph's own text stays real, and it settles", async ({ page }) => {
    await page.goto("/services");
    const item = faq(page, 0);
    await item.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1200);
    await item.evaluate((el) => {
      window.__noise = false;
      window.__ariaHidden = null;
      new MutationObserver(() => {
        const o = el.querySelector("p [data-noise]");
        if (o && o.textContent.trim()) {
          window.__noise = true;
          window.__ariaHidden = o.getAttribute("aria-hidden");
        }
      }).observe(el, { subtree: true, childList: true, characterData: true });
    });
    await item.locator("summary").click();
    await expect.poll(() => page.evaluate(() => window.__noise), { timeout: 2000 }).toBe(true);
    expect(await page.evaluate(() => window.__ariaHidden)).toBe("true");
    await expect(item.locator("p [data-noise]")).toHaveCount(0, { timeout: 2000 });
    await expect(item.locator("p")).toHaveText(FAQS_LIST[0].a);
  });

  // Hyphenated words ("on-page") break at the hyphen at some widths, so the
  // sample runs at several, including the ones where a hyphen wraps.
  for (const width of WIDTHS)
  for (const n of [0, 1])
  test(`the decode of answer ${n + 1} keeps its line breaks at ${width}px: no overlay word moves or is sliced`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/services");
    const item = faq(page, n);
    await item.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1200);
    await item.evaluate((el) => {
      window.__bad = [];
      window.__samples = 0;
      const p = el.querySelector("p");
      const t0 = performance.now();
      const tick = () => {
        const o = p.querySelector("[data-noise]");
        if (o) {
          window.__samples++;
          const text = p.firstChild;
          const words = [...o.children];
          const src = [...text.data.matchAll(/[^\s-]*-+|[^\s-]+/g)];
          const r = document.createRange(), r2 = document.createRange();
          if (o.getBoundingClientRect().height > p.getBoundingClientRect().height + 1) window.__bad.push("taller");
          if (words.length !== src.length) window.__bad.push("count");
          words.forEach((w, i) => {
            r.setStart(text, src[i].index);
            r.setEnd(text, src[i].index + src[i][0].length);
            const a = r.getBoundingClientRect();
            r2.selectNodeContents(w.firstChild);
            const b = r2.getBoundingClientRect(); // the noise's own text box, as the real word's is
            r2.selectNodeContents(w.firstChild);
            if (r2.getBoundingClientRect().width > w.clientWidth + 1.5) window.__bad.push(`sliced${i}`);
            if (Math.abs(a.left - b.left) > 1 || Math.abs(a.top - b.top) > 1) window.__bad.push(`${i}:${a.left - b.left},${a.top - b.top}`);
          });
        }
        if (performance.now() - t0 < 1500) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await item.locator("summary").click();
    await page.waitForTimeout(1700);
    expect(await page.evaluate(() => window.__samples)).toBeGreaterThan(3);
    expect(await page.evaluate(() => window.__bad)).toEqual([]);
  });

  test("while it decodes the answer can't be selected", async ({ page }) => {
    await page.goto("/services");
    const item = faq(page, 0);
    await item.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1200);
    await item.locator("summary").click();
    await expect(item.locator("p[data-decoding]")).toHaveCount(1);
    expect(await item.locator("p").evaluate((el) => getComputedStyle(el).userSelect)).toBe("none");
    await expect(item.locator("p[data-decoding]")).toHaveCount(0, { timeout: 2000 });
    expect(await item.locator("p").evaluate((el) => getComputedStyle(el).userSelect)).not.toBe("none");
  });

  test("fallback: a click mid-close reopens it", async ({ page }) => {
    await page.addInitScript(() => {
      const s = CSS.supports.bind(CSS);
      CSS.supports = (...a) => (/interpolate-size|details-content/.test(a.join(" ")) ? false : s(...a));
    });
    await page.goto("/services");
    await page.addStyleTag({ content: "[data-faq]::details-content { transition: none !important; block-size: auto !important; }" });
    const item = faq(page, 1);
    await item.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1200);
    await item.locator("summary").click();
    await expect(item).toHaveAttribute("open", "");
    await page.waitForTimeout(700);
    const full = (await item.boundingBox()).height;
    await item.locator("summary").click(); // closing
    await page.waitForTimeout(120);
    await item.locator("summary").click(); // mid-close: reopen
    await page.waitForTimeout(900);
    await expect(item).toHaveAttribute("open", "");
    expect(Math.abs((await item.boundingBox()).height - full)).toBeLessThanOrEqual(2);
  });

  test("measured-height fallback (no interpolate-size) also grows over frames, and closes", async ({ page }) => {
    await page.addInitScript(() => {
      const s = CSS.supports.bind(CSS);
      CSS.supports = (...a) => (/interpolate-size|details-content/.test(a.join(" ")) ? false : s(...a));
    });
    await page.goto("/services");
    // a browser without the support never matches the stylesheet's @supports block either
    await page.addStyleTag({ content: "[data-faq]::details-content { transition: none !important; block-size: auto !important; }" });
    const item = faq(page, 1);
    await item.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1200);
    await watchHeight(item);
    await item.locator("summary").click();
    await expect(item.locator("p")).toHaveText(FAQS_LIST[1].a, { timeout: 3000 });
    await page.waitForTimeout(1000);
    const hs = await page.evaluate(() => window.__h);
    const final = hs.at(-1);
    expect(final).toBeGreaterThan(hs[0] + 40);
    expect(hs.filter((h) => h > hs[0] + 2 && h < final - 2).length).toBeGreaterThan(1);
    await item.locator("summary").click();
    await expect.poll(() => item.getAttribute("open"), { timeout: 3000 }).toBeNull();
  });

  test("reduced motion: opens at once, no decode", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/services");
    const item = faq(page, 0);
    await item.scrollIntoViewIfNeeded();
    await item.evaluate((el) => {
      window.__seen = [];
      new MutationObserver(() => window.__seen.push(el.querySelectorAll("[data-noise]").length)).observe(el, { subtree: true, childList: true, characterData: true });
    });
    const h0 = (await item.boundingBox()).height;
    await item.locator("summary").click();
    await expect(item).toHaveAttribute("open", "");
    const h1 = (await item.boundingBox()).height;
    expect(h1).toBeGreaterThan(h0 + 40);
    await page.waitForTimeout(600);
    expect((await page.evaluate(() => window.__seen)).every((n) => n === 0)).toBe(true);
    await expect(item.locator("p")).toHaveText(FAQS_LIST[0].a);
  });
});

// § 05 Start a project: the growing electric card, like Contact.
const startCard = (page) => page.locator("#start [data-electric-card]");
const clipOf = (page) => startCard(page).evaluate((el) => getComputedStyle(el).clipPath);

test.describe("start card (desktop)", () => {
  test.skip(({ isMobile }) => isMobile);

  test("grows with scroll", async ({ page }) => {
    await page.goto("/services");
    await page.waitForTimeout(800);
    await startCard(page).evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 0.9 * innerHeight));
    await expect.poll(async () => Number((await clipOf(page)).match(/inset\([\d.]+px ([\d.]+)px/)?.[1] ?? 0)).toBeGreaterThan(500);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect.poll(() => clipOf(page)).toBe("inset(0px round 8px)");
  });

  test("focus opens it fully", async ({ page }) => {
    await page.goto("/services");
    await page.waitForTimeout(800);
    await startCard(page).evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 0.9 * innerHeight));
    await expect.poll(async () => (await clipOf(page)) !== "inset(0px round 8px)").toBe(true);
    const wa = startCard(page).locator("a[href^='https://wa.me']");
    await wa.focus();
    await expect.poll(() => clipOf(page)).toBe("inset(0px round 8px)");
    const card = await startCard(page).boundingBox();
    const b = await wa.boundingBox();
    expect(b.x).toBeGreaterThanOrEqual(card.x);
    expect(b.x + b.width).toBeLessThanOrEqual(card.x + card.width);
  });

  test("reduced motion: the full card", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/services");
    await startCard(page).scrollIntoViewIfNeeded();
    expect(await clipOf(page)).toBe("none");
  });
});

test.describe("start card without JS", () => {
  test.use({ javaScriptEnabled: false });
  test("is the full card", async ({ page, isMobile }) => {
    test.skip(isMobile);
    await page.goto("/services");
    expect(await clipOf(page)).toBe("none");
  });
});

test("the start card keeps the copy", async ({ page }) => {
  await page.goto("/services");
  const sr = await startCard(page).locator("h2").evaluate((el) => (el.querySelector(":scope > .sr-only") ?? el).textContent.replace(/\s+/g, " ").trim());
  expect(sr).toBe("Let’s build your site.");
  await expect(startCard(page).locator("p")).toHaveText(
    "Tell me what you have in mind and I’ll come back with a scope, a fixed starting price and a timeline, usually within a day. No obligation."
  );
});

for (const theme of ["light", "dark"]) {
  test(`start card text passes AA (${theme})`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
    await page.goto("/services");
    const ratio = await startCard(page).evaluate((card) => {
      const lum = (c) => {
        const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map(Number).map((v) => {
          v /= 255;
          return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const bg = lum(getComputedStyle(card).backgroundColor);
      return ["h2", "p"].map((s) => {
        const fg = lum(getComputedStyle(card.querySelector(s)).color);
        const [hi, lo] = fg > bg ? [fg, bg] : [bg, fg];
        return (hi + 0.05) / (lo + 0.05);
      });
    });
    expect(await startCard(page).evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(37, 99, 235)");
    for (const r of ratio) expect(r).toBeGreaterThanOrEqual(4.5);
  });
}

// The trading name on the business page (docs/v3/seo-geo.md).
test.describe("DDC Web Services on /services", () => {
  test.use({ javaScriptEnabled: false });
  test.skip(({ isMobile }) => isMobile, "markup is the same on both projects");

  test("the H1 names the service and the place", async ({ page }) => {
    await page.goto("/services");
    const h1 = page.locator("h1");
    await expect(h1).toHaveCount(1);
    const name = (await h1.textContent()).replace(/\s+/g, " ");
    expect(name).toContain("Freelance web designer · Colombo, Sri Lanka");
    expect(name).toContain("Clean, fast websites, built in days.");
    await expect(h1.getByText("Freelance web designer ·")).toBeVisible();
    expect(await h1.locator("span.font-display").evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  });

  test("the hero names the business, by Damian, and the lead says so", async ({ page }) => {
    await page.goto("/services");
    await expect(page.locator("#top")).toContainText("DDC Web Services");
    await expect(page.locator("#top")).toContainText("by Damian De Cruz");
    await expect(page.locator("#top p").first()).toContainText("freelance web designer in Colombo, working as DDC Web Services.");
  });

  test("prices carry their date, and FAQ questions are headings", async ({ page }) => {
    await page.goto("/services");
    await expect(page.locator("#what-i-do")).toContainText("Prices updated October 2026.");
    await expect(page.locator("#faq summary h3")).toHaveCount(7);
  });

  test("Spades is labelled a client design that hasn't launched", async ({ page }) => {
    await page.goto("/services");
    // visible, not only present: no-JS visitors see the tags (nothing starts hidden without JS)
    await expect(page.locator("#recent [data-card]").nth(2).getByText("Client design · not launched")).toBeVisible();
  });
});

test("FAQ questions are named by their text alone", async ({ page, isMobile }) => {
  test.skip(isMobile);
  await page.goto("/services");
  // The summary's own name (Chrome's disclosure triangle) must not end in "+".
  const cdp = await page.context().newCDPSession(page);
  const { nodes } = await cdp.send("Accessibility.getFullAXTree");
  const toggles = nodes.filter((n) => n.role?.value === "DisclosureTriangle").map((n) => n.name?.value);
  expect(toggles).toHaveLength(7);
  for (const name of toggles) expect(name).toMatch(/\?$/);
});

// An instant jump that leaves a price card's top above the viewport (its body
// still showing) must still raise it: the mask block's own clip-path hides its
// top edge from the observer (lib/inView.js). On desktop this passed on the old
// code too, so it is a regression guard there; mobile is the reproducing case.
test("the last offer card rises after an instant jump past its top", async ({ page }) => {
  await page.goto("/services");
  await page.waitForTimeout(2500);
  const last = offers(page).nth(SERVICES_LIST.length - 1);
  await expect(last).not.toHaveAttribute("data-in", "");
  await last.evaluate((el) => window.scrollTo(0, scrollY + el.getBoundingClientRect().top + 30));
  await expect(last).toHaveAttribute("data-in", "", { timeout: 1500 });
});

// Revisions R9: the overlap guard. No two rows' boxes, no row's text and shot,
// and no row and the neighbouring section may intersect at any scroll step.
for (const [w, h] of [[1440, 900], [1024, 768], [390, 844]]) {
  test(`recent work: nothing overlaps while scrolling at ${w}x${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto("/services");
    await expect(workCards(page)).toHaveCount(5);
    const [top, height] = await page.evaluate(() => {
      const r = document.querySelector("#recent");
      return [r.getBoundingClientRect().top + scrollY, r.offsetHeight];
    });
    const hits = new Set();
    for (let y = top - h; y < top + height + 200; y += 110) {
      await page.evaluate((y) => scrollTo(0, y), y);
      const found = await page.evaluate(() => {
        const ov = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
        const rec = document.querySelector("#recent");
        const rows = [...rec.querySelectorAll("[data-card]")];
        const out = [];
        const rects = rows.map((r) => r.getBoundingClientRect());
        for (let i = 0; i < rows.length; i++) {
          for (let j = i + 1; j < rows.length; j++) if (ov(rects[i], rects[j])) out.push(`row${i}~row${j}`);
          for (const nb of [rec.previousElementSibling, rec.nextElementSibling]) {
            if (nb && ov(rects[i], nb.getBoundingClientRect())) out.push(`row${i}~${nb.id || nb.tagName}`);
          }
          const f = rows[i].querySelector("[data-tilt-host]").getBoundingClientRect();
          const t = rows[i].querySelector("[data-row-title]").getBoundingClientRect();
          const l = rows[i].querySelector("[data-row-link]").getBoundingClientRect();
          if (ov(f, t) || ov(f, l)) out.push(`row${i} shot~text`);
        }
        return out;
      });
      found.forEach((f) => hits.add(f));
    }
    expect([...hits]).toEqual([]);
  });
}

test.describe("recent work on touch", () => {
  test.use({ hasTouch: true, isMobile: true });
  test("the frame stays still", async ({ page }) => {
    await page.goto("/services");
    const row = workCards(page).nth(1);
    await row.scrollIntoViewIfNeeded();
    const box = await row.locator("[data-tilt-host]").boundingBox();
    await page.mouse.move(box.x + box.width * 0.9, box.y + box.height * 0.2);
    await page.waitForTimeout(500);
    expect(await row.locator("[data-tilt]").evaluate((el) => getComputedStyle(el).transform)).toBe("none");
  });
});
