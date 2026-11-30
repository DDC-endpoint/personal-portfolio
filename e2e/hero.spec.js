import { test, expect } from "@playwright/test";
import { trackErrors } from "./helpers";

// The V5 hero (docs/v5/design.md § 6.1, plan Task 12): the hoodie photo, the
// giant name, the light HUD and the arrival after the curtain clears.
const hero = (page) => page.locator("#top[data-hero]");
const photo = (page) => page.locator("[data-hero-photo]");
const name = (page) => page.locator("[data-hero-name]");
const hud = (page) => page.locator("[data-hud]");
const arrived = (page) => expect(hero(page)).toHaveAttribute("data-arrival", "done", { timeout: 15_000 });
const box = (loc) => loc.evaluate((el) => el.getBoundingClientRect().toJSON());
const text = (html) => html.replace(/<[^>]+>/g, "").replace(/&nbsp;|\s+/g, " ").trim();

test("the server HTML has the name, the photo with its srcset, the lede and no coordinates", async ({ request }) => {
  const html = await (await request.get("/")).text();
  const section = html.match(/<section[^>]*id="top"[^>]*>[\s\S]*?<\/section>/)[0];
  expect(section).toContain("data-hero");
  expect(text(section.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)[1])).toBe("Damian De Cruz.");
  const img = section.match(/<img[^>]*data-hero-photo[^>]*>/)[0];
  const srcset = img.match(/srcSet="([^"]+)"|srcset="([^"]+)"/i).slice(1).find(Boolean);
  expect(srcset).toContain("hoodie@640.webp");
  expect(srcset).toContain("hoodie@1000.webp");
  expect(img).toMatch(/fetchpriority="high"/i);
  expect(img).not.toMatch(/loading="lazy"/);
  // The LCP image is preloaded in <head>, at high priority, with the same srcset.
  const preload = html.match(/<link[^>]*rel="preload"[^>]*as="image"[^>]*>|<link[^>]*as="image"[^>]*rel="preload"[^>]*>/)?.[0];
  expect(preload).toBeTruthy();
  expect(preload).toMatch(/imagesrcset="[^"]*hoodie@1000\.webp/i);
  expect(preload).toMatch(/fetchpriority="high"/i);
  // The V3 portrait's fetch preload is gone (portrait.webp stays only as
  // the Person image in the structured data).
  expect(html).not.toMatch(/<link[^>]*portrait\.webp/);
  // COPY DRAFT lede, the coordinates and the kicker are gone.
  expect(text(section)).toContain("Creative technologist");
  expect(section).not.toContain("N 6.9271°");
  expect(section).not.toContain("Freelance Web Designer");
});

test("the HUD reads P1, the status from lib/site.js and the level", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/");
  await arrived(page);
  await expect(hud(page)).toContainText("P1");
  await expect(hud(page)).toContainText("Online");
  await expect(hud(page)).toContainText("Building websites");
  await expect(hud(page)).toContainText("LVL 2");
  await expect(page.locator("[data-hud-xp]")).toHaveAttribute("aria-label", /Year 2/);
  await expect(page.locator("[data-hud-xp]")).toHaveAttribute("title", /Year 2/);
  await expect(hero(page).getByText("N 6.9271°")).toHaveCount(0);
  expect(await hero(page).innerText()).not.toContain("6.9271");
  expect(errors).toEqual([]);
});

test("phones: the photo sits above the name", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile");
  await page.goto("/");
  await arrived(page);
  const p = await box(photo(page)), n = await box(name(page));
  expect(p.bottom).toBeLessThanOrEqual(n.top + 1);
  // The photo is about 55% of the screen's height.
  expect(p.height / 844).toBeGreaterThan(0.45);
  expect(p.height / 844).toBeLessThan(0.65);
});

