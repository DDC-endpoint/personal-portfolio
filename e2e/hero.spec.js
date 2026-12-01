import { test, expect } from "@playwright/test";
import sharp from "sharp";
import { trackErrors } from "./helpers";
import { SCAN, stillFailsafeMs } from "../lib/headsetFit.js";
import { ARRIVAL, timing } from "../lib/heroArrival.js";
import { TRAIL } from "../lib/trail.js";

// The V5 hero (docs/v5/design.md § 6.1, plan Task 12): the hoodie photo, the
// giant name, the light HUD and the arrival after the curtain clears.
const hero = (page) => page.locator("#top[data-hero]");
const photo = (page) => page.locator("[data-hero-photo]");
const name = (page) => page.locator("[data-hero-name]");
const hud = (page) => page.locator("[data-hud]");
const arrived = (page) => expect(hero(page)).toHaveAttribute("data-arrival", "done", { timeout: 15_000 });
const box = (loc) => loc.evaluate((el) => el.getBoundingClientRect().toJSON());
// A PNG's raw RGBA, and how many pixels of two such differ visibly.
const raw = async (png) => (await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true })).data;
const changedPixels = (a, b) => {
  expect(a.length).toBe(b.length);
  let n = 0;
  for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 12) n++;
  return n;
};
const text = (html) => html.replace(/<[^>]+>/g, "").replace(/&nbsp;|\s+/g, " ").trim();

test("the server HTML has the name, the photo with its srcset, the lede and no coordinates", async ({ request }) => {
  const html = await (await request.get("/")).text();
  const section = html.match(/<section[^>]*id="top"[^>]*>[\s\S]*?<\/section>/)[0];
  expect(section).toContain("data-hero");
  expect(text(section.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)[1])).toBe("Damian De Cruz.");
  const img = section.match(/<img[^>]*data-hero-photo[^>]*>/)[0];
  const srcset = img.match(/srcSet="([^"]+)"|srcset="([^"]+)"/i).slice(1).find(Boolean);
  expect(srcset).toContain("hoodie@640.webp");
  expect(srcset).toContain("hoodie@800.webp");
  expect(img).toMatch(/fetchpriority="high"/i);
  expect(img).not.toMatch(/loading="lazy"/);
  // The LCP image is preloaded in <head>, at high priority, with the same srcset.
  const preload = html.match(/<link[^>]*rel="preload"[^>]*as="image"[^>]*>|<link[^>]*as="image"[^>]*rel="preload"[^>]*>/)?.[0];
  expect(preload).toBeTruthy();
  expect(preload).toMatch(/imagesrcset="[^"]*hoodie@800\.webp/i);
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

