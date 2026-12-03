import { test, expect } from "@playwright/test";

// The image pass (2026-12-02): the project shots are <picture>s of sized
// copies (components/Shot.jsx, lib/shots.js). Each one carries an AVIF source
// and a WebP srcset; the copy the browser picks is never narrower than the
// image is drawn (so it's never upscaled); the page's LCP image loads first
// and everything below the fold loads lazily; and every image keeps its
// width and height (no layout shift).

const curtainIdle = (page) =>
  page.waitForFunction(() => document.querySelector("[data-curtain]")?.dataset.curtain === "idle", null, { timeout: 30000 });

// Down the whole page in steps, so every lazy image loads.
async function scrollThrough(page) {
  for (let i = 0; i < 200; i++) {
    const done = await page.evaluate(() => {
      const before = scrollY;
      scrollBy({ top: innerHeight * 0.6, behavior: "instant" });
      return scrollY === before;
    });
    // 250 ms a step: at 120 ms /services' phone rows are scrolled past
    // before their lazy load starts (plain <img>s too).
    await page.waitForTimeout(250);
    if (done) break;
  }
}

// Every shot <img> in a <picture>: what it picked and how wide it's drawn.
const readShots = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll("picture > img")].map((img) => {
      const src = img.currentSrc;
      // A sized copy names its width; else it's the original, the last
      // width in the srcset (naturalWidth is density-corrected, so no use).
      const m = /\/sized\/[0-9a-f]{8}-(\d+)\.(avif|webp)$/.exec(src.split("?")[0]);
      const last = Number(/(\d+)w$/.exec(img.getAttribute("srcset") ?? "")?.[1] ?? img.naturalWidth);
      return {
        alt: img.alt,
        src,
        avif: img.parentElement.querySelector('source[type="image/avif"]')?.getAttribute("srcset") ?? "",
        srcset: img.getAttribute("srcset") ?? "",
        intrinsic: m ? Number(m[1]) : last,
        sizes: img.sizes,
        vw: innerWidth,
        complete: img.complete && img.naturalWidth > 0,
        drawn: img.offsetWidth * devicePixelRatio,
        width: img.getAttribute("width"),
        height: img.getAttribute("height"),
      };
    })
  );

for (const path of ["/portfolio", "/work/aloys-travels", "/work/danella-de-cruz", "/services"]) {
  test(`${path}: every shot is a sized <picture>, never upscaled`, async ({ page }) => {
    test.setTimeout(60000);
    await page.goto(path);
    await curtainIdle(page);
    await scrollThrough(page);
    await page.waitForFunction(() => [...document.querySelectorAll("picture > img")].every((i) => i.complete));
    const shots = await readShots(page);
    expect(shots.length).toBeGreaterThan(2);
    for (const s of shots) {
      // A sized copy, or (the hero, wide shot and frame: lib/shots.js FULL) the
      // original where no copy of it was smaller.
      // A FULL shot (one candidate, the full-width WebP) has no AVIF source.
      if (s.srcset.includes(",") || s.avif) expect(s.avif, s.alt).toMatch(/\/projects\/(sized\/[0-9a-f]{8}-\d+\.(avif|webp)|[^ ]+\.webp\?v=\w+) \d+w/);
      expect(s.srcset, s.alt).toMatch(/\/projects\/(sized\/[0-9a-f]{8}-\d+\.webp|[^ ]+\.webp\?v=\w+) \d+w/);
      expect(s.complete, s.alt).toBe(true);
      // The copy it picked is at least as wide as it's drawn, in device pixels.
      expect(s.intrinsic, `${s.alt}: ${s.src} (${s.drawn} device px drawn, vw ${s.vw})`).toBeGreaterThanOrEqual(Math.floor(s.drawn));
      expect(s.width && s.height, s.alt).toBeTruthy();
    }
  });
}

test("/portfolio: the first card is the LCP image, loaded first; later rows load lazily", async ({ page }) => {
  await page.goto("/portfolio");
  const imgs = page.locator("[data-work-card] img");
  await expect(imgs.first()).toHaveAttribute("fetchpriority", "high");
  await expect(imgs.first()).toHaveAttribute("loading", "eager");
  for (const k of [1, 2]) {
    await expect(imgs.nth(k)).toHaveAttribute("loading", "eager");
    await expect(imgs.nth(k)).not.toHaveAttribute("fetchpriority", "high");
  }
  const n = await imgs.count();
  for (let k = 3; k < n; k++) {
    await expect(imgs.nth(k)).toHaveAttribute("loading", "lazy");
    await expect(imgs.nth(k)).toHaveAttribute("decoding", "async");
  }
});

test("a case study: the hero loads first; the media below it lazily", async ({ page }) => {
  await page.goto("/work/aloys-travels");
  const hero = page.locator('img[data-zoom-target="aloys-travels"]');
  await expect(hero).toHaveAttribute("fetchpriority", "high");
  await expect(hero).toHaveAttribute("loading", "eager");
  // The zoom's shared element is the hero's <picture>, a box of its own.
  expect(await hero.evaluate((img) => img.parentElement.tagName + " " + getComputedStyle(img.parentElement).display)).toBe("PICTURE block");
  const below = page.locator("[data-case-media] img, [data-more-projects] img");
  expect(await below.count()).toBeGreaterThan(5);
  for (const img of await below.all()) {
    // Lazy in the markup; one within a viewport of the screen has turned eager (lib/eagerNear.js).
    await expect(img).toHaveAttribute("data-near", "");
    await expect(img).toHaveAttribute("loading", /^(lazy|eager)$/);
    await expect(img).toHaveAttribute("decoding", "async");
  }
});

