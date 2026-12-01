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

// Revisions 2026-12-01 § 3 → Crop: the cut-out's own edge is the photo's
// edge. The only mask is a short fade at the very bottom, where the frame cuts
// the body at the chest; nothing fades the sides.
test("the photo has a clean edge: no side fade, only a short fade at the bottom", async ({ page }) => {
  await page.goto("/");
  await arrived(page);
  const mask = await photo(page).evaluate((el) => {
    const s = getComputedStyle(el);
    return s.maskImage || s.webkitMaskImage;
  });
  const gradients = mask.match(/linear-gradient\(/g) ?? [];
  expect(gradients, mask).toHaveLength(1);
  // One vertical gradient (to top), never a horizontal one.
  expect(mask).toMatch(/^linear-gradient\(to top|^linear-gradient\(0deg/);
  expect(mask).not.toMatch(/to right|to left|90deg|270deg/);
  // Short and tight: opaque from at most 8% up.
  const stop = Number(mask.match(/rgb\(0, 0, 0\) ([\d.]+)%/)?.[1]);
  expect(stop).toBeGreaterThan(0);
  expect(stop).toBeLessThanOrEqual(8);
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

  // Render on demand: draw calls only during the draw and each scan's
  // sweep; none in the scan's rest, and none at all off screen. Only the
  // stage canvas's own draws count.
  test("renders on demand: idle in the scan's rest and off screen", async ({ page }) => {
    const errors = trackErrors(page);
    await page.addInitScript(() => {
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
    await page.goto("/?tier=full");
    await drawn(page);
    // The in-game layer is readied on idle after the draw (its light bake
    // draws too), and the ghost loop starts then (no pointer is on the stage):
    // its swoop, and its trail's decay, draw. So measure a whole scan period
    // whose rest falls inside the ghost's rest, its sweep then its rest, with a
    // margin each side. Periods run from the draw's end.
    await expect(page.locator("[data-hero-stage]")).toHaveAttribute("data-headset-warm", "", { timeout: 15_000 });
    const P = SCAN.periodS * 1000, S = SCAN.sweepS * 1000;
    const { drawnAt, warmAt } = await page.evaluate(() => ({ drawnAt: window.__drawnAt, warmAt: window.__warmAt }));
    const w = warmAt - drawnAt;
    const ghostRest = [w + (TRAIL.swoopS + TRAIL.lifeS) * 1000 + 300, w + (TRAIL.swoopS + TRAIL.restS) * 1000 - 100];
    // The first scan period whose rest sits wholly in the ghost's rest.
    const k = Math.ceil((ghostRest[0] - S - 200) / P);
    expect((k + 1) * P - 200).toBeLessThanOrEqual(ghostRest[1]);
    const sweep = [k * P + 100, k * P + S - 200];
    const rest = [k * P + S + 200, (k + 1) * P - 200];
    await page.waitForFunction((end) => performance.now() > window.__drawnAt + end, rest[1] + 100, { timeout: 20_000 });
    const count = ([a, b]) => page.evaluate(([a, b]) => window.__draws.filter((t) => t >= window.__drawnAt + a && t < window.__drawnAt + b).length, [a, b]);
    expect(await count(sweep)).toBeGreaterThan(0);
    expect(await count(rest)).toBe(0);
    // The ghost itself draws: its swoop starts at the warm-up.
    expect(await count([w + 100, w + 1500])).toBeGreaterThan(0);
    // Off screen: scrolled just past the hero's bottom edge, so the hero
    // alone has left the viewport. Nothing, not even the scan.
    const below = await page.locator("#top[data-hero]").evaluate((el) => el.getBoundingClientRect().bottom + window.scrollY + 1);
    await page.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), below);
    await page.waitForTimeout(800);
    const n = await page.evaluate(() => window.__draws.length);
    await page.waitForTimeout(P);
    expect(await page.evaluate(() => window.__draws.length)).toBe(n);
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
  test("desktop: the pointer reveals the in-game headset, and a resting pointer holds it", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop");
    const errors = trackErrors(page);
    // Count the stage canvas's draws; note the draw's end (the scan's clock).
    await page.addInitScript(() => {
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
        if (window.__drawnAt === undefined && document.querySelector("[data-hero-stage]")?.dataset.headset === "drawn") window.__drawnAt = performance.now();
      }).observe(document, { subtree: true, attributes: true, attributeFilter: ["data-headset"] });
    });
    await page.goto("/?tier=full");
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
    // The empty state: the pointer parked in the stage's far corner (no
    // ghost: it's on the stage and has just moved).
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
    // 1.3 to 2.2 s after it, with the ribbon gone and the ghost (3 s idle) not
    // yet due; count the draws from 1.75 s to 2.6 s into the period.
    const P = SCAN.periodS * 1000, S = SCAN.sweepS * 1000;
    const phase = () => page.evaluate((P) => (performance.now() - window.__drawnAt) % P, P);
    await page.waitForFunction((P) => { const ph = (performance.now() - window.__drawnAt) % P; return ph > 300 && ph < 450; }, P, { polling: "raf", timeout: 10_000 });
    await page.mouse.move(...at(0.26, 0.525));
    await page.waitForFunction(([P, from]) => (performance.now() - window.__drawnAt) % P > from, [P, S + 250], { polling: "raf", timeout: 10_000 });
    const n0 = await page.evaluate(() => window.__draws.length);
    await page.waitForFunction(([P, to]) => (performance.now() - window.__drawnAt) % P > to, [P, P - 400], { polling: "raf", timeout: 10_000 });
    expect(await page.evaluate(() => window.__draws.length)).toBe(n0);
    expect(await phase()).toBeLessThan(P - 100);
    // Off the cup (the far corner; leaving the stage would start the ghost
    // right on the cup): the reveal shrinks away within the trail's life.
    await page.mouse.move(...at(0.05, 0.95), { steps: 3 });
    await page.waitForTimeout(TRAIL.lifeS * 1000 + 200);
    expect(changedPixels(before, await crop())).toBeLessThan(revealed / 4);
    expect(errors).toEqual([]);
  });

  // No box round the photo (round-2 spec § 8): the trail's tint fades out
  // inside the stage before its edges, so a sweep across the stage's left or
  // right edge shows no step where the stage box ends.
  for (const theme of ["light", "dark"]) {
    test(`desktop (${theme}): the trail's tint fades out before the stage's edges, with no step`, async ({ page }, info) => {
      test.skip(info.project.name !== "desktop");
      await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
      await page.goto("/?tier=full");
      await arrived(page);
      await expect(page.locator("[data-hero-stage]")).toHaveAttribute("data-headset-warm", "", { timeout: 20_000 });
      // The dev badge and the site's cursor ring and dot are not the tint.
      await page.addStyleTag({ content: "nextjs-portal,.cursor-ring,.cursor-dot{display:none!important}" });
      const bb = await page.locator("[data-hero-stage]").boundingBox();
      const y = Math.round(bb.y + bb.height * 0.2); // above the headset: only the mist draws here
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
        // The trail is live: well inside the stage it tints.
        let inside = 0;
        for (let d = 70; d <= 100; d += 5) inside = Math.max(inside, tint(shot, edge + dir * d));
        expect(inside, `the trail tints inside the stage (${edge})`).toBeGreaterThan(12);
        // No step across the edge: column to column, ±30 px round it.
        // The bug gave a step of ~13; the mist's own gradient reads ~2; 5 leaves margin and still catches the edge.
        let step = 0;
        for (let x = edge - 30; x < edge + 30; x++) step = Math.max(step, Math.abs(tint(shot, x + 1) - tint(shot, x)));
        expect(step, `the step at the stage edge (${edge})`).toBeLessThan(5);
      }
    });
  }

  test("phones: a tap bursts the in-game headset open and takes the hint away", async ({ page }, info) => {
    test.skip(info.project.name !== "mobile");
    const errors = trackErrors(page);
    await page.goto("/?tier=full");
    await arrived(page);
    await expect(page.locator("[data-hero-stage]")).toHaveAttribute("data-headset-warm", "", { timeout: 20_000 });
    const hint = page.locator("[data-hud-hint]");
    await expect(hint).toBeVisible();
    const bb = await page.locator("[data-hero-stage]").boundingBox();
    // Tap in the ghost's rest (its swoop, from the warm-up, would also paint).
    const warmed = Date.now();
    await page.waitForTimeout(Math.max(0, (TRAIL.swoopS + TRAIL.lifeS) * 1000 + 400 - (Date.now() - warmed)));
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

// The exit (revisions 2026-12-01 § 3 → Exit): scrolling from the hero to
// About eases the photo back into a square card beside About's text, and a
// signature draws over it in electric blue, tied to the scroll. Scrolling back
// up undraws it and the photo grows back. No electric block flies.
test.describe("the exit", () => {
  // Scrolls to `p` of the way from the top to the exit's end, and waits
  // three frames (Lenis follows the instant jump on its next ticks).
  const scrollToP = async (page, p) => {
    await page.evaluate(async (p) => {
      const end = document.getElementById("about").getBoundingClientRect().top + scrollY - 80;
      scrollTo({ top: Math.round(end * p), behavior: "instant" });
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))));
    }, p);
  };
  const opacity = (page) => hud(page).evaluate((el) => Number(getComputedStyle(el).opacity));
  // The photo's visible square (the travelling layer's square window), and
  // About's card, in viewport px.
  const square = (page) => box(page.locator("[data-hero-square]"));
  const card = (page) => box(page.locator("#about [data-about-card]"));
  // The share of the hero signature drawn, by length (each stroke's
  // pathLength is 1: its drawn share is 1 - its dash offset).
  const drawn = (page) =>
    page.locator("[data-hero-sign] [data-sign-ink]").evaluate((g) => {
      let done = 0, total = 0;
      for (const p of g.querySelectorAll("path")) {
        const len = Number(p.dataset.len);
        const cs = getComputedStyle(p);
        const share = cs.visibility === "hidden" ? 0 : 1 - parseFloat(cs.strokeDashoffset);
        done += len * share;
        total += len;
      }
      return done / total;
    });
  const near = (a, b, px = 2) => {
    for (const k of ["left", "top", "width", "height"]) expect(Math.abs(a[k] - b[k]), k).toBeLessThanOrEqual(px);
  };

  test("the server HTML has About's square card with the whole signature, and no flying block", async ({ request }) => {
    const html = await (await request.get("/")).text();
    const about = html.match(/<section[^>]*id="about"[^>]*>[\s\S]*?<\/section>/)[0];
    const cardHtml = about.match(/<figure[^>]*data-about-card[^>]*>[\s\S]*?<\/figure>/)?.[0];
    expect(cardHtml).toBeTruthy();
    expect(cardHtml).toMatch(/<img[^>]*hoodie@800\.webp/);
    expect((cardHtml.match(/<path /g) ?? []).length).toBeGreaterThanOrEqual(8);
    expect(html).not.toContain("data-hero-block");
    expect(html).not.toContain("data-hero-bar");
    expect(html).not.toContain("data-handoff-target");
  });

  test("the HUD fades and the name sinks; back at the top the hero is whole again", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/");
    await arrived(page);
    const rest = await square(page);
    expect(await opacity(page)).toBe(1);
    await scrollToP(page, 0.5);
    expect(await opacity(page)).toBeLessThan(0.05);
    const line = await page.locator("[data-hero-line]").first().evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m42);
    expect(line).toBeGreaterThan(1);
    await scrollToP(page, 0);
    expect(await opacity(page)).toBe(1);
    await expect(page.locator("[data-hero-line]").first()).toHaveCSS("transform", /^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
    await expect(page.locator("[data-hero-exit]")).toHaveCSS("transform", "none");
    await expect(page.locator("[data-hero-exit]")).toHaveCSS("clip-path", "none");
    near(await square(page), rest, 1);
    expect(await drawn(page)).toBe(0);
    expect(errors).toEqual([]);
  });

  test("scrolling to About eases the photo into a square card on About's card, and back", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/");
    await arrived(page);
    const stage = await box(page.locator("[data-hero-stage]"));
    // At rest the photo is the whole 4:5 stage.
    const full = await box(page.locator("[data-hero-exit]"));
    near(full, stage, 1);
    // Midway it is smaller than the stage and on its way down the page.
    await scrollToP(page, 0.55);
    const mid = await square(page);
    const target = await card(page);
    expect(mid.width).toBeLessThan(stage.width);
    expect(mid.width).toBeGreaterThan(target.width - 1);
    // At the end it is a square (1:1 ±0.02) exactly on About's card.
    await scrollToP(page, 1);
    const end = await square(page);
    expect(Math.abs(end.width / end.height - 1)).toBeLessThanOrEqual(0.02);
    near(end, await card(page));
    // The card sits beside the manifesto on desktop, between the label and
    // the manifesto on phones; either way inside About.
    const about = await box(page.locator("#about"));
    expect(end.top).toBeGreaterThan(about.top);
    // Past the end it stays on the card as the page moves on.
    await scrollToP(page, 1.3);
    near(await square(page), await card(page));
    // And back up, the photo grows back into the stage.
    await scrollToP(page, 0);
    near(await box(page.locator("[data-hero-exit]")), stage, 1);
    expect(errors).toEqual([]);
  });

  test("the signature's draw follows the scroll and reverses on the way back up", async ({ page }) => {
    await page.goto("/");
    await arrived(page);
    expect(await drawn(page)).toBe(0);
    await scrollToP(page, 0.4);
    expect(await drawn(page)).toBe(0);
    await scrollToP(page, 0.72);
    const half = await drawn(page);
    expect(half).toBeGreaterThan(0.3);
    expect(half).toBeLessThan(0.7);
    await scrollToP(page, 1);
    expect(await drawn(page)).toBeCloseTo(1, 3);
    // Electric, in the theme's own electric.
    const stroke = await page.locator("[data-hero-sign] [data-sign-ink] path").first().evaluate((p) => getComputedStyle(p).stroke);
    expect(stroke).toBe("rgb(37, 99, 235)");
    await scrollToP(page, 0.8);
    const back = await drawn(page);
    expect(back).toBeLessThan(1);
    expect(back).toBeGreaterThan(0);
    await scrollToP(page, 0.3);
    expect(await drawn(page)).toBe(0);
  });

  test("no electric block flies, and nothing waits on a handoff", async ({ page }) => {
    await page.addInitScript(() => {
      window.__handoffs = 0;
      addEventListener("ddc:handoff", () => window.__handoffs++);
    });
    await page.goto("/");
    await arrived(page);
    await expect(page.locator("[data-hero-block], [data-hero-bar], [data-handoff-target]")).toHaveCount(0);
    for (const p of [0.3, 0.6, 0.9, 1.1]) {
      await scrollToP(page, p);
      // The stage's own cover (the arrival's) stays off the whole way.
      expect(await page.locator("[data-hero-cover]").evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a)).toBe(0);
    }
    expect(await page.evaluate(() => window.__handoffs)).toBe(0);
  });

  test("the exit moves only transforms, clips, opacity and the signature's dash", async ({ page }) => {
    await page.goto("/");
    await arrived(page);
    // The inline styles the exit adds over the server's own (the card's
    // surface and the square carry a static top and bottom).
    const styled = () =>
      hero(page).evaluate((el) =>
        [...el.querySelectorAll("[data-hud], [data-hero-line], [data-hero-exit], [data-hero-card], [data-hero-headset], [data-hero-sign] path")].map((n) => [...n.style])
      );
    const rest = await styled();
    for (const p of [0.3, 0.7, 1]) {
      await scrollToP(page, p);
      const now = await styled();
      const added = now.flatMap((props, i) => props.filter((prop) => !rest[i].includes(prop)));
      expect(added.length).toBeGreaterThan(0);
      for (const prop of new Set(added)) expect(["transform", "opacity", "clip-path", "stroke-dashoffset", "visibility"]).toContain(prop);
    }
  });

  test("a /#about load lands with the photo on the card and the whole signature", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/#about");
    await expect.poll(async () => Math.round((await box(page.locator("#about"))).top), { timeout: 15_000 }).toBeLessThanOrEqual(100);
    await expect.poll(() => drawn(page), { timeout: 10_000 }).toBeCloseTo(1, 3);
    near(await square(page), await card(page));
    expect(errors).toEqual([]);
  });

  test("a reload on About comes back with the photo on the card", async ({ page }) => {
    await page.goto("/");
    await arrived(page);
    await scrollToP(page, 1);
    await page.waitForTimeout(600);
    await page.reload();
    await expect.poll(() => drawn(page), { timeout: 15_000 }).toBeCloseTo(1, 3);
    near(await square(page), await card(page));
  });

  test("Back onto About lands with the photo on the card", async ({ page }) => {
    await page.goto("/");
    await arrived(page);
    await scrollToP(page, 1);
    await page.waitForTimeout(600);
    await page.evaluate(() => document.querySelector('#about a[href="/services"]').click());
    await expect(page).toHaveURL(/\/services$/);
    await expect(page.locator("[data-curtain]")).toHaveAttribute("data-curtain", "idle", { timeout: 20_000 });
    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
    await expect.poll(() => drawn(page), { timeout: 15_000 }).toBeCloseTo(1, 3);
    near(await square(page), await card(page));
    // Landed on About, not at the top.
    const about = await box(page.locator("#about"));
    expect(Math.abs(about.top - 80)).toBeLessThan(150);
  });

  test("a load below About (/#work) puts the exit in its final state", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/#work");
    await expect.poll(async () => Math.round((await box(page.locator("#work"))).top), { timeout: 15_000 }).toBeLessThanOrEqual(100);
    await expect.poll(() => drawn(page), { timeout: 10_000 }).toBeCloseTo(1, 3);
    await expect(hero(page)).toHaveAttribute("data-exit", "out");
    near(await square(page), await card(page));
    expect(errors).toEqual([]);
  });

  test("one photo at a time: with JS and motion on, About's card is invisible and the hero's photo lands on it", async ({ page }) => {
    await page.goto("/");
    await arrived(page);
    const aboutCard = page.locator("#about [data-about-card]");
    await expect(aboutCard).toHaveCSS("visibility", "hidden");
    await expect(aboutCard.locator("img")).toHaveCSS("visibility", "hidden");
    await scrollToP(page, 1);
    await expect(aboutCard).toHaveCSS("visibility", "hidden");
    await expect(photo(page)).toBeVisible();
    near(await square(page), await card(page));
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
    const aboutCard = page.locator("#about [data-about-card]");
    await scrollToP(page, 0.6);
    await expect(hero(page)).toHaveAttribute("data-exit", "out");
    await expect(aboutCard).toHaveCSS("visibility", "hidden");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(aboutCard).toBeVisible();
    await expect(aboutCard.locator("img")).toBeVisible();
    await expect(hero(page)).not.toHaveAttribute("data-exit", /.*/);
    await expect(page.locator("[data-hero-exit]")).toHaveCSS("transform", "none");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await expect(aboutCard).toHaveCSS("visibility", "hidden");
    await scrollToP(page, 1);
    await expect(hero(page)).toHaveAttribute("data-exit", "out");
    await expect(photo(page)).toBeVisible();
    near(await square(page), await card(page));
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
    expect(await drawn(page)).toBeGreaterThan(0.3);
    // And it lands where it should once the arrival is over.
    await arrived(page);
    await scrollToP(page, 1);
    near(await square(page), await card(page));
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

  test("reduced motion: the hero rests, and About shows the square with the whole signature", async ({ browser }, info) => {
    const viewport = info.project.name === "mobile" ? { width: 390, height: 844 } : { width: 1440, height: 900 };
    const ctx = await browser.newContext({ reducedMotion: "reduce", viewport });
    const page = await ctx.newPage();
    await page.goto("/");
    await arrived(page);
    const aboutCard = page.locator("#about [data-about-card]");
    await expect(aboutCard).toBeVisible();
    await expect(page.locator("[data-hero-sign] path").first()).toBeHidden();
    await scrollToP(page, 0.6);
    expect(await opacity(page)).toBe(1);
    await expect(page.locator("[data-hero-exit]")).toHaveCSS("transform", "none");
    // The card's signature is whole: no dash on any stroke.
    const dashes = await aboutCard.locator("path").evaluateAll((ps) => ps.map((p) => getComputedStyle(p).strokeDasharray));
    expect(dashes.length).toBeGreaterThanOrEqual(8);
    for (const d of dashes) expect(d).toBe("none");
    const b = await box(aboutCard);
    expect(Math.abs(b.width / b.height - 1)).toBeLessThanOrEqual(0.02);
    await ctx.close();
  });

  test.describe("no JS", () => {
    test.use({ javaScriptEnabled: false });
    test("the hero is as at rest, and About shows the square with the whole signature", async ({ page }) => {
      await page.goto("/");
      await expect(photo(page)).toBeVisible();
      await expect(page.locator("[data-hero-sign] path").first()).toBeHidden();
      const aboutCard = page.locator("#about [data-about-card]");
      await aboutCard.scrollIntoViewIfNeeded();
      await expect(aboutCard).toBeVisible();
      await expect(aboutCard.locator("img")).toBeVisible();
      await expect(aboutCard.locator("path").first()).toBeVisible();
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