// The cut-out's own edge is the photo's edge, at the bottom too: no fade
// anywhere (Damian, 2026-12-01 evening).
test("the photo has a clean edge: no fade on any side", async ({ page }) => {
  await page.goto("/");
  await arrived(page);
  const masks = await page.locator(".hero-photo").evaluateAll((els) =>
    els.map((el) => {
      const s = getComputedStyle(el);
      return s.maskImage || s.webkitMaskImage;
    })
  );
  expect(masks.length).toBeGreaterThan(0);
  for (const m of masks) expect(m).toBe("none");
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
  // painted (loaded, opaque, visible) and is covered (it waits in place under
  // the page-coloured cover, so it's the LCP element); and when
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

  test("the photo paints under the curtain, covered; the cover goes and the name rises after the lift", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/");
    await arrived(page);
    const at = await page.evaluate(() => window.__atLift);
    expect(at.loaded).toBe(true);
    expect(at.opacity).toBe("1");
    expect(at.visibility).toBe("visible");
    expect(at.cover).toBeGreaterThan(0.99); // covered, until the rise starts
    expect(at.lineY).toBeGreaterThan(1); // below its line mask
    // At rest: uncovered, in place, the name up, nothing still animating.
    expect((await box(page.locator("[data-hero-cover]"))).width).toBeLessThan(1);
    await expect(page.locator("[data-hero-rise]")).toHaveCSS("transform", "none");
    await expect(page.locator("[data-hero-line]").first()).toHaveCSS("transform", /^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
    expect(await hero(page).evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
    expect(errors).toEqual([]);
  });

  // Revisions 2026-12-01 § 3 → Arrival: the photo rises from below the bottom
  // of the screen into place, in about a second, on a soft ease-out. Each
  // frame of the rise: its time and the photo's box (the stage's box at rest).
  test("the photo rises from below the screen's bottom edge and lands on its rest box in about 1 s", async ({ page }) => {
    const errors = trackErrors(page);
    await page.addInitScript(() => {
      window.__rise = { frames: [] };
      const step = () => {
        const h = document.querySelector("#top[data-hero]");
        const img = h?.querySelector("[data-hero-photo]"), rise = h?.querySelector("[data-hero-rise]");
        if (h?.dataset.arrival === "playing" && img && rise) {
          const a = rise.getAnimations()[0];
          const r = img.getBoundingClientRect();
          window.__rise.frames.push({ t: a ? Number(a.currentTime) : null, top: r.top, left: r.left, width: r.width, height: r.height, vh: innerHeight });
        }
        if (h?.dataset.arrival !== "done") requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    await page.goto("/");
    await arrived(page);
    const rest = await box(photo(page));
    const stage = await box(page.locator("[data-hero-stage]"));
    const { frames } = await page.evaluate(() => window.__rise);
    expect(frames.length).toBeGreaterThan(3);
    // It starts with the photo's top at (or below) the screen's bottom edge.
    const first = frames[0];
    expect(first.t ?? 0).toBeLessThan(50);
    expect(first.top).toBeGreaterThanOrEqual(first.vh - 0.5);
    // It only ever moves up, and only vertically.
    for (let i = 1; i < frames.length; i++) {
      expect(frames[i].top).toBeLessThanOrEqual(frames[i - 1].top + 0.5);
      expect(Math.abs(frames[i].left - rest.left)).toBeLessThanOrEqual(0.5);
    }
    // From 1 s into the rise it's within 2 px of its rest box, which is the
    // stage's own box.
    const landed = frames.filter((f) => f.t !== null && f.t >= ARRIVAL.rise[1] * 1000);
    expect(landed.length).toBeGreaterThan(0);
    for (const f of landed) for (const k of ["top", "left", "width", "height"]) expect(Math.abs(f[k] - rest[k]), `${k} @ ${f.t} ms`).toBeLessThanOrEqual(2);
    for (const k of ["top", "left", "width", "height"]) expect(Math.abs(rest[k] - stage[k]), k).toBeLessThanOrEqual(0.5);
    // Halfway through it's well on its way up (an ease-out), but not there.
    const mid = frames.find((f) => f.t !== null && f.t >= 450 && f.t <= 600);
    if (mid) {
      const share = (first.top - mid.top) / (first.top - rest.top);
      expect(share).toBeGreaterThan(0.6);
      expect(share).toBeLessThan(1);
    }
    expect(errors).toEqual([]);
  });

  test("the rise and the name's rises are transforms (and opacity) only", async ({ page }) => {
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

// The hint shows only over a live headset (the stage's data-headset), so
// these ask for the full tier and wait for the draw.
const liveHeadset = (page) => expect(page.locator("[data-hero-stage]")).toHaveAttribute("data-headset", "drawn", { timeout: 20_000 });

test("phones get a TAP TO PLAY hint in the HUD; a mouse doesn't", async ({ page }, info) => {
  await page.goto("/?tier=full");
  await arrived(page);
  await liveHeadset(page);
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
    await page.goto("/?tier=full");
    await arrived(page);
    await liveHeadset(page);
    const { color, bg } = await page.locator("[data-hud-hint]").evaluate((el) => {
      const s = getComputedStyle(el);
      return { color: s.color, bg: s.backgroundColor };
    });
    // Opaque: what's under it (the photo's faded edge) can't change it.
    expect(bg).toMatch(/^rgb\(/);
    expect(contrast(color, bg)).toBeGreaterThanOrEqual(4.5);
  });
}

test("phones: no hint where there is no live headset (the lite tier)", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile");
  await page.goto("/?tier=lite");
  await arrived(page);
  await page.waitForTimeout(2500);
  await expect(page.locator("[data-hud-hint]")).toBeHidden();
});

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
    await expect(page.locator("[data-hero-rise]")).toHaveCSS("transform", "none");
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
  await expect(page.locator("[data-hero-rise]")).toHaveCSS("transform", "none");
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
    expect(changedPixels(await raw(await stageShot(page, true)), await raw(await stageShot(page, false)))).toBeGreaterThan(500);
    // The still is kept in place but hidden while the scene is live.
    await expect(page.locator('[data-hero-stage] img[src*="headset-still"]')).toBeHidden();
    expect(errors).toEqual([]);
  });

  // Revisions 2026-12-01 § 3: on the head-and-shoulders crop the headset reads
  // about 1.4× bigger. Its drawn lines' width (the canvas shown vs hidden),
  // against V5's first cut, measured the same way at the same viewports:
  // 337 px at 1440 × 900, 207 px at 390 × 844.
  test("reads at least 1.35× the first cut's width (stage canvas)", async ({ page }, info) => {
    const FIRST_CUT = { desktop: 337, mobile: 207 }[info.project.name];
    await page.goto("/?tier=full");
    await arrived(page);
    await drawn(page);
    const shot = async (on) => {
      await page.locator("[data-stage]").evaluate((el, on) => (el.style.visibility = on ? "" : "hidden"), on);
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      return page.locator("[data-hero-stage]").screenshot({ animations: "disabled", scale: "css" });
    };
    const a = await sharp(await shot(true)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const b = await raw(await shot(false));
    const { width: W, height: H } = a.info;
    let x0 = W, x1 = -1;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        if (Math.abs(a.data[i] - b[i]) + Math.abs(a.data[i + 1] - b[i + 1]) + Math.abs(a.data[i + 2] - b[i + 2]) > 24) {
          x0 = Math.min(x0, x);
          x1 = Math.max(x1, x);
        }
      }
    }
    expect(x1 - x0 + 1).toBeGreaterThanOrEqual(FIRST_CUT * 1.35);
    // Still on the stage, not past its sides.
    expect(x0).toBeGreaterThan(0);
    expect(x1).toBeLessThan(W - 1);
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

  // Stage pixels with only the canvas painting: the page made transparent
  // and everything else hidden (as scripts/render-headset-still.mjs does).
  const canvasOnly = (page) =>
    page.addStyleTag({
      content: `html, body { background: transparent !important; transition: none !important; }
        body * { visibility: hidden !important; }
        [data-stage], [data-stage] * { visibility: visible !important; }`,
    });
  const frames = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

  test("a resize to a phone and back draws the same headset, with no errors", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop");
    const errors = trackErrors(page);
    // ?still=1: no photo, no HUD and no scan, so frames compare exactly.
    await page.goto("/?tier=full&still=1");
    await arrived(page);
    await drawn(page);
    await frames(page);
    const before = await raw(await page.screenshot());
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(700);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(700);
    await frames(page);
    const after = await raw(await page.screenshot());
    await expect(scene(page)).toHaveAttribute("data-scene", "live");
    expect(changedPixels(before, after)).toBeLessThan(20);
    expect(errors).toEqual([]);
  });

  test("follows the theme: the lines take the dark theme's ink", async ({ page }) => {
    const errors = trackErrors(page);
    await page.addInitScript(() => localStorage.setItem("theme", "light"));
    await page.goto("/?tier=full&still=1");
    await arrived(page);
    await drawn(page);
    await canvasOnly(page);
    // The lines' own colour: the alpha-weighted mean of the canvas's pixels.
    const ink = async () => {
      await frames(page);
      // (The stage itself is hidden now: clip the page to its box.)
      const clip = await page.locator("[data-hero-stage]").boundingBox();
      const png = await page.screenshot({ omitBackground: true, clip });
      const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
      expect(info.channels).toBe(4);
      const sum = [0, 0, 0];
      let w = 0;
      for (let i = 0; i < data.length; i += 4) {
        const a = data[i + 3];
        for (let c = 0; c < 3; c++) sum[c] += data[i + c] * a;
        w += a;
      }
      expect(w).toBeGreaterThan(0);
      return sum.map((v) => v / w);
    };
    const light = await ink(); // ink-faint #5A6B82
    await page.evaluate(() => document.documentElement.classList.add("dark"));
    const dark = await ink(); // dark ink-faint #8EA1C0
    for (const [c, l, d] of [[0, 90, 142], [1, 107, 161], [2, 130, 192]]) {
      expect(Math.abs(light[c] - l), `light channel ${c}`).toBeLessThan(12);
      expect(Math.abs(dark[c] - d), `dark channel ${c}`).toBeLessThan(12);
    }
    expect(errors).toEqual([]);
  });

  // Counts the stage canvas's own draw calls (window.__draws, their times)
  // and notes when the headset finished drawing and was warmed.
  const countDraws = (page) =>
    page.addInitScript(() => {
      window.__draws = [];
      const gl = WebGL2RenderingContext.prototype;
      for (const k of ["drawArrays", "drawElements"]) {
        const f = gl[k];
        gl[k] = function (...a) {
          if (this.canvas.closest?.("[data-stage]")) window.__draws.push(performance.now());
          return f.apply(this, a);
        };
      }
      new MutationObserver(() => {
        const stage = document.querySelector("[data-hero-stage]");
        if (window.__drawnAt === undefined && stage?.dataset.headset === "drawn") window.__drawnAt = performance.now();
        if (window.__warmAt === undefined && stage?.hasAttribute("data-headset-warm")) window.__warmAt = performance.now();
      }).observe(document, { subtree: true, attributes: true, attributeFilter: ["data-headset", "data-headset-warm"] });
    });
  const drawsIn = (page, [a, b]) => page.evaluate(([a, b]) => window.__draws.filter((t) => t >= window.__drawnAt + a && t < window.__drawnAt + b).length, [a, b]);
  // Scrolled just past the hero's bottom edge, so the hero alone has left
  // the viewport: no draws at all over a scan period.
  const quietOffScreen = async (page) => {
    const below = await page.locator("#top[data-hero]").evaluate((el) => el.getBoundingClientRect().bottom + window.scrollY + 1);
    await page.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), below);
    await page.waitForTimeout(800);
    const n = await page.evaluate(() => window.__draws.length);
    await page.waitForTimeout(SCAN.periodS * 1000);
    expect(await page.evaluate(() => window.__draws.length)).toBe(n);
  };

  // Render on demand: with no ghost (?ghost=0), draw calls only during the
  // draw and each scan's sweep; none in the scan's rest, and none at all off
  // screen. Only the stage canvas's own draws count.
  test("renders on demand: idle in the scan's rest and off screen (no ghost)", async ({ page }) => {
    const errors = trackErrors(page);
    await countDraws(page);
    await page.goto("/?tier=full&ghost=0");
    await drawn(page);
    // The in-game layer is readied on idle after the draw (its light bake
    // draws too): measure a whole scan period after it, its sweep then its
    // rest, with a margin each side. Periods run from the draw's end.
    await expect(page.locator("[data-hero-stage]")).toHaveAttribute("data-headset-warm", "", { timeout: 15_000 });
    const P = SCAN.periodS * 1000, S = SCAN.sweepS * 1000;
    const w = await page.evaluate(() => window.__warmAt - window.__drawnAt);
    const k = Math.ceil((w + 300) / P);
    const sweep = [k * P + 100, k * P + S - 200];
    const rest = [k * P + S + 200, (k + 1) * P - 200];
    await page.waitForFunction((end) => performance.now() > window.__drawnAt + end, rest[1] + 100, { timeout: 20_000 });
    expect(await drawsIn(page, sweep)).toBeGreaterThan(0);
    expect(await drawsIn(page, rest)).toBe(0);
    await quietOffScreen(page);
    expect(errors).toEqual([]);
  });

  // The ghost laps the headset all the time once it's warm (Damian,
  // 2026-12-01), so the hero draws on in the scan's rest too; off screen it
  // stops, scan and ghost alike. (Drawn away by the exit, it stops too:
  // e2e/stage.spec.js counts no draws past the landed hero.)
  test("the ghost keeps the hero drawing on screen, through the scan's rest, and stops off screen", async ({ page }) => {
    const errors = trackErrors(page);
    await countDraws(page);
    await page.goto("/?tier=full");
    await drawn(page);
    await expect(page.locator("[data-hero-stage]")).toHaveAttribute("data-headset-warm", "", { timeout: 15_000 });
    const P = SCAN.periodS * 1000, S = SCAN.sweepS * 1000;
    const w = await page.evaluate(() => window.__warmAt - window.__drawnAt);
    const k = Math.ceil((w + 300) / P);
    // Every quarter of a scan's rest has frames.
    const rest = [k * P + S + 100, (k + 1) * P - 100];
    await page.waitForFunction((end) => performance.now() > window.__drawnAt + end, rest[1] + 100, { timeout: 20_000 });
    const q = (rest[1] - rest[0]) / 4;
    for (let i = 0; i < 4; i++) expect(await drawsIn(page, [rest[0] + i * q, rest[0] + (i + 1) * q]), `quarter ${i} of the rest`).toBeGreaterThan(0);
    await quietOffScreen(page);
    expect(errors).toEqual([]);
  });

  // Each frame: is the still showing over a stage that's no longer covered
  // (ms after the lift: the cover goes as the rise starts), and when does the
  // scene go live and the headset finish drawing?
  const watchStill = (page) =>
    page.addInitScript(() => {
      window.__still = { shownUncovered: [], live: undefined, drawn: undefined };
      const step = () => {
        const img = document.querySelector('[data-hero-stage] img[src*="headset-still"]');
        const cover = document.querySelector("[data-hero-cover]");
        const sc = document.querySelector("[data-hero-stage] [data-scene]");
        if (document.querySelector("[data-curtain]")?.dataset.curtain === "lifting") window.__liftAt ??= performance.now();
        if (img && cover && sc) {
          const s = getComputedStyle(img);
          const uncovered = new DOMMatrix(getComputedStyle(cover).transform).a < 0.999;
          if (uncovered && s.visibility === "visible" && Number(s.opacity) > 0.01) window.__still.shownUncovered.push(performance.now() - (window.__liftAt ?? 0));
          if (sc.dataset.scene === "live") window.__still.live ??= performance.now();
          if (document.querySelector("[data-hero-stage]").dataset.headset === "drawn") window.__still.drawn ??= performance.now();
        }
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });

  test("full tier: the still never shows once the cover goes; the headset draws on", async ({ page }) => {
    const errors = trackErrors(page);
    await watchStill(page);
    await page.goto("/?tier=full");
    await drawn(page);
    const w = await page.evaluate(() => window.__still);
    expect(w.shownUncovered).toEqual([]);
    // Drawn on: it finishes about a draw's length after the scene goes live.
    expect(w.drawn - w.live).toBeGreaterThan(timing(ARRIVAL.draw).duration * 0.5);
    expect(errors).toEqual([]);
  });

  test("full tier, a late scene: the still fades in after the failsafe, then the headset takes over whole", async ({ page }) => {
    const errors = trackErrors(page);
    await watchStill(page);
    // The model arrives well after the failsafe.
    await page.route("**/models/headset.glb", async (route) => {
      await new Promise((r) => setTimeout(r, stillFailsafeMs() + 2000));
      await route.continue().catch(() => {});
    });
    await page.goto("/?tier=full");
    await arrived(page);
    const still = page.locator('[data-hero-stage] img[src*="headset-still"]');
    await expect(still).toHaveCSS("opacity", "1", { timeout: 10_000 });
    await expect(scene(page)).toHaveAttribute("data-scene", "fallback");
    await drawn(page);
    const w = await page.evaluate(() => window.__still);
    // Hidden until the failsafe (counted from the reveal, which comes a
    // little after the lift starts), then shown.
    expect(w.shownUncovered.length).toBeGreaterThan(0);
    expect(Math.min(...w.shownUncovered)).toBeGreaterThan(stillFailsafeMs() - 300);
    // No erase: the headset is whole by the frame the scene goes live.
    expect(w.drawn).toBeLessThanOrEqual(w.live + 50);
    await expect(still).toBeHidden();
    expect(errors).toEqual([]);
  });

  // The trail (plan Task 14): the pointer paints the in-game headset in, a
  // resting pointer holds it open, and taps burst it open on phones.
  // The pointer on its own: ?ghost=0 takes the ghost's lap out.
  test("desktop: the pointer reveals the in-game headset, and a resting pointer holds it", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop");
    const errors = trackErrors(page);
    // Count the stage canvas's draws; note the draw's end (the scan's clock).
    await countDraws(page);
    await page.goto("/?tier=full&ghost=0");
    await arrived(page);
    await expect(page.locator("[data-hero-stage]")).toHaveAttribute("data-headset-warm", "", { timeout: 20_000 });
    const bb = await page.locator("[data-hero-stage]").boundingBox();
    const at = (fx, fy) => [bb.x + bb.width * fx, bb.y + bb.height * fy];
    // A crop round the left cup, and the pixels in it that differ from `before`
    // (stage fractions, on the head-and-shoulders fit: the cup spans about
    // x 0.13–0.31, y 0.40–0.68).
    const clip = { x: bb.x + bb.width * 0.1, y: bb.y + bb.height * 0.36, width: bb.width * 0.26, height: bb.height * 0.34 };
    const crop = async () => {
      await frames(page);
      return raw(await page.screenshot({ clip }));
    };
    // The empty state: the pointer parked in the stage's far corner.
    await page.mouse.move(...at(0.05, 0.95), { steps: 3 });
    await page.waitForTimeout(900);
    const before = await crop();
    // Mid-sweep: the pointer has just crossed the cup.
    await page.mouse.move(...at(0.08, 0.52));
    await page.mouse.move(...at(0.26, 0.52), { steps: 12 });
    expect(changedPixels(before, await crop())).toBeGreaterThan(300);
    // Resting on it for a second: held.
    await page.waitForTimeout(1000);
    const held = await crop();
    const revealed = changedPixels(before, held);
    expect(revealed).toBeGreaterThan(400);
    // Still held a moment later: nothing faded (the idle scan's band may
    // still pass over the lines, a small change by comparison).
    await page.waitForTimeout(500);
    expect(changedPixels(held, await crop())).toBeLessThan(revealed / 4);
    // No continuous redraw while it holds. The scan draws too, so measure in
    // a scan's rest: a nudge on the cup at 0.3 s into a period puts the next
    // 1.3 to 2.2 s after it, with the ribbon gone; count the draws from
    // 1.75 s to 2.6 s into the period.
    const P = SCAN.periodS * 1000, S = SCAN.sweepS * 1000;
    const phase = () => page.evaluate((P) => (performance.now() - window.__drawnAt) % P, P);
    await page.waitForFunction((P) => { const ph = (performance.now() - window.__drawnAt) % P; return ph > 300 && ph < 450; }, P, { polling: "raf", timeout: 10_000 });
    await page.mouse.move(...at(0.26, 0.525));
    await page.waitForFunction(([P, from]) => (performance.now() - window.__drawnAt) % P > from, [P, S + 250], { polling: "raf", timeout: 10_000 });
    const n0 = await page.evaluate(() => window.__draws.length);
    await page.waitForFunction(([P, to]) => (performance.now() - window.__drawnAt) % P > to, [P, P - 400], { polling: "raf", timeout: 10_000 });
    expect(await page.evaluate(() => window.__draws.length)).toBe(n0);
    expect(await phase()).toBeLessThan(P - 100);
    // Off the cup (the far corner): the reveal shrinks away within the
    // trail's life.
    await page.mouse.move(...at(0.05, 0.95), { steps: 3 });
    await page.waitForTimeout(TRAIL.lifeS * 1000 + 200);
    expect(changedPixels(before, await crop())).toBeLessThan(revealed / 4);
    expect(errors).toEqual([]);
  });

  // No box round the photo (round-2 spec § 8), and nothing lit off the
  // headset (Damian, 2026-12-01: "contained in just the headset and not the
  // whole box"): a sweep across the stage's left or right edge, above the
  // headset, tints nothing inside the stage (the site's 2D cursor mist stops
  // at it) and shows no step where the stage box ends.
  for (const theme of ["light", "dark"]) {
    test(`desktop (${theme}): off the headset the trail tints nothing in the stage, with no step at its edges`, async ({ page }, info) => {
      test.skip(info.project.name !== "desktop");
      await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
      await page.goto("/?tier=full");
      await arrived(page);
      await expect(page.locator("[data-hero-stage]")).toHaveAttribute("data-headset-warm", "", { timeout: 20_000 });
      // The dev badge and the site's cursor ring and dot are not the tint.
      await page.addStyleTag({ content: "nextjs-portal,.cursor-ring,.cursor-dot{display:none!important}" });
      const bb = await page.locator("[data-hero-stage]").boundingBox();
      const y = Math.round(bb.y + bb.height * 0.2); // above the headset
      const ROWS = 20;
      // Off the stage, top left: the empty frame.
      await page.mouse.move(5, 5);
      await page.waitForTimeout(1500);
      await frames(page);
      const base = await sharp(await page.screenshot()).raw().toBuffer({ resolveWithObject: true });
      const W = base.info.width, C = base.info.channels;
      // The tint at column x: the summed channel change from the empty frame,
      // averaged over 2·ROWS+1 rows round y (light darkens, dark lifts: abs).
      const tint = (shot, x) => {
        let s = 0;
        for (let yy = y - ROWS; yy <= y + ROWS; yy++) {
          const i = (yy * W + x) * C;
          s += shot[i] - base.data[i] + shot[i + 1] - base.data[i + 1] + shot[i + 2] - base.data[i + 2];
        }
        return Math.abs(s / (2 * ROWS + 1));
      };
      for (const [edge, dir] of [[Math.round(bb.x), 1], [Math.round(bb.x + bb.width), -1]]) {
        await page.mouse.move(5, 5);
        await page.waitForTimeout(800);
        // From 160 px outside the edge to 110 px inside it, mid-trail.
        await page.mouse.move(edge - dir * 160, y);
        await page.mouse.move(edge + dir * 110, y, { steps: 18 });
        await frames(page);
        const shot = await sharp(await page.screenshot()).raw().toBuffer();
        // Well inside the stage, off the headset, nothing tints (the old 3D
        // mist read 12 and more here).
        let inside = 0;
        for (let d = 70; d <= 100; d += 5) inside = Math.max(inside, tint(shot, edge + dir * d));
        expect(inside, `no tint inside the stage, off the headset (${edge})`).toBeLessThan(3);
        // No step across the edge: column to column, ±30 px round it.
        // The bug gave a step of ~13; the mist's own gradient reads ~2; 5 leaves margin and still catches the edge.
        let step = 0;
        for (let x = edge - 30; x < edge + 30; x++) step = Math.max(step, Math.abs(tint(shot, x + 1) - tint(shot, x)));
        expect(step, `the step at the stage edge (${edge})`).toBeLessThan(5);
      }
    });
  }

  // The ghost (Damian, 2026-12-01): it laps the whole headset all the time,
  // the pointer on the photo doesn't stop it, leaving the photo doesn't
  // restart it, and it lights the headset's own shape, never the stage box.
  // Read from the canvas alone (the page hidden and see-through): the
  // in-game shell is its opaque, near-black, colourless pixels (the
  // wireframe is faint ink or electric). Pointer events are sent to the stage
  // itself, so they reach it with the page hidden.
  const ghost = (page) => {
    const pointer = (type, fx, fy) =>
      page.locator("[data-hero-stage]").evaluate((el, [type, fx, fy]) => {
        const r = el.getBoundingClientRect();
        el.dispatchEvent(new PointerEvent(type, { pointerType: "mouse", pointerId: 1, isPrimary: true, clientX: r.left + r.width * fx, clientY: r.top + r.height * fy }));
      }, [type, fx, fy]);
    // The canvas over the stage: { data, W, H } with straight alpha.
    const canvasShot = async () => {
      await frames(page);
      const clip = await page.locator("[data-hero-stage]").boundingBox();
      const { data, info } = await sharp(await page.screenshot({ omitBackground: true, clip, scale: "css" })).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      return { data, W: info.width, H: info.height };
    };
    // The in-game shell in a shot: its pixel count, centroid and top and
    // bottom rows, in stage fractions.
    const shell = ({ data, W, H }) => {
      let n = 0, sx = 0, sy = 0, y0 = Infinity, y1 = -Infinity;
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const i = (y * W + x) * 4;
          const [r, g, b, a] = [data[i], data[i + 1], data[i + 2], data[i + 3]];
          if (a > 200 && Math.max(r, g, b) < 110 && Math.max(r, g, b) - Math.min(r, g, b) < 30) {
            n++;
            sx += x;
            sy += y;
            y0 = Math.min(y0, y);
            y1 = Math.max(y1, y);
          }
        }
      }
      return { n, x: n ? sx / n / W : null, y: n ? sy / n / H : null, top: y0 / H, bottom: y1 / H };
    };
    return { pointer, canvasShot, shell };
  };
  const ready = async (page, query = "") => {
    await page.goto(`/?tier=full${query}`);
    await arrived(page);
    await expect(page.locator("[data-hero-stage]")).toHaveAttribute("data-headset-warm", "", { timeout: 20_000 });
    await canvasOnly(page);
  };

  test("desktop: the ghost plays with the pointer on the photo and doesn't restart when it leaves", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop");
    const errors = trackErrors(page);
    await ready(page);
    const { pointer, canvasShot, shell } = ghost(page);
    // The pointer on the photo, moving, in its bottom-left corner (the
    // hoodie: no headset there, so its own trail lights nothing). The old
    // ghost stopped for a moving pointer: here it laps on.
    await pointer("pointerenter", 0.05, 0.95);
    const lit = [];
    const t0 = Date.now();
    for (let i = 0; Date.now() - t0 < 1500; i++) {
      await pointer("pointermove", 0.05 + (i % 2) * 0.01, 0.95);
      lit.push(shell(await canvasShot()).n);
    }
    expect(Math.max(...lit), "the ghost lights the headset with the pointer on the photo").toBeGreaterThan(150);
    // In and out of the stage every quarter second, for a lap and a half.
    // The old ghost started over from its first point on every leave, so it
    // only ever lit the left cup; one that runs on goes all the way round.
    const seen = [];
    const t1 = Date.now();
    for (let i = 0; Date.now() - t1 < TRAIL.loopS * 1500; i++) {
      if (i % 2) await pointer("pointerleave", -0.1, 0.5);
      else {
        await pointer("pointerenter", 0.05, 0.95);
        await pointer("pointermove", 0.06, 0.95);
      }
      const s = shell(await canvasShot());
      if (s.n > 150) seen.push(s);
    }
    const xs = seen.map((s) => s.x), ys = seen.map((s) => s.y);
    expect(seen.length).toBeGreaterThan(4);
    expect(Math.min(...xs), "it reaches the left side").toBeLessThan(0.42);
    expect(Math.max(...xs), "and the right side").toBeGreaterThan(0.58);
    expect(Math.max(...ys) - Math.min(...ys), "and goes up and down the headset").toBeGreaterThan(0.12);
    expect(errors).toEqual([]);
  });

  test("desktop: the ghost covers the whole headset, top to bottom, and lights nothing off its shape", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop");
    const errors = trackErrors(page);
    // The headset's shape: the in-game layer held full (dev-only ?trail=1),
    // its clearly drawn pixels, grown by 3 px for the antialiased rim.
    await ready(page, "&trail=1");
    const { pointer, canvasShot, shell } = ghost(page);
    const ref = await canvasShot();
    const { W, H } = ref;
    const inside = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (ref.data[(y * W + x) * 4 + 3] <= 26) continue;
        for (let dy = -3; dy <= 3; dy++) {
          for (let dx = -3; dx <= 3; dx++) {
            const yy = y + dy, xx = x + dx;
            if (yy >= 0 && yy < H && xx >= 0 && xx < W) inside[yy * W + xx] = 1;
          }
        }
      }
    }
    const full = shell(ref);
    expect(full.n).toBeGreaterThan(2000);
    // The ghost for a lap, with a pointer sweeping the stage, above the
    // headset and across it (the old trail misted the box all round both).
    await ready(page);
    let top = Infinity, bottom = -Infinity, outside = 0, worst = 0;
    const t0 = Date.now();
    await pointer("pointerenter", 0.1, 0.12);
    for (let i = 0; Date.now() - t0 < (TRAIL.loopS + 0.5) * 1000; i++) {
      const f = (i % 10) / 10;
      await pointer("pointermove", 0.1 + 0.8 * f, i % 20 < 10 ? 0.12 : 0.85);
      const shot = await canvasShot();
      expect(shot.W).toBe(W);
      expect(shot.H).toBe(H);
      const s = shell(shot);
      if (s.n > 0) {
        top = Math.min(top, s.top);
        bottom = Math.max(bottom, s.bottom);
      }
      for (let p = 0; p < W * H; p++) {
        const a = shot.data[p * 4 + 3];
        if (a > 6 && !inside[p]) {
          outside++;
          worst = Math.max(worst, a);
        }
      }
    }
    expect(outside, `pixels drawn off the headset's shape (strongest alpha ${worst})`).toBe(0);
    // Over a lap the shell it lights spans the headset's own, top to bottom.
    const span = full.bottom - full.top;
    expect(top, "the lap reaches the band's top").toBeLessThan(full.top + span * 0.1);
    expect(bottom, "and the cups' and mic's bottom").toBeGreaterThan(full.bottom - span * 0.1);
    expect(errors).toEqual([]);
  });

  test("phones: a tap bursts the in-game headset open and takes the hint away", async ({ page }, info) => {
    test.skip(info.project.name !== "mobile");
    const errors = trackErrors(page);
    // The tap on its own: ?ghost=0 takes the ghost's lap out.
    await page.goto("/?tier=full&ghost=0");
    await arrived(page);
    await expect(page.locator("[data-hero-stage]")).toHaveAttribute("data-headset-warm", "", { timeout: 20_000 });
    const hint = page.locator("[data-hud-hint]");
    await expect(hint).toBeVisible();
    const bb = await page.locator("[data-hero-stage]").boundingBox();
    const clip = { x: bb.x + bb.width * 0.2, y: bb.y + bb.height * 0.2, width: bb.width * 0.6, height: bb.height * 0.3 };
    const crop = async () => {
      await frames(page);
      return raw(await page.screenshot({ clip }));
    };
    const before = await crop();
    await page.touchscreen.tap(bb.x + bb.width * 0.5, bb.y + bb.height * 0.36);
    await page.waitForTimeout(250);
    expect(changedPixels(before, await crop())).toBeGreaterThan(400);
    await expect(hint).toBeHidden();
    expect(errors).toEqual([]);
  });

  test.describe("reduced motion", () => {
    test.use({ reducedMotion: "reduce" });
    test("shows the still, with no canvas", async ({ page }) => {
      const errors = trackErrors(page);
      const still = page.locator('[data-hero-stage] img[src*="headset-still"]');
      await page.goto("/?tier=full");
      await arrived(page);
      await expect(still).toBeVisible();
      await expect(still).toHaveCSS("opacity", "1");
      await expect(page.locator("[data-stage]")).toHaveCount(0);
      // No canvas, so no trail to play with, and no hint saying so.
      await expect(page.locator("[data-hud-hint]")).toBeHidden();
      expect(errors).toEqual([]);
    });
  });
});