test("desktop: the photo overlaps the name, which sits behind the shoulders", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  await page.goto("/");
  await arrived(page);
  const p = await box(photo(page)), n = await box(name(page)), h = await box(hero(page));
  const overlapX = Math.min(p.right, n.right) - Math.max(p.left, n.left);
  const overlapY = Math.min(p.bottom, n.bottom) - Math.max(p.top, n.top);
  expect(overlapX).toBeGreaterThan(0);
  expect(overlapY).toBeGreaterThan(0);
  // Bottom-anchored, centred, and in front of the name.
  expect(Math.abs(p.bottom - h.bottom)).toBeLessThanOrEqual(2);
  expect(Math.abs(p.left + p.width / 2 - (h.left + h.width / 2))).toBeLessThanOrEqual(2);
  const front = await page.evaluate(() => {
    const stage = document.querySelector("[data-hero-stage]"), h1 = document.querySelector("[data-hero-name]");
    return Number(getComputedStyle(stage).zIndex) > (Number(getComputedStyle(h1).zIndex) || 0);
  });
  expect(front).toBe(true);
  // The name's words sit left and right, on one row.
  const words = await page.locator("[data-hero-line]").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
  expect(words).toHaveLength(2);
  expect(Math.abs(words[0].top - words[1].top)).toBeLessThanOrEqual(2);
  expect(words[0].right).toBeLessThan(words[1].left);
});

test("a resize to a phone and back puts the photo and the name back", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  const errors = trackErrors(page);
  await page.goto("/");
  await arrived(page);
  const before = { p: await box(photo(page)), n: await box(name(page)) };
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  const phone = { p: await box(photo(page)), n: await box(name(page)) };
  expect(phone.p.bottom).toBeLessThanOrEqual(phone.n.top + 1);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(200);
  const after = { p: await box(photo(page)), n: await box(name(page)) };
  for (const k of ["p", "n"]) for (const side of ["left", "top", "width", "height"]) expect(Math.abs(after[k][side] - before[k][side]), `${k}.${side}`).toBeLessThanOrEqual(2);
  expect(errors).toEqual([]);
});

test.describe("the arrival", () => {
  // Records, at the moment the curtain starts to lift, whether the photo has
  // painted (loaded, opaque, visible) and is covered; and when
  // "ddc:hero-drawn" fires.
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      window.__drawn = [];
      addEventListener("ddc:hero-drawn", () => window.__drawn.push(performance.now()));
      new MutationObserver(() => {
        const c = document.querySelector("[data-curtain]");
        if (c?.dataset.curtain !== "lifting" || window.__atLift) return;
        const img = document.querySelector("[data-hero-photo]");
        const cover = document.querySelector("[data-hero-cover]");
        const line = document.querySelector("[data-hero-line]");
        window.__liftAt = performance.now();
        window.__atLift = {
          loaded: img.complete && img.naturalWidth > 0,
          opacity: getComputedStyle(img).opacity,
          visibility: getComputedStyle(img).visibility,
          cover: cover.getBoundingClientRect().width / img.getBoundingClientRect().width,
          lineY: new DOMMatrix(getComputedStyle(line).transform).m42,
        };
      }).observe(document, { subtree: true, attributes: true, attributeFilter: ["data-curtain"] });
    });
  });

  test("the photo paints under the curtain; the wipe uncovers it and the name rises after the lift", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/");
    await arrived(page);
    const at = await page.evaluate(() => window.__atLift);
    expect(at.loaded).toBe(true);
    expect(at.opacity).toBe("1");
    expect(at.visibility).toBe("visible");
    expect(at.cover).toBeGreaterThan(0.99); // covered, until the wipe
    expect(at.lineY).toBeGreaterThan(1); // below its line mask
    // At rest: uncovered, the name up, the block gone, nothing still animating.
    expect((await box(page.locator("[data-hero-cover]"))).width).toBeLessThan(1);
    await expect(page.locator("[data-hero-line]").first()).toHaveCSS("transform", /^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
    expect(await hero(page).evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
    expect(errors).toEqual([]);
  });

  test("the wipe and the rises are transforms (and opacity) only", async ({ page }) => {
    await page.goto("/");
    await expect(hero(page)).toHaveAttribute("data-arrival", "playing", { timeout: 15_000 });
    const props = await hero(page).evaluate((el) =>
      [...new Set(el.getAnimations({ subtree: true }).flatMap((a) => a.effect.getKeyframes().flatMap((k) => Object.keys(k))))].filter((k) => !["offset", "easing", "composite", "computedOffset"].includes(k))
    );
    expect(props.length).toBeGreaterThan(0);
    for (const p of props) expect(["transform", "opacity"]).toContain(p);
  });

  test('"ddc:hero-drawn" fires once, after the lift, as the headset\'s draw starts', async ({ page }) => {
    await page.goto("/");
    await arrived(page);
    const { drawn, liftAt } = await page.evaluate(() => ({ drawn: window.__drawn, liftAt: window.__liftAt }));
    expect(drawn).toHaveLength(1);
    expect(drawn[0]).toBeGreaterThan(liftAt);
    await expect(hero(page)).toHaveAttribute("data-hero-drawn", "");
  });
});

