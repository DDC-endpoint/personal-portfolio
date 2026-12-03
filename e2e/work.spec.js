import { test, expect } from "@playwright/test";
import { trackErrors } from "./helpers";

// /work/<slug>, V5 (docs/v5/design.md § 9): one case study per project. The
// pages are static, so the text checks hold with the server HTML only; the
// motion has a still state, so none of these wait on it.
const PROJECTS = [
  ["interact-district-3220", "Interact District 3220", "https://www.interactdistrict3220.org/"],
  ["aloys-travels", "Aloys Travels", "https://aloys-travels.com/"],
  ["danella-de-cruz", "Danella De Cruz", "https://danelladc.com"],
  ["spades-solutions", "Spades Solutions", "https://ddc-endpoint.github.io/spades-solutions/index.html"],
  ["kahatagaha-graphite", "Kahatagaha Graphite", "https://ddc-endpoint.github.io/kgll-website/"],
  ["portfolio", "This Portfolio", "/"],
  ["personal-dashboard", "Personal Dashboard", "https://ddc-endpoint.github.io/personal-dashboard/"],
  ["ai-studio", "ai-studio", "https://studio.damiandc.com/"],
];
const SLUGS = PROJECTS.map(([slug]) => slug);
const more = (page) => page.locator("[data-more-projects] a");

test.describe("every case study", () => {
  for (const [i, [slug, title, href]] of PROJECTS.entries()) {
    test(`/work/${slug}`, async ({ page }) => {
      const errors = trackErrors(page);
      const res = await page.goto(`/work/${slug}`);
      expect(res.status()).toBe(200);
      await expect(page.getByRole("heading", { level: 1, name: title, exact: true })).toHaveCount(1);
      await expect(page).toHaveTitle(`${title} — Case study · Damian De Cruz`);
      expect(await page.locator('link[rel="canonical"]').getAttribute("href")).toBe(`https://damiandc.com/work/${slug}`);

      const live = page.getByRole("link", { name: /Visit live/ });
      await expect(live).toHaveCount(2); // the brief's, and the end of the media run
      for (const k of [0, 1]) {
        await expect(live.nth(k)).toHaveAttribute("href", href);
        await expect(live.nth(k)).toHaveAttribute("target", "_blank");
        await expect(live.nth(k)).toHaveAttribute("rel", "noopener noreferrer");
      }

      // The hero shot is the zoom target (Task 25): the file is either the hero or, in dev, the card's shot.
      const hero = page.locator(`img[data-zoom-target="${slug}"]`);
      await expect(hero).toHaveAttribute("src", new RegExp(`/projects/${slug}(/hero)?\\.webp`));

      const links = more(page);
      await expect(links).toHaveCount(2);
      for (const k of [0, 1]) {
        await expect(links.nth(k)).toHaveAttribute("href", `/work/${SLUGS[(i + 1 + k) % SLUGS.length]}`);
      }
      expect(errors).toEqual([]);
    });
  }

  test("the last project's More projects wrap round to the first two", async ({ page }) => {
    await page.goto("/work/ai-studio");
    await expect(more(page).nth(0)).toHaveAttribute("href", `/work/${SLUGS[0]}`);
    await expect(more(page).nth(1)).toHaveAttribute("href", `/work/${SLUGS[1]}`);
  });
});

test("an unknown slug is a 404", async ({ page }) => {
  expect((await page.goto("/work/nope")).status()).toBe(404);
});

test("the sitemap lists the eight case studies", async ({ request }) => {
  const xml = await (await request.get("/sitemap.xml")).text();
  const urls = [...xml.matchAll(/<loc>(https:\/\/damiandc\.com\/work\/[^<]+)<\/loc>/g)].map((m) => m[1]);
  expect(urls.sort()).toEqual(SLUGS.map((s) => `https://damiandc.com/work/${s}`).sort());
});

// ai-studio sits behind a login; its shots were taken by hand (lib/caseStudies.js).
test("ai-studio has the phone frame and a four-page mosaic", async ({ page }) => {
  await page.goto("/work/ai-studio");
  await expect(page.locator("[data-phone-frame]")).toHaveCount(1);
  await expect(page.locator("[data-mosaic] img")).toHaveCount(4);
});

test("aloys-travels has the phone frame and a six-page mosaic", async ({ page }) => {
  await page.goto("/work/aloys-travels");
  await expect(page.locator("[data-phone-frame]")).toHaveCount(1);
  await expect(page.locator("[data-mosaic] img")).toHaveCount(6);
});

test("the full-width shot is a page capture, not the hero", async ({ page }) => {
  for (const slug of ["aloys-travels", "ai-studio"]) {
    await page.goto(`/work/${slug}`);
    const wide = await page.locator("[data-wide-shot] img").getAttribute("src");
    expect(wide).toContain(`/projects/${slug}/page-2.webp`);
    expect(wide).not.toMatch(new RegExp(`/hero\\.webp|/${slug}\\.webp`));
  }
});