test("/services: the rows' shots load lazily", async ({ page }) => {
  await page.goto("/services");
  const rows = page.locator("[data-row-frame] img");
  expect(await rows.count()).toBeGreaterThan(2);
  for (const img of await rows.all()) {
    await expect(img).toHaveAttribute("loading", "lazy");
    await expect(img).toHaveAttribute("decoding", "async");
  }
});

test("hovering a card starts its case study's hero loading, at the hero's size", async ({ page, isMobile }) => {
  test.skip(isMobile, "hover is desktop only");
  // Every shot fetched on /portfolio, the card's own and the warmed hero.
  const fetched = new Set();
  page.on("request", (r) => /\/projects\//.test(r.url()) && fetched.add(r.url()));
  await page.goto("/portfolio");
  await curtainIdle(page);
  const before = fetched.size;
  await page.locator('[data-work-card][data-slug="aloys-travels"] a').hover();
  await expect.poll(() => fetched.size).toBeGreaterThan(before);
  const onPortfolio = new Set(fetched);
  await page.locator('[data-work-card][data-slug="aloys-travels"] a').click();
  const hero = page.locator('img[data-zoom-target="aloys-travels"]');
  await expect(hero).toBeVisible();
  // The case study's hero is a file /portfolio already fetched (its
  // full-width copy, warmed by the hover).
  await expect.poll(() => hero.evaluate((img) => img.currentSrc)).not.toBe("");
  const src = await hero.evaluate((img) => img.currentSrc);
  expect([...onPortfolio]).toContain(src);
});

// The Lens photos (2026-12-03): <picture>s of sized copies (components/Photo.jsx,
// lib/photos.js), no next/image on-demand copies.
test("the Lens photos are sized AVIF/WebP copies, not /_next/image", async ({ page }) => {
  const urls = [];
  page.on("request", (r) => /\/photography\/|_next\/image/.test(r.url()) && urls.push(r.url()));
  await page.goto("/?tier=lite");
  await expect(page.locator(".morph-loader")).toHaveCount(0, { timeout: 9000 });
  await expect(page.locator("#lens")).toHaveAttribute("data-lens-mode", "viewfinder");
  await page.locator("#lens").scrollIntoViewIfNeeded();
  const img = page.locator("#lens [data-viewfinder] [data-photo] img").first();
  await expect.poll(() => img.evaluate((i) => i.currentSrc)).toMatch(/\/photography\/sized\/[0-9a-f]{8}-[0-9a-f]{6}-\d+\.(avif|webp)$/);
  expect(await img.evaluate((i) => i.parentElement.tagName)).toBe("PICTURE");
  await expect.poll(() => urls.length).toBeGreaterThan(0);
  expect(urls.filter((u) => /_next\/image/.test(u))).toEqual([]);
  expect(urls.filter((u) => /\/photography\/sized\//.test(u)).length).toBeGreaterThan(0);
});

// Below-fold images start loading a viewport early (lib/eagerNear.js).
test("a lazy shot far below the fold turns eager once it is within a viewport", async ({ page }) => {
  await page.goto("/services");
  // Once the page is up (NearImages watching): scrolled there before, the
  // browser's own lazy load can finish the shot first, and a loaded shot is
  // never switched.
  await curtainIdle(page);
  const rows = page.locator("[data-row-frame] img");
  const last = rows.last();
  await expect(last).toHaveAttribute("loading", "lazy");
  await last.evaluate((el) => el.scrollIntoView({ behavior: "instant", block: "start" }));
  await expect(last).toHaveAttribute("loading", "eager");
});

// A shot inside a closed mask wipe (<Enter kind="mask">) is clipped to
// nothing, so it never intersects: eagerNear watches the wipe itself
// instead, and the shot loads before the wipe opens (2026-12-03).
test("a shot under a closed mask wipe turns eager a viewport early and loads before the wipe opens", async ({ page }) => {
  await page.goto("/work/aloys-travels");
  await curtainIdle(page);
  const card = page.locator("[data-more-projects] li").first();
  const wipe = card.locator('[data-enter="mask"]');
  const img = card.locator("img");
  await expect(img).toHaveAttribute("loading", "lazy");
  // Half a viewport below the screen: within eagerNear's margin, not in view.
  await card.evaluate((el) => window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - window.innerHeight * 1.5, behavior: "instant" }));
  await expect(img).toHaveAttribute("loading", "eager");
  await expect.poll(() => img.evaluate((i) => i.complete && i.naturalWidth > 0)).toBe(true);
  expect(await wipe.getAttribute("data-in")).toBeNull();
  expect(await card.evaluate((el) => el.getBoundingClientRect().top > window.innerHeight)).toBe(true);
});