test("phones get a TAP TO PLAY hint in the HUD; a mouse doesn't", async ({ page }, info) => {
  await page.goto("/");
  await arrived(page);
  const hint = page.locator("[data-hud] [data-hud-hint]");
  await expect(hint).toHaveCount(1);
  if (info.project.name === "mobile") {
    await expect(hint).toBeVisible();
    await expect(hint).toHaveText(/tap to play/i);
  } else await expect(hint).toBeHidden();
});

// The WCAG contrast ratio of two "rgb(r, g, b)" colours.
const contrast = (a, b) => {
  const lum = (c) => {
    const [r, g, bl] = c.match(/[\d.]+/g).slice(0, 3).map((v) => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

for (const theme of ["light", "dark"]) {
  test(`phones: the TAP TO PLAY hint is an opaque chip with AA contrast (${theme})`, async ({ page }, info) => {
    test.skip(info.project.name !== "mobile");
    if (theme === "dark") await page.addInitScript(() => localStorage.setItem("theme", "dark"));
    await page.goto("/");
    await arrived(page);
    const { color, bg } = await page.locator("[data-hud-hint]").evaluate((el) => {
      const s = getComputedStyle(el);
      return { color: s.color, bg: s.backgroundColor };
    });
    // Opaque: what's under it (the photo's faded edge) can't change it.
    expect(bg).toMatch(/^rgb\(/);
    expect(contrast(color, bg)).toBeGreaterThanOrEqual(4.5);
  });
}

test("a short phone screen (390 × 664): the name, the lede and the XP bar all fit", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile");
  await page.setViewportSize({ width: 390, height: 664 });
  await page.goto("/");
  await arrived(page);
  const xp = await box(page.locator("[data-hud-xp]"));
  const lede = await box(page.locator("[data-hero-lede]"));
  const n = await box(name(page));
  const p = await box(photo(page));
  expect(xp.bottom).toBeLessThanOrEqual(664);
  expect(lede.bottom).toBeLessThanOrEqual(664);
  expect(n.bottom).toBeLessThanOrEqual(lede.top);
  expect(p.bottom).toBeLessThanOrEqual(n.top + 1);
  // The stage still starts under the HUD's top row.
  const top = await box(page.locator("[data-hud] > div").first());
  expect(p.top).toBeGreaterThanOrEqual(top.bottom);
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });
  test("the hero simply shows", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/");
    await arrived(page);
    expect((await box(page.locator("[data-hero-cover]"))).width).toBeLessThan(1);
    await expect(page.locator("[data-hero-line]").first()).toHaveCSS("transform", /^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
    await expect(hud(page)).toContainText("Building websites");
    expect(await hero(page).evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
    expect(errors).toEqual([]);
  });
});

test("without JS: the photo, the name and the lede show, uncovered", async ({ browser }, info) => {
  const viewport = info.project.name === "mobile" ? { width: 390, height: 844 } : { width: 1440, height: 900 };
  const ctx = await browser.newContext({ javaScriptEnabled: false, viewport });
  const page = await ctx.newPage();
  await page.goto("/");
  await expect(photo(page)).toBeVisible();
  await expect(name(page)).toBeVisible();
  await expect(hero(page).getByText(/Creative technologist/)).toBeVisible();
  expect((await box(page.locator("[data-hero-cover]"))).width).toBeLessThan(1);
  await expect(page.locator("[data-hero-line]").first()).toHaveCSS("transform", /^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
  await ctx.close();
});

// The scroll progress line, on the page's scroll timeline where the browser
// has one (kept from V3: the nav's progress bar stays in V5).
test("the progress line tracks the scroll, on the page's scroll timeline", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".scroll-progress")).toHaveCount(1);
  for (const y of [0, 37, 120, 300, 640, 2000, 0]) {
    await page.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), y);
    const off = await page.evaluate(async () => {
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const line = document.querySelector(".scroll-progress");
      const share = scrollY / (document.documentElement.scrollHeight - innerHeight);
      return Math.abs(new DOMMatrix(getComputedStyle(line).transform).a - share);
    });
    expect(off).toBeLessThan(0.01);
  }
});