// Revisions R8: no text over images. At every width the h1 box clears every
// image box, on every case study (the list comes from the project data).
const WIDTHS = [
  [1440, 900],
  [1024, 768],
  [390, 844],
];
const intersects = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

test.describe("no text over images", () => {
  for (const [w, h] of WIDTHS) {
    test(`the h1 clears every image at ${w}px`, async ({ page }) => {
      test.slow();
      await page.setViewportSize({ width: w, height: h });
      for (const slug of SLUGS) {
        await page.goto(`/work/${slug}`);
        const t = await page.getByRole("heading", { level: 1 }).boundingBox();
        const boxes = await page.locator("img").evaluateAll((els) =>
          els.map((el) => {
            const r = el.getBoundingClientRect();
            return { x: r.x, y: r.y + scrollY, width: r.width, height: r.height };
          })
        );
        const top = { ...t, y: t.y + (await page.evaluate(() => scrollY)) };
        const hits = boxes.filter((b) => b.width && b.height && intersects(top, b));
        expect(hits, `${slug} at ${w}px`).toEqual([]);
      }
    });
  }
});

test.describe("the mosaic frames and the Visit live pill", () => {
  const withMosaic = PROJECTS.filter(([slug]) => slug !== "ai-studio").map(([slug]) => slug);
  test("one window wraps the whole mosaic: one bar, three dots, the project's address; no bars on the shots (Q6)", async ({ page }) => {
    for (const slug of withMosaic) {
      await page.goto(`/work/${slug}`);
      const imgs = await page.locator("[data-mosaic] img").count();
      expect(imgs, slug).toBeGreaterThan(0);
      await expect(page.locator("[data-mosaic] [data-chrome]"), slug).toHaveCount(1);
      await expect(page.locator("[data-mosaic] [data-address]"), slug).toHaveCount(1);
      // The bar is the window's first child, above every image, and wraps them all.
      const bar = await page.locator("[data-mosaic] [data-chrome]").boundingBox();
      const win = await page.locator("[data-mosaic]").boundingBox();
      expect(bar.y, slug).toBeLessThanOrEqual(win.y + 2);
      const address = (await page.locator("[data-mosaic] [data-address]").textContent()).trim();
      const href = PROJECTS.find(([s]) => s === slug)[2];
      const host = new URL(href, "https://damiandc.com").host.replace(/^www\./, "");
      expect(address, slug).toMatch(new RegExp(`^${host.replaceAll(".", "\\.")}([/#]|$)`));
      await expect(page.locator("[data-mosaic] [data-chrome] > span:first-child > span"), slug).toHaveCount(3);
    }
  });

  test("Visit live is a filled electric pill, twice, in both themes", async ({ page }) => {
    await page.goto("/work/aloys-travels");
    const pills = page.locator("[data-visit-live]");
    await expect(pills).toHaveCount(2);
    const paint = () =>
      pills.first().evaluate((el) => {
        const tok = getComputedStyle(document.documentElement).getPropertyValue("--c-electric").trim().split(/\s+/);
        const cs = getComputedStyle(el);
        return { bg: cs.backgroundColor, want: `rgb(${tok.join(", ")})`, color: cs.color };
      });
    let p = await paint();
    expect(p.bg).toBe(p.want);
    expect(p.bg).toBe("rgb(37, 99, 235)"); // #2563EB
    expect(p.color).toBe("rgb(255, 255, 255)"); // 5.17:1 on the fill
    await page.evaluate(() => document.documentElement.classList.add("dark"));
    p = await paint();
    expect(p.bg).toBe(p.want);
    expect(p.bg).toBe("rgb(59, 130, 246)"); // #3B82F6
    expect(p.color).toBe("rgb(6, 20, 42)"); // 5.00:1 on the fill (white would be 3.68:1)
  });

  test("the second pill sits after the mosaic", async ({ page }) => {
    await page.goto("/work/interact-district-3220");
    const [mosaic, last] = await Promise.all([page.locator("[data-mosaic]").boundingBox(), page.locator("[data-visit-live]").last().boundingBox()]);
    expect(last.y).toBeGreaterThan(mosaic.y + mosaic.height - 1);
  });

  test("ai-studio (no mosaic) still ends on a pill", async ({ page }) => {
    await page.goto("/work/ai-studio");
    await expect(page.locator("[data-visit-live]")).toHaveCount(2);
  });
});

test("Interact's mosaic no longer has the news page, and has the archives page", async ({ page }) => {
  await page.goto("/work/interact-district-3220");
  const srcs = await page.locator("[data-mosaic] img").evaluateAll((els) => els.map((e) => e.getAttribute("src")));
  expect(srcs).toHaveLength(6);
  // The shots are page-1..6 in the order of the case study's pages (the second is /archives, there is no /news).
  expect(srcs.map((s) => s.match(/page-\d\.webp/)?.[0])).toEqual([1, 2, 3, 4, 5, 6].map((n) => `page-${n}.webp`));
});