// The exit (round 2 spec § 1: minimise to the centre): scrolling from the
// hero, the photo is held on screen and shrinks, its own 4:5, into a small
// card in the centre of the screen (About's card). A pin holds the card there
// while About's big serif lines pass behind it, then it scrolls away and the
// manifesto follows, centred. Once the card lands its signature draws itself
// in about 1.2 s, with no further scroll; back up in the hero it clears.
test.describe("the exit", () => {
  // Scrolls to `p` of the way from the top to the landing (About under the
  // nav, where its pin starts to hold the card), and waits three frames
  // (Lenis follows the instant jump on its next ticks).
  const scrollToP = async (page, p) => {
    await page.evaluate(async (p) => {
      const end = document.getElementById("about").getBoundingClientRect().top + scrollY - 80;
      scrollTo({ top: Math.round(end * p), behavior: "instant" });
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))));
    }, p);
  };
  // A visitor's scroll: through the ps in turn.
  const glide = async (page, ps) => {
    for (const p of ps) await scrollToP(page, p);
  };
  const opacity = (page) => hud(page).evaluate((el) => Number(getComputedStyle(el).opacity));
  const layer = (page) => page.locator("[data-hero-exit]");
  const aboutCard = (page) => page.locator("#about [data-about-card]");
  // The share of the card's signature drawn, by length (each stroke's
  // pathLength is 1: its drawn share is 1 - its dash offset).
  const drawn = (page) =>
    page.locator("#about [data-about-card] [data-sign-ink]").evaluate((g) => {
      let done = 0, total = 0;
      for (const p of g.querySelectorAll("path")) {
        const len = Number(p.dataset.len);
        const share = Math.min(1, Math.max(0, 1 - parseFloat(getComputedStyle(p).strokeDashoffset || "0")));
        done += len * share;
        total += len;
      }
      return done / total;
    });
  const near = (a, b, px = 2) => {
    for (const k of ["left", "top", "width", "height"]) expect(Math.abs(a[k] - b[k]), k).toBeLessThanOrEqual(px);
  };
  // The screen's width less the scrollbar's gutter (html keeps it: scrollbar-gutter stable).
  const viewport = (page) => page.evaluate(() => ({ w: document.body.clientWidth, h: innerHeight }));

  test("the server HTML has About's centred 4:5 card with the whole signature, the big lines, and no hero copy of it", async ({ request }) => {
    const html = await (await request.get("/")).text();
    const about = html.match(/<section[^>]*id="about"[^>]*>[\s\S]*?<\/section>/)[0];
    const cardHtml = about.match(/<figure[^>]*data-about-card[^>]*>[\s\S]*?<\/figure>/)?.[0];
    expect(cardHtml).toBeTruthy();
    expect(cardHtml).toMatch(/<img[^>]*hoodie@800\.webp/);
    expect((cardHtml.match(/<path /g) ?? []).length).toBe(5);
    expect(about).toContain("data-about-pin");
    expect((about.match(/data-about-line=/g) ?? []).length).toBeGreaterThanOrEqual(3);
    expect(html).not.toContain("data-hero-sign");
    expect(html).not.toContain("data-hero-square");
    expect(html).not.toContain("data-hero-block");
    expect(html).not.toContain("data-handoff-target");
  });

  test("the HUD fades and the name sinks; back at the top the hero is whole again", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/");
    await arrived(page);
    const stage = await box(page.locator("[data-hero-stage]"));
    expect(await opacity(page)).toBe(1);
    await scrollToP(page, 0.5);
    expect(await opacity(page)).toBeLessThan(0.05);
    const line = await page.locator("[data-hero-line]").first().evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m42);
    expect(line).toBeGreaterThan(1);
    await scrollToP(page, 0);
    expect(await opacity(page)).toBe(1);
    await expect(page.locator("[data-hero-line]").first()).toHaveCSS("transform", /^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
    await expect(layer(page)).toHaveCSS("transform", "none");
    await expect(layer(page)).toHaveCSS("clip-path", "none");
    near(await box(layer(page)), stage, 1);
    expect(errors).toEqual([]);
  });

  test("the photo shrinks, its own 4:5, to a card in the centre of the screen, and grows back on the way up", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/");
    await arrived(page);
    const stage = await box(page.locator("[data-hero-stage]"));
    near(await box(layer(page)), stage, 1);
    const vp = await viewport(page);
    // Early on it is held where it was on screen while the page moves.
    await scrollToP(page, 0.1);
    near(await box(layer(page)), stage, 2);
    // Midway it is smaller than the stage, bigger than the card, still 4:5.
    await scrollToP(page, 0.6);
    const mid = await box(layer(page));
    const target = await box(aboutCard(page));
    expect(mid.width).toBeLessThan(stage.width);
    expect(mid.width).toBeGreaterThan(target.width);
    expect(Math.abs(mid.width / mid.height - 0.8)).toBeLessThanOrEqual(0.02);
    // Landed: centred (x within 2 px of the screen's centre), 4:5 ±0.02,
    // small, and exactly where About's card is.
    await scrollToP(page, 1);
    const end = await box(layer(page));
    const card = await box(aboutCard(page));
    expect(Math.abs(card.left + card.width / 2 - vp.w / 2)).toBeLessThanOrEqual(2);
    expect(Math.abs(card.top + card.height / 2 - vp.h / 2)).toBeLessThanOrEqual(4);
    expect(Math.abs(card.width / card.height - 0.8)).toBeLessThanOrEqual(0.02);
    expect(card.height).toBeLessThan(vp.h * 0.5);
    near(end, card);
    // Back up, the photo grows back into the stage.
    await glide(page, [0.6, 0.3, 0]);
    near(await box(layer(page)), stage, 1);
    expect(errors).toEqual([]);
  });

  // The held photo is position: fixed (the compositor holds it on any
  // scroll, touch momentum included); the scroll handler only writes its
  // screen-space shrink. Read right after a scroll, before any scroll event
  // or frame has run, its box hasn't moved.
  test("the held photo stays put on screen between a scroll and the next frame", async ({ page }) => {
    await page.goto("/");
    await arrived(page);
    const r = await page.evaluate(async () => {
      const end = document.getElementById("about").getBoundingClientRect().top + scrollY - 80;
      const layer = document.querySelector("[data-hero-exit]");
      const out = [];
      for (const p of [0.05, 0.3, 0.6, 0.9]) {
        scrollTo({ top: Math.round(end * p), behavior: "instant" });
        await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(res))));
        const a = layer.getBoundingClientRect();
        scrollBy({ top: 40, behavior: "instant" });
        const b = layer.getBoundingClientRect();
        out.push({ p, dx: b.left - a.left, dy: b.top - a.top, dw: b.width - a.width, position: getComputedStyle(layer).position });
      }
      return out;
    });
    for (const o of r) {
      expect(o.position, `p ${o.p}`).toBe("fixed");
      expect(Math.abs(o.dy), `p ${o.p}`).toBeLessThanOrEqual(0.5);
      expect(Math.abs(o.dx), `p ${o.p}`).toBeLessThanOrEqual(0.5);
      expect(Math.abs(o.dw), `p ${o.p}`).toBeLessThanOrEqual(0.5);
    }
  });

  test("the card is held while About's big lines pass behind it, then it scrolls away and the manifesto is centred", async ({ page }) => {
    await page.goto("/");
    await arrived(page);
    await glide(page, [0.5, 0.9, 1]);
    const vp = await viewport(page);
    const landed = await box(aboutCard(page));
    // The pin (with the card) sits over the lines.
    const z = await page.evaluate(() => ({
      pin: Number(getComputedStyle(document.querySelector("#about [data-about-pin]")).zIndex),
      lines: Number(getComputedStyle(document.querySelector("#about [data-about-lines]")).zIndex),
    }));
    expect(z.pin).toBeGreaterThan(z.lines);
    // Scroll on: the card holds still while a line crosses it, under it.
    let crossed = 0;
    for (let dy = 0; dy < vp.h * 2.5; dy += Math.round(vp.h / 8)) {
      const r = await page.evaluate(async (dy) => {
        const end = document.getElementById("about").getBoundingClientRect().top + scrollY - 80;
        scrollTo({ top: Math.round(end + dy), behavior: "instant" });
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))));
        const card = document.querySelector("#about [data-about-card]");
        const c = card.getBoundingClientRect();
        const runway = document.querySelector("#about [data-about-runway]").getBoundingClientRect();
        const pin = document.querySelector("#about [data-about-pin]").getBoundingClientRect();
        const held = runway.bottom > pin.bottom + 1;
        const over = [...document.querySelectorAll("#about [data-about-line]")].find((l) => {
          const b = l.getBoundingClientRect();
          return b.right > c.left && b.left < c.right && b.bottom > c.top && b.top < c.bottom;
        });
        const top = document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2);
        return { held, c: c.toJSON(), over: Boolean(over), cardOnTop: Boolean(top?.closest("[data-about-card]")) };
      }, dy);
      if (!r.held) break;
      near(r.c, landed, 1);
      if (r.over) {
        crossed++;
        expect(r.cardOnTop).toBe(true);
      }
    }
    expect(crossed).toBeGreaterThan(0);
    // Then the card scrolls up and away, and the manifesto is centred.
    const manifesto = page.locator("#about [data-about-manifesto]");
    await manifesto.evaluate(async (el) => {
      const r = el.getBoundingClientRect();
      scrollTo({ top: Math.round(r.top + scrollY - (innerHeight - r.height) / 2), behavior: "instant" });
      await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(res))));
    });
    const card = await box(aboutCard(page));
    expect(card.bottom).toBeLessThanOrEqual(0);
    const m = await box(manifesto);
    expect(Math.abs(m.left + m.width / 2 - vp.w / 2)).toBeLessThanOrEqual(2);
    await expect(manifesto).toHaveCSS("text-align", "center");
    await expect(manifesto).toBeInViewport();
  });

  test("the signature waits while the card moves, draws itself once it lands, whole within about 1.4 s with no further scroll", async ({ page }) => {
    await page.goto("/");
    await arrived(page);
    await expect(page.locator("[data-hero-sign]")).toHaveCount(0);
    for (const p of [0.3, 0.6, 0.9, 0.99]) {
      await scrollToP(page, p);
      await expect(aboutCard(page)).toHaveCSS("visibility", "hidden");
      expect(await drawn(page)).toBe(0);
    }
    // Land, then only watch.
    const r = await page.evaluate(async () => {
      const paths = [...document.querySelectorAll("#about [data-about-card] [data-sign-ink] path")];
      const share = () => {
        let done = 0, total = 0;
        for (const p of paths) {
          const len = Number(p.dataset.len);
          done += len * Math.min(1, Math.max(0, 1 - parseFloat(getComputedStyle(p).strokeDashoffset || "0")));
          total += len;
        }
        return done / total;
      };
      const end = document.getElementById("about").getBoundingClientRect().top + scrollY - 80;
      scrollTo({ top: Math.round(end), behavior: "instant" });
      const t0 = performance.now();
      const samples = [];
      while (performance.now() - t0 < 3000) {
        await new Promise((res) => requestAnimationFrame(res));
        const s = share();
        samples.push(s);
        if (s >= 0.999) return { done: performance.now() - t0, samples };
      }
      return { done: null, samples };
    });
    expect(r.done).not.toBeNull();
    expect(r.done).toBeLessThanOrEqual(1400);
    // Drawn over time, not all at once.
    expect(r.samples[0]).toBeLessThan(0.5);
    expect(r.samples.some((s) => s > 0.2 && s < 0.8)).toBe(true);
    // Electric, in the theme's own electric.
    const stroke = await aboutCard(page).locator("[data-sign-ink] path").first().evaluate((p) => getComputedStyle(p).stroke);
    expect(stroke).toBe("rgb(37, 99, 235)");
    // One line: no second colour under it.
    expect(await aboutCard(page).locator("[data-about-sign] g").count()).toBe(1);
  });

  test("scrolling back up to the hero clears the signature, and it draws again on the next landing", async ({ page }) => {
    await page.goto("/");
    await arrived(page);
    await glide(page, [0.5, 0.9, 1]);
    await expect.poll(() => drawn(page), { timeout: 3000 }).toBeCloseTo(1, 3);
    await glide(page, [0.7, 0.3, 0]);
    expect(await drawn(page)).toBe(0);
    await glide(page, [0.5, 0.9, 1]);
    // It draws again: part way first, then whole.
    await expect.poll(() => drawn(page), { timeout: 3000 }).toBeCloseTo(1, 3);
    const again = await page.evaluate(() => document.querySelector("#about [data-about-card]").dataset.sign);
    expect(again).toBe("done");
  });

  test("the exit moves only transforms, clips and opacity on scroll", async ({ page }) => {
    await page.goto("/");
    await arrived(page);
    // The inline styles the exit adds over the server's own.
    const styled = () =>
      page.evaluate(() =>
        [...document.querySelectorAll("[data-hud], [data-hero-line], [data-hero-exit], [data-hero-card], [data-hero-headset], #about [data-about-card], #about [data-about-pin]")].map((n) => [...n.style])
      );
    const rest = await styled();
    for (const p of [0.3, 0.7, 1]) {
      await scrollToP(page, p);
      const now = await styled();
      const added = now.flatMap((props, i) => props.filter((prop) => !rest[i].includes(prop)));
      expect(added.length).toBeGreaterThan(0);
      for (const prop of new Set(added)) expect(["transform", "opacity", "clip-path"]).toContain(prop);
    }
  });

  // Lands on the finished state: the card in the centre, the whole signature
  // with no draw, the hero's layer away.
  const finished = async (page) => {
    await expect.poll(() => drawn(page), { timeout: 15_000 }).toBeCloseTo(1, 3);
    await expect(aboutCard(page)).toHaveCSS("visibility", "visible");
    await expect(layer(page)).toHaveCSS("visibility", "hidden");
    const vp = await viewport(page);
    const c = await box(aboutCard(page));
    expect(Math.abs(c.left + c.width / 2 - vp.w / 2)).toBeLessThanOrEqual(2);
  };

  test("a /#about load lands on the finished card with the whole signature", async ({ page }) => {
    const errors = trackErrors(page);
    await page.addInitScript(() => {
      window.__drawing = 0;
      new MutationObserver(() => {
        if (document.querySelector("#about [data-about-card]")?.dataset.sign === "drawing") window.__drawing++;
      }).observe(document, { subtree: true, attributes: true, attributeFilter: ["data-sign"] });
    });
    await page.goto("/#about");
    await expect.poll(async () => Math.round((await box(page.locator("#about"))).top), { timeout: 15_000 }).toBeLessThanOrEqual(100);
    await finished(page);
    expect(await page.evaluate(() => window.__drawing)).toBe(0);
    expect(errors).toEqual([]);
  });

  test("a reload on About comes back to the finished card", async ({ page }) => {
    await page.goto("/");
    await arrived(page);
    await glide(page, [0.5, 0.9, 1]);
    await page.waitForTimeout(600);
    await page.reload();
    await finished(page);
  });

  test("Back onto About lands on the finished card", async ({ page }) => {
    await page.goto("/");
    await arrived(page);
    await glide(page, [0.5, 0.9, 1]);
    await page.waitForTimeout(1500);
    await page.evaluate(() => document.querySelector('#about a[href="/services"]').click());
    await expect(page).toHaveURL(/\/services$/);
    await expect(page.locator("[data-curtain]")).toHaveAttribute("data-curtain", "idle", { timeout: 20_000 });
    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
    // Back where the link was (below the card), with the exit finished.
    await expect.poll(() => page.evaluate(() => document.querySelector("#top[data-hero]").dataset.exit), { timeout: 15_000 }).toBe("landed");
    await expect.poll(() => drawn(page), { timeout: 15_000 }).toBeCloseTo(1, 3);
    await expect(layer(page)).toHaveCSS("visibility", "hidden");
  });

  test("a load below About (/#work) puts the exit in its final state", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/#work");
    await expect.poll(async () => Math.round((await box(page.locator("#work"))).top), { timeout: 15_000 }).toBeLessThanOrEqual(100);
    await expect.poll(() => drawn(page), { timeout: 10_000 }).toBeCloseTo(1, 3);
    await expect(hero(page)).toHaveAttribute("data-exit", "landed");
    await expect(layer(page)).toHaveCSS("visibility", "hidden");
    expect(errors).toEqual([]);
  });

  test("one photo at a time: About's card is invisible until the photo lands on it, then the hero's layer goes", async ({ page }) => {
    await page.goto("/");
    await arrived(page);
    await expect(aboutCard(page)).toHaveCSS("visibility", "hidden");
    await scrollToP(page, 0.95);
    await expect(aboutCard(page)).toHaveCSS("visibility", "hidden");
    await expect(layer(page)).toHaveCSS("visibility", "visible");
    await expect(photo(page)).toBeVisible();
    await scrollToP(page, 1);
    await expect(aboutCard(page)).toHaveCSS("visibility", "visible");
    await expect(layer(page)).toHaveCSS("visibility", "hidden");
    await scrollToP(page, 0.95);
    await expect(aboutCard(page)).toHaveCSS("visibility", "hidden");
    await expect(layer(page)).toHaveCSS("visibility", "visible");
  });

  test("one photo at a time: without JS About's card photo is visible", async ({ browser }, info) => {
    const viewport = info.project.name === "mobile" ? { width: 390, height: 844 } : { width: 1440, height: 900 };
    const ctx = await browser.newContext({ javaScriptEnabled: false, viewport });
    const page = await ctx.newPage();
    await page.goto("/");
    await expect(page.locator("#about [data-about-card] img")).toBeVisible();
    await ctx.close();
  });

  test("one photo at a time: a live reduced-motion toggle shows the card and tears the exit down, and back again", async ({ page }) => {
    await page.goto("/");
    await arrived(page);
    await scrollToP(page, 0.6);
    await expect(hero(page)).toHaveAttribute("data-exit", "out");
    await expect(aboutCard(page)).toHaveCSS("visibility", "hidden");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(aboutCard(page)).toBeVisible();
    await expect(aboutCard(page).locator("img")).toBeVisible();
    await expect(hero(page)).not.toHaveAttribute("data-exit", /.*/);
    await expect(layer(page)).toHaveCSS("transform", "none");
    expect(await drawn(page)).toBe(1);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await expect(aboutCard(page)).toHaveCSS("visibility", "hidden");
    await glide(page, [0.9, 1]);
    await expect(hero(page)).toHaveAttribute("data-exit", "landed");
    await expect(aboutCard(page)).toHaveCSS("visibility", "visible");
    near(await box(layer(page)), await box(aboutCard(page)));
  });

  // The exit follows the scroll from mount: a scroll during the arrival's
  // rise moves the photo (the rise composes inside the layer) instead of
  // leaving it frozen at rest until the arrival ends, then jumping.
  test("a scroll during the arrival moves the photo at once, before the arrival ends", async ({ page }) => {
    await page.goto("/");
    // Scroll in the very frame the arrival starts playing, and measure while
    // it still plays (asserted below, so this can't stop testing its claim).
    const r = await page.evaluate(async () => {
      const hero = document.querySelector("#top[data-hero]");
      const t0 = performance.now();
      while (hero.dataset.arrival !== "playing") {
        if (performance.now() - t0 > 20_000) return { timeout: true };
        await new Promise((res) => requestAnimationFrame(res));
      }
      const end = document.getElementById("about").getBoundingClientRect().top + scrollY - 80;
      scrollTo({ top: Math.round(end * 0.7), behavior: "instant" });
      await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(res))));
      const layer = hero.querySelector("[data-hero-exit]");
      return { arrival: hero.dataset.arrival, transform: getComputedStyle(layer).transform, exit: hero.dataset.exit ?? null };
    });
    expect(r.timeout).toBeUndefined();
    expect(r.arrival).toBe("playing");
    expect(r.transform).not.toBe("none");
    expect(r.exit).toBe("out");
    // Still moving: no signature yet.
    expect(await drawn(page)).toBe(0);
    // And it lands where it should once the arrival is over.
    await arrived(page);
    await glide(page, [0.9, 1]);
    near(await box(layer(page)), await box(aboutCard(page)));
  });

  // The name's lines and the HUD text follow the scroll too, not their
  // arrival's held state until it ends: at p 0.3 the HUD is gone and the name
  // is partly sunk, while data-arrival is still "playing".
  test("a scroll during the arrival hands the name's lines and the HUD to the exit at once", async ({ page }) => {
    await page.goto("/");
    const r = await page.evaluate(async () => {
      const hero = document.querySelector("#top[data-hero]");
      const t0 = performance.now();
      while (hero.dataset.arrival !== "playing") {
        if (performance.now() - t0 > 20_000) return { timeout: true };
        await new Promise((res) => requestAnimationFrame(res));
      }
      const end = document.getElementById("about").getBoundingClientRect().top + scrollY - 80;
      scrollTo({ top: Math.round(end * 0.3), behavior: "instant" });
      await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
      const line = hero.querySelector("[data-hero-line]");
      const fade = hero.querySelector("[data-hud-fade], [data-hud-decode]");
      return {
        arrival: hero.dataset.arrival,
        lineInline: line.style.transform,
        lineAnims: line.getAnimations().length,
        hudInline: hero.querySelector("[data-hud]").style.opacity,
        fadeAnims: fade ? fade.getAnimations().length : 0,
      };
    });
    expect(r.timeout).toBeUndefined();
    expect(r.arrival).toBe("playing");
    expect(r.lineInline).toMatch(/^translateY\(/);
    expect(r.lineAnims).toBe(0);
    expect(r.hudInline).toBe("0");
    expect(r.fadeAnims).toBe(0);
    // The arrival still ends on time.
    await arrived(page);
    await expect(page.locator("[data-hero-line]").first()).toHaveCSS("transform", /matrix/);
  });

  test("reduced motion: the hero rests, then the centred 4:5 card with the whole signature, then the manifesto", async ({ browser }, info) => {
    const vp = info.project.name === "mobile" ? { width: 390, height: 844 } : { width: 1440, height: 900 };
    const ctx = await browser.newContext({ reducedMotion: "reduce", viewport: vp });
    const page = await ctx.newPage();
    await page.goto("/");
    await arrived(page);
    await expect(aboutCard(page)).toBeVisible();
    await scrollToP(page, 0.6);
    expect(await opacity(page)).toBe(1);
    await expect(layer(page)).toHaveCSS("transform", "none");
    // The card's signature is whole: no dash on any stroke.
    const dashes = await aboutCard(page).locator("path").evaluateAll((ps) => ps.map((p) => getComputedStyle(p).strokeDasharray));
    expect(dashes.length).toBe(5);
    for (const d of dashes) expect(d).toBe("none");
    await scrollToP(page, 1);
    const b = await box(aboutCard(page));
    const w = await page.evaluate(() => document.body.clientWidth);
    expect(Math.abs(b.width / b.height - 0.8)).toBeLessThanOrEqual(0.02);
    expect(Math.abs(b.left + b.width / 2 - w / 2)).toBeLessThanOrEqual(2);
    // The manifesto comes after the card, centred.
    const m = await box(page.locator("#about [data-about-manifesto]"));
    expect(m.top).toBeGreaterThan(b.bottom);
    await expect(page.locator("#about [data-about-manifesto]")).toHaveCSS("text-align", "center");
    await ctx.close();
  });

  test.describe("no JS", () => {
    test.use({ javaScriptEnabled: false });
    test("the hero is as at rest, then the centred card with the whole signature, then the manifesto", async ({ page }) => {
      await page.goto("/");
      await expect(photo(page)).toBeVisible();
      const card = aboutCard(page);
      await card.scrollIntoViewIfNeeded();
      await expect(card).toBeVisible();
      await expect(card.locator("img")).toBeVisible();
      await expect(card.locator("path").first()).toBeVisible();
      const dashes = await card.locator("path").evaluateAll((ps) => ps.map((p) => getComputedStyle(p).strokeDasharray));
      for (const d of dashes) expect(d).toBe("none");
      const b = await box(card);
      const w = await page.evaluate(() => document.body.clientWidth);
      expect(Math.abs(b.width / b.height - 0.8)).toBeLessThanOrEqual(0.02);
      expect(Math.abs(b.left + b.width / 2 - w / 2)).toBeLessThanOrEqual(2);
      await expect(page.locator("#about [data-about-manifesto]")).toHaveCSS("text-align", "center");
    });
  });

  test("the headset's lines are drawn down before the photo moves (stage canvas)", async ({ page }) => {
    await page.goto("/?tier=full");
    await arrived(page);
    await expect(page.locator("[data-hero-stage]")).toHaveAttribute("data-headset", "drawn", { timeout: 20_000 });
    // How many of the visible stage's pixels the canvas changes.
    const canvasPixels = async () => {
      const shot = async (on) => {
        await page.locator("[data-stage]").evaluate((el, on) => (el.style.visibility = on ? "" : "hidden"), on);
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        return page.screenshot({ animations: "disabled", clip });
      };
      const clip = await page.evaluate(() => {
        const r = document.querySelector("[data-hero-stage]").getBoundingClientRect();
        const x = Math.max(0, r.x), y = Math.max(0, r.y);
        return { x, y, width: Math.min(r.right, innerWidth) - x, height: Math.max(1, Math.min(r.bottom, innerHeight) - y) };
      });
      const a = await raw(await shot(true)), b = await raw(await shot(false));
      await page.locator("[data-stage]").evaluate((el) => (el.style.visibility = ""));
      return changedPixels(a, b);
    };
    const full = await canvasPixels();
    expect(full).toBeGreaterThan(500);
    await scrollToP(page, 0.07);
    await expect.poll(canvasPixels, { timeout: 8000 }).toBeLessThan(full);
    await scrollToP(page, 0.16);
    await expect.poll(canvasPixels, { timeout: 8000 }).toBeLessThan(50);
    // Back at the top it draws whole again.
    await scrollToP(page, 0);
    await expect.poll(canvasPixels, { timeout: 8000 }).toBeGreaterThan(full * 0.6);
  });
});