// The 3D headset (plan Task 13): a SceneView over the photo stage. Headless
// Chromium renders WebGL in software, so these force the "full" tier.
test.describe("the headset", () => {
  const scene = (page) => page.locator("[data-hero-stage] [data-scene]");
  const drawn = (page) => expect(page.locator("[data-hero-stage]")).toHaveAttribute("data-headset", "drawn", { timeout: 20_000 });
  // The stage's pixels, as PNG, with the Stage canvas shown or hidden.
  const stageShot = async (page, canvas) => {
    await page.locator("[data-stage]").evaluate((el, on) => (el.style.visibility = on ? "" : "hidden"), canvas);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    return page.locator("[data-hero-stage]").screenshot({ animations: "disabled" });
  };

  test("draws on the stage once the arrival's draw starts", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/?tier=full");
    await arrived(page);
    await expect(scene(page)).toHaveCount(1);
    await expect(scene(page)).toHaveAttribute("data-scene", "live", { timeout: 20_000 });
    await drawn(page);
    // The canvas painted lines over the stage: hiding it changes the pixels.
    const sharp = (await import("sharp")).default;
    const raw = async (png) => (await sharp(png).raw().toBuffer({ resolveWithObject: true })).data;
    const [withCanvas, without] = [await raw(await stageShot(page, true)), await raw(await stageShot(page, false))];
    expect(withCanvas.length).toBe(without.length);
    let changed = 0;
    for (let i = 0; i < withCanvas.length; i += 4) {
      if (Math.abs(withCanvas[i] - without[i]) + Math.abs(withCanvas[i + 1] - without[i + 1]) + Math.abs(withCanvas[i + 2] - without[i + 2]) > 12) changed++;
    }
    expect(changed).toBeGreaterThan(500);
    // The still is kept in place but hidden while the scene is live.
    await expect(page.locator('[data-hero-stage] img[src*="headset-still"]')).toBeHidden();
    expect(errors).toEqual([]);
  });

  test("?tier=lite shows the still instead", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/?tier=lite");
    await arrived(page);
    const still = page.locator('[data-hero-stage] img[src*="headset-still"]');
    await expect(still).toBeVisible();
    expect(await still.evaluate((img) => img.complete && img.naturalWidth)).toBe(1000);
    await expect(scene(page)).toHaveAttribute("data-scene", "fallback");
    await expect(page.locator("[data-stage]")).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("a resize to a phone and back keeps the scene, with no errors", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop");
    const errors = trackErrors(page);
    await page.goto("/?tier=full");
    await arrived(page);
    await drawn(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(400);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(400);
    await expect(scene(page)).toHaveAttribute("data-scene", "live");
    expect(errors).toEqual([]);
  });

  test.describe("reduced motion", () => {
    test.use({ reducedMotion: "reduce" });
    test("shows the still, with no canvas", async ({ page }) => {
      await page.goto("/?tier=full");
      await arrived(page);
      await expect(page.locator('[data-hero-stage] img[src*="headset-still"]')).toBeVisible();
      await expect(page.locator("[data-stage]")).toHaveCount(0);
    });
  });
});