test("spades-solutions shows 'not launched' beside its live (GitHub Pages) link", async ({ page }) => {
  await page.goto("/work/spades-solutions");
  await expect(page.getByText(/not launched/i).first()).toBeVisible();
  await expect(page.getByRole("link", { name: /Visit live/ }).first()).toHaveAttribute("href", "https://ddc-endpoint.github.io/spades-solutions/index.html");
});

test("one theme: the case study has no colour chapters (revisions R1)", async ({ page }) => {
  await page.goto("/work/aloys-travels");
  await expect(page.locator("[data-case-media]")).toHaveCount(1);
  await expect(page.locator("[data-chapter], [data-chapter-fixed]")).toHaveCount(0);
});

test.describe("no JS", () => {
  test.use({ javaScriptEnabled: false });
  test("the text, the live link and the images are in the server HTML", async ({ page }) => {
    await page.goto("/work/aloys-travels");
    await expect(page.getByRole("heading", { level: 1, name: "Aloys Travels", exact: true })).toHaveCount(1);
    await expect(page.getByText("How do you make a booking site sell the journey?")).toBeVisible();
    await expect(page.getByText("Every tour and every place, one booking form away.").first()).toBeVisible();
    await expect(page.getByRole("link", { name: /Visit live/ }).first()).toHaveAttribute("href", "https://aloys-travels.com/");
    await expect(page.locator("[data-mosaic] img")).toHaveCount(6);
  });
});

test("a More projects card click lands on its case study", async ({ page }) => {
  await page.goto("/work/aloys-travels");
  await more(page).first().click();
  await expect(page).toHaveURL(/\/work\/danella-de-cruz$/, { timeout: 10_000 });
  await expect(page.getByRole("heading", { level: 1, name: "Danella De Cruz", exact: true })).toHaveCount(1);
});

// The scroll-in entrance must land however the visitor arrives at a block:
// Chrome applies a mask block's clip-path (inset(0 0 100% 0)) to its observed
// rect, so it only counted as in view while its top edge was. An instant jump,
// a reload or a restored position that leaves the top above the viewport left
// it hidden until the 15 s failsafe (lib/inView.js).
test.describe("the More projects cards land after an instant jump", () => {
  const cardsIn = (page) => page.locator("[data-more-projects] [data-enter]");
  // the last card: on a phone the first one has scrolled off the top by then
  const allIn = (page) => cardsIn(page).last().evaluate((el) => el.hasAttribute("data-in"));
  const jumpToBottom = (page) => page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));

  test("scrollTo the bottom reveals them within 1.5 s", async ({ page }) => {
    await page.goto("/work/aloys-travels");
    await expect(cardsIn(page).first()).toBeAttached();
    await page.waitForTimeout(2500); // hydrated, curtain cleared
    expect(await allIn(page)).toBe(false);
    await jumpToBottom(page);
    await expect.poll(() => allIn(page), { timeout: 1500 }).toBe(true);
  });

  test("a reload at the bottom reveals them within 1.5 s", async ({ page }) => {
    await page.goto("/work/aloys-travels");
    await page.waitForTimeout(2500);
    await jumpToBottom(page);
    await page.waitForTimeout(300);
    await page.reload();
    await expect.poll(() => allIn(page), { timeout: 5000 }).toBe(true); // reload replays the intro curtain
  });

  test("Back to a case study scrolled to the bottom reveals them", async ({ page }) => {
    await page.goto("/work/aloys-travels");
    await page.waitForTimeout(2500);
    await jumpToBottom(page);
    await expect.poll(() => allIn(page), { timeout: 1500 }).toBe(true);
    await more(page).first().click();
    await expect(page).not.toHaveURL(/aloys-travels/);
    await page.waitForTimeout(1500);
    await page.goBack();
    await expect(page).toHaveURL(/aloys-travels/);
    await expect.poll(() => allIn(page), { timeout: 5000 }).toBe(true);
  });
});

// Q6: the hero image is 80% (+-3%) of its pre-change width. Before the change
// (measured on the dev server): 1001.5 px at 1440, 689.5 at 1024, 334 at 390.
test.describe("the hero image is 80% of its former width (Q6)", () => {
  for (const [w, before] of [[1440, 1001.5], [1024, 689.5], [390, 334]]) {
    test(`at ${w}px`, async ({ page }, info) => {
      // The desktop project's 15px scrollbar narrows the 390 viewport; the mobile project has none (348).
      const was = w === 390 && info.project.name === "mobile" ? 348 : before;
      await page.setViewportSize({ width: w, height: 900 });
      await page.goto("/work/aloys-travels");
      const box = await page.locator("img[data-zoom-target]").boundingBox();
      expect(box.width / was).toBeGreaterThan(0.77);
      expect(box.width / was).toBeLessThan(0.83);
    });
  }
});
