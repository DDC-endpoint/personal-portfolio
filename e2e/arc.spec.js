import { test, expect } from "@playwright/test";
import { trackErrors } from "./helpers";
import { homeStrip, END_CARD } from "../lib/projects.js";
import { rotationForProgress, centreIndex } from "../lib/arc.js";

// Home's Selected Work as the 3D arc shelf (docs/v5/design.md § 6.3, plan
// Task 18): components/work/SelectedWork.jsx, ArcScene.jsx, ArcDeck.jsx.
// Headless Chromium draws WebGL in software, so the device probe drops the
// tier to "lite" a moment after the canvas mounts: the arc's own tests force
// ?tier=full (lib/deviceTier.js → tierOverride).
const STRIP = homeStrip();
const COUNT = STRIP.length + 1; // + the end card
const TITLES = [...STRIP.map((p) => p.title), END_CARD.line];

const work = (page) => page.locator("#work");
const links = (page) => page.locator("#work [data-arc-list] a");
const label = (page) => page.locator("#work [data-arc-label]");
const counter = (page) => page.locator("#work [data-arc-counter]");
const settle = (page) => expect(page.locator("[data-curtain]")).toHaveAttribute("data-curtain", "idle", { timeout: 20_000 });

// The card the pinned track's progress (0 at its top, 1 at its end) puts in
// the centre.
const centreNow = (page, count) =>
  page
    .evaluate(() => {
      const r = document.querySelector("#work [data-arc-track]").getBoundingClientRect();
      return -r.top / (r.height - innerHeight);
    })
    .then((p) => centreIndex(rotationForProgress(p, count), count));

// Scrolls so the pinned track is at progress p.
const scrollToProgress = (page, p) =>
  page.evaluate((p) => {
    const t = document.querySelector("#work [data-arc-track]");
    const top = t.getBoundingClientRect().top + scrollY;
    scrollTo({ top: Math.round(top + p * (t.offsetHeight - innerHeight)), behavior: "instant" });
  }, p);

// A horizontal touch swipe through the DevTools protocol, so it arrives as
// real touch input (pointer events of type "touch", touch-action applies).
async function swipe(page, { x, y, dx }) {
  const cdp = await page.context().newCDPSession(page);
  const point = (px) => [{ x: px, y, id: 1 }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: point(x) });
  const steps = 8;
  for (let i = 1; i <= steps; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: point(x + (dx * i) / steps) });
    await page.waitForTimeout(16);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
}

// The cards are 16:10 landscape. The centre card was 516 px wide at 1440×900
// (36% of the stage) before R6 shrank it; round 2 (Q4) brings it to 85% of that.
const OLD_CENTRE_W = 515.7;
const sceneRects = (page) =>
  page.evaluate(() => {
    const stage = [...document.querySelectorAll("#work *")].find((el) => el.__arcRects);
    return stage ? stage.__arcRects() : [];
  });
// The rects once two reads a moment apart match (the arrival and fade-ins have settled).
async function settledRects(page) {
  let prev = "";
  await expect
    .poll(async () => {
      const now = JSON.stringify((await sceneRects(page)).map((q) => q && q.map(Math.round)));
      const same = now === prev && now !== "[]";
      prev = now;
      return same;
    }, { timeout: 15_000, intervals: [250] })
    .toBe(true);
  return sceneRects(page);
}
// Every card's box has a 1.6 aspect (±0.02), whichever mode draws it.
const expectLandscape = async (locator) => {
  const b = await locator.locator(":scope > div").first().boundingBox(); // the window, not the caption under it
  expect(Math.abs(b.width / b.height - 1.6)).toBeLessThanOrEqual(0.02);
};

test.describe("desktop", () => {
  test.skip(({ isMobile }) => isMobile, "the pinned arc is desktop's");

  test("the list mirrors the shelf: six links, from /work/aloys-travels to the end card", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/?tier=full");
    await expect(work(page)).toHaveAttribute("data-arc", "");
    await expect(links(page)).toHaveCount(COUNT);
    await expect(links(page).first()).toHaveAttribute("href", "/work/aloys-travels");
    for (const [i, p] of STRIP.entries()) {
      await expect(links(page).nth(i)).toHaveAttribute("href", `/work/${p.slug}`);
      await expect(links(page).nth(i)).toHaveAttribute("data-arc-card", p.slug);
    }
    await expect(links(page).last()).toHaveAttribute("href", END_CARD.href);
    expect(errors).toEqual([]);
  });

  test("desktop pins the section for count × pinVhPerCard of scroll", async ({ page }) => {
    await page.goto("/?tier=full");
    await settle(page);
    await expect(work(page)).toHaveAttribute("data-arc-mode", "arc");
    const { track, vh } = await page.evaluate(() => ({
      track: document.querySelector("#work [data-arc-track]").offsetHeight,
      vh: innerHeight,
    }));
    // ARC.pinVhPerCard is 100: one screen of scroll per card, plus the
    // pinned screen itself.
    expect(Math.abs(track - vh * (COUNT + 1))).toBeLessThanOrEqual(2);
    // The frame sticks while the track scrolls past.
    await scrollToProgress(page, 0.5);
    await expect.poll(() => page.locator("#work [data-arc-frame]").evaluate((el) => Math.round(el.getBoundingClientRect().top))).toBe(0);
  });

  for (const [vw0, vh0] of [[1280, 720], [1440, 900], [1920, 1080]]) test(`Q4: the arc's cards are 16:10, the centre one 85% of its pre-R6 width, shoulder to shoulder with no overlap (${vw0}×${vh0})`, async ({ page }) => {
    await page.setViewportSize({ width: vw0, height: vh0 });
    await page.goto("/?tier=full");
    await settle(page);
    await expect(work(page)).toHaveAttribute("data-arc-mode", "arc");
    // Card 2 (of 0..5) square in the middle, so both neighbours show.
    await scrollToProgress(page, 2 / (COUNT - 1));
    await expect(work(page).locator("[data-scene]")).toHaveAttribute("data-scene", "live", { timeout: 20_000 });
    await expect(work(page)).toHaveAttribute("data-arc-arrived", "", { timeout: 8000 });
    const rects = await settledRects(page);
    const vw = await page.evaluate(() => innerWidth);
    const centre = rects[2];
    expect(centre).toBeTruthy();
    // The centre card faces the camera: its box is the card's 16:10 (a touch of perspective).
    expect(Math.abs(centre[2] / centre[3] - 1.6)).toBeLessThanOrEqual(0.03);
    // 85% ±3% of the pre-R6 width. Scaled to the viewport: 515.7 px is at 1440.
    const ratio = centre[2] / ((OLD_CENTRE_W * vw) / 1440);
    expect(ratio).toBeGreaterThanOrEqual(0.82);
    expect(ratio).toBeLessThanOrEqual(0.88);
    // Neighbours (visible, not edge-on) don't overlap, and the gap between
    // them is under 6% of the card's width.
    for (const [a, b] of [[1, 2], [2, 3], [3, 4]]) {
      const l = rects[a];
      const r = rects[b];
      expect(l && r).toBeTruthy();
      const gap = r[0] - (l[0] + l[2]);
      expect(gap).toBeGreaterThan(0);
      expect(gap).toBeLessThan(0.06 * centre[2]);
    }
    // Five cards show: the centre and its two neighbours whole, and a part of each card past them.
    const share = (q) => Math.max(0, Math.min(q[0] + q[2], vw) - Math.max(q[0], 0)) / q[2];
    expect(share(rects[1])).toBeGreaterThan(0.95);
    expect(share(rects[3])).toBeGreaterThan(0.95);
    expect(share(rects[0])).toBeGreaterThan(0.05);
    expect(share(rects[4])).toBeGreaterThan(0.05);
    const inView = rects.filter(Boolean).reduce((n, q) => n + share(q), 0);
    expect(inView).toBeGreaterThanOrEqual(3.3);
    expect(inView).toBeLessThanOrEqual(5);
  });

  test("Q4: no spread-in: the cards are in place from the first live frames", async ({ page }) => {
    // From the frame the scene's rects exist, sample them every animation
    // frame for the next 30 frames (the shelf used to fan out over 1.2 s).
    await page.addInitScript(() => {
      window.__samples = [];
      const tick = () => {
        const w = document.querySelector("#work");
        const stage = w && [...w.querySelectorAll("*")].find((el) => el.__arcRects);
        if (window.__sampling && (stage || window.__samples.length)) {
          if (window.__samples.length < 30) window.__samples.push(stage ? stage.__arcRects() : null);
          if (window.__samples.length >= 30) return;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await page.goto("/?tier=full");
    await settle(page);
    // Sampling starts once the scroll has put card 2 in the centre, so a scene that mounted earlier can't skew it.
    await scrollToProgress(page, 2 / (COUNT - 1));
    await page.evaluate(() => (window.__sampling = true));
    await expect(work(page).locator("[data-scene]")).toHaveAttribute("data-scene", "live", { timeout: 20_000 });
    await expect.poll(() => page.evaluate(() => window.__samples.length), { timeout: 8000 }).toBeGreaterThanOrEqual(30);
    const settled = await settledRects(page);
    const samples = await page.evaluate(() => window.__samples);
    // Before its first frame the scene has no camera yet (the rects are
    // degenerate); from the first frame that places them, every card is
    // already where it settles.
    const firstLive = samples.findIndex((x) => x && x.some((q) => q && q.every(Number.isFinite)));
    expect(firstLive).toBeGreaterThanOrEqual(0);
    for (const sample of samples.slice(firstLive)) {
      sample.forEach((q, i) => {
        expect(Boolean(q)).toBe(Boolean(settled[i]));
        if (q) q.forEach((v, k) => expect(Math.abs(v - settled[i][k])).toBeLessThanOrEqual(2));
      });
    }
  });

  test("R6: the scroll turn still reaches the last card, and nothing scrolls sideways", async ({ page }) => {
    await page.goto("/?tier=full");
    await settle(page);
    await expect(work(page)).toHaveAttribute("data-arc-mode", "arc");
    await scrollToProgress(page, 1);
    await expect(counter(page)).toHaveText(`0${COUNT} / 0${COUNT}`);
    await expect(label(page)).toContainText(TITLES[COUNT - 1]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });

  test("R6: a hash link to /#work lands on the section after the layout switch", async ({ page }) => {
    await page.goto("/?tier=full#work");
    await settle(page);
    await expect(work(page)).toHaveAttribute("data-arc-mode", "arc");
    // As e2e/deeplink.spec.js: within 100 px of the nav offset (80), and still there a moment later.
    const topNow = () => work(page).evaluate((el) => Math.round(el.getBoundingClientRect().top));
    await expect.poll(topNow).toBeGreaterThanOrEqual(-20);
    expect(await topNow()).toBeLessThanOrEqual(180);
    await page.waitForTimeout(1500);
    const top = await topNow();
    expect(top).toBeGreaterThanOrEqual(-20);
    expect(top).toBeLessThanOrEqual(180);
  });

  test("R6: the DOM deck's cards (?tier=lite) are 16:10", async ({ page }) => {
    await page.goto("/?tier=lite");
    await settle(page);
    await expect(work(page)).toHaveAttribute("data-arc-mode", "deck");
    await page.locator("#work").scrollIntoViewIfNeeded();
    await expectLandscape(links(page).first());
    await expectLandscape(links(page).last());
  });

  test("scrolling through #work turns the label from Aloys Travels to the second project", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/?tier=full");
    await settle(page);
    await expect(work(page)).toHaveAttribute("data-arc-mode", "arc");
    await scrollToProgress(page, 0);
    await expect(label(page)).toContainText(TITLES[0]);
    await expect(label(page)).toContainText(STRIP[0].year);
    await expect(label(page)).toContainText(STRIP[0].tags[0]);
    await scrollToProgress(page, 1 / (COUNT - 1));
    await expect(label(page)).toContainText(TITLES[1]);
    await expect(label(page)).not.toContainText(TITLES[0]);
    // The label re-wipes on the change.
    await expect(label(page).locator("[data-wipe]").first()).toHaveAttribute("data-wipe", "done", { timeout: 5000 });
    expect(errors).toEqual([]);
  });

  test("Tab into the list, then ArrowRight: the label shows the second project", async ({ page }) => {
    await page.goto("/?tier=full");
    await settle(page);
    await expect(work(page)).toHaveAttribute("data-arc-mode", "arc");
    // The link just before the list in tab order.
    await page.locator('#work a[href="/portfolio"]').focus();
    await page.keyboard.press("Tab");
    await expect(links(page).first()).toBeFocused();
    await expect(label(page)).toContainText(TITLES[0]);
    await page.keyboard.press("ArrowRight");
    await expect(links(page).nth(1)).toBeFocused();
    await expect(label(page)).toContainText(TITLES[1]);
    // The arc turned to it: the scroll now puts card 1 in the centre.
    await expect.poll(() => centreNow(page, COUNT)).toBe(1);
    await page.keyboard.press("ArrowLeft");
    await expect(links(page).first()).toBeFocused();
    await expect(label(page)).toContainText(TITLES[0]);
  });

  test("the 3D shelf goes live, and the list stays focusable but visually hidden", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/?tier=full");
    await settle(page);
    await scrollToProgress(page, 0);
    await expect(work(page).locator("[data-scene]")).toHaveAttribute("data-scene", "live", { timeout: 20_000 });
    const box = await page.locator("#work [data-arc-list]").boundingBox();
    expect(box.width).toBeLessThanOrEqual(1);
    await links(page).first().focus();
    await expect(links(page).first()).toBeFocused();
    expect(errors).toEqual([]);
  });

  test("hovering the centre card traces it; clicking it goes to /work/<slug>", async ({ page }) => {
    await page.goto("/?tier=full");
    await settle(page);
    await scrollToProgress(page, 0);
    await expect(work(page).locator("[data-scene]")).toHaveAttribute("data-scene", "live", { timeout: 20_000 });
    // The arc has drawn its first frame on screen (data-arc-arrived).
    await expect(work(page)).toHaveAttribute("data-arc-arrived", "", { timeout: 5000 });
    const frame = await page.locator("#work [data-arc-frame]").boundingBox();
    // The camera looks at the centre card: it sits in the middle of the frame.
    const [x, y] = [frame.x + frame.width / 2, frame.y + frame.height / 2];
    await page.mouse.move(x, y);
    await expect(work(page)).toHaveAttribute("data-arc-hover", STRIP[0].slug);
    await page.mouse.move(frame.x + 4, frame.y + frame.height - 4);
    await expect(work(page)).not.toHaveAttribute("data-arc-hover", /.+/);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.up();
    await expect(page).toHaveURL(/\/work\/aloys-travels$/, { timeout: 10_000 });
  });

  test("render on demand: the settled arc stops drawing", async ({ page }) => {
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
    });
    await page.goto("/?tier=full");
    await settle(page);
    await scrollToProgress(page, 0.3);
    await expect(work(page).locator("[data-scene]")).toHaveAttribute("data-scene", "live", { timeout: 20_000 });
    await expect(work(page)).toHaveAttribute("data-arc-arrived", "", { timeout: 5000 });
    // It drew to get here; at rest, with no pointer on it, it stops. Settling
    // takes one-off work that asks for frames: the frame probe's 60 frames,
    // the hero's headset drawing in and warming up (late under load: its
    // build is a long task), and the screenshots fading in, uploaded one per
    // idle moment. A long task stalls the frames mid-settle, so a quiet
    // second alone isn't "settled" (a loaded run drew again after one): wait
    // for each piece to be done, then for the quiet.
    expect(await page.evaluate(() => window.__draws.length)).toBeGreaterThan(0);
    await expect(page.locator("html")).toHaveAttribute("data-frame-probe", /\d/, { timeout: 20_000 });
    await expect(page.locator("[data-headset-warm]")).toHaveCount(1, { timeout: 20_000 });
    await expect
      .poll(() => page.evaluate(() => [...document.querySelectorAll("#work *")].find((el) => el.__arcDrawn)?.__arcDrawn() ?? false), { timeout: 15_000 })
      .toBe(true);
    await expect
      .poll(() => page.evaluate(() => window.__draws.filter((t) => t > performance.now() - 1000).length), { timeout: 15_000 })
      .toBe(0);
    const n = await page.evaluate(() => window.__draws.length);
    await page.waitForTimeout(1500);
    expect(await page.evaluate(() => window.__draws.length)).toBe(n);
    // A scroll step turns it, and it draws again.
    await scrollToProgress(page, 0.4);
    await expect.poll(() => page.evaluate(() => window.__draws.length)).toBeGreaterThan(n);
  });

  test("?tier=lite: DOM cards are visible, with no page errors", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/?tier=lite");
    await settle(page);
    await expect(work(page)).toHaveAttribute("data-arc-mode", "deck");
    await page.locator("#work").scrollIntoViewIfNeeded();
    await expect(page.locator("[data-stage] canvas")).toHaveCount(0);
    const first = links(page).first();
    await expect(first).toBeVisible();
    await expect(first.locator("img")).toBeVisible();
    await expect(counter(page)).toHaveText("01 / 06");
    expect(errors).toEqual([]);
  });

  test("resizing 1440→900 while pinned mid-section: no horizontal scroll, and the label follows the centre", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/?tier=full");
    await settle(page);
    await expect(work(page)).toHaveAttribute("data-arc-mode", "arc");
    await scrollToProgress(page, 0.5);
    await expect(label(page)).toContainText(TITLES[await centreNow(page, COUNT)]);
    await page.setViewportSize({ width: 900, height: 900 });
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const i = await centreNow(page, COUNT);
    await expect(label(page)).toContainText(TITLES[i]);
    await expect(counter(page)).toHaveText(`${String(i + 1).padStart(2, "0")} / 06`);
    expect(errors).toEqual([]);
  });

  test("a mouse drag across the DOM deck turns it (no native link drag), and a plain click still navigates", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/?tier=lite");
    await settle(page);
    await expect(work(page)).toHaveAttribute("data-arc-mode", "deck");
    const deck = page.locator("#work [data-arc-deck]");
    await deck.scrollIntoViewIfNeeded();
    await expect(counter(page)).toHaveText("01 / 06");
    const b = await deck.boundingBox();
    const [x, y] = [b.x + b.width * 0.6, b.y + b.height * 0.4];
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let i = 1; i <= 20; i++) {
      await page.mouse.move(x - i * 20, y);
      await page.waitForTimeout(16);
    }
    await page.mouse.up();
    await expect(counter(page)).toHaveText("02 / 06");
    await expect(label(page)).toContainText(TITLES[1]);
    expect(page.url()).not.toMatch(/\/work\//); // the drag didn't follow a link
    expect(errors).toEqual([]);
    // A click with no movement follows the link (the case study's own page is
    // not under test here, so errors are checked before it).
    // Wait for the deck to settle on card 02 first: clicked mid-snap, the
    // (now smaller, R6) card can slide out from under the pointer.
    let first = await links(page).nth(1).boundingBox();
    await expect
      .poll(async () => {
        const prev = first;
        first = await links(page).nth(1).boundingBox();
        return Math.abs(first.x - prev.x) + Math.abs(first.y - prev.y);
      }, { intervals: [150] })
      .toBeLessThan(0.5);
    await page.mouse.click(first.x + first.width / 2, first.y + first.height / 2);
    await expect(page).toHaveURL(new RegExp(`/work/${STRIP[1].slug}$`), { timeout: 10_000 });
  });

  test("the end card types your-site.com and links to the footer", async ({ page }) => {
    await page.goto("/?tier=lite");
    await settle(page);
    await expect(work(page)).toHaveAttribute("data-arc-mode", "deck");
    await page.locator("#work").scrollIntoViewIfNeeded();
    await expect(links(page).last()).toHaveAttribute("href", END_CARD.href);
    await links(page).first().focus();
    for (let i = 0; i < COUNT - 1; i++) await page.keyboard.press("ArrowRight");
    await expect(links(page).last()).toBeFocused();
    await expect(counter(page)).toHaveText(`0${COUNT} / 0${COUNT}`);
    await expect(page.locator("#work [data-end-card] [data-address]")).toHaveText(END_CARD.domain, { timeout: 6000 });
  });

  test("a screenshot that fails to load leaves a usable card and a clean page", async ({ page }) => {
    // The browser logs the failed screenshot request itself; that one is
    // expected. Every other error (a chunk, a font, an API call) still fails.
    const errors = [];
    page.on("pageerror", (e) => errors.push({ text: e.message, url: "" }));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push({ text: m.text(), url: m.location().url });
    });
    await page.route(/\/projects\/[^/]+\.webp/, (route) => route.fulfill({ status: 404, body: "" }));
    await page.goto("/?tier=full");
    await settle(page);
    await expect(work(page)).toHaveAttribute("data-arc-mode", "arc");
    await scrollToProgress(page, 0);
    await expect(work(page).locator("[data-scene]")).toHaveAttribute("data-scene", "live", { timeout: 20_000 });
    await expect(work(page)).toHaveAttribute("data-arc-arrived", "", { timeout: 5000 });
    await page.waitForTimeout(1500);
    // Still live (the failed card is its token plane), with every link there and the centre card clickable.
    await expect(work(page).locator("[data-scene]")).toHaveAttribute("data-scene", "live");
    await expect(links(page)).toHaveCount(COUNT);
    await expect(links(page).first()).toHaveAttribute("href", `/work/${STRIP[0].slug}`);
    const frame = await page.locator("#work [data-arc-frame]").boundingBox();
    await page.mouse.move(frame.x + frame.width / 2, frame.y + frame.height / 2);
    await expect(work(page)).toHaveAttribute("data-arc-hover", STRIP[0].slug);
    // Check the page before the click: the card's own navigation is not under test here.
    const expected = (e) => /Failed to load resource/.test(e.text) && /\/projects\/.*\.webp/.test(e.url);
    const before = errors.filter((e) => !expected(e)).map((e) => e.text);
    expect(before).toEqual([]);
    await page.mouse.down();
    await page.mouse.up();
    await expect(page).toHaveURL(new RegExp(`/work/${STRIP[0].slug}$`), { timeout: 10_000 });
  });

  test("a lost WebGL context mid-pin keeps the arc layout, with the strip at the centre card", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/?tier=full");
    await settle(page);
    await expect(work(page)).toHaveAttribute("data-arc-mode", "arc");
    await scrollToProgress(page, 0.5);
    await expect(work(page).locator("[data-scene]")).toHaveAttribute("data-scene", "live", { timeout: 20_000 });
    const track = () => page.locator("#work [data-arc-track]").evaluate((el) => el.offsetHeight);
    const before = await track();
    const i = await centreNow(page, COUNT);
    await page.locator("[data-stage] canvas").evaluate((el) => {
      const gl = el.getContext("webgl2") ?? el.getContext("webgl");
      gl.getExtension("WEBGL_lose_context").loseContext();
    });
    await expect(work(page).locator("[data-scene]")).toHaveAttribute("data-scene", "fallback", { timeout: 10_000 });
    await expect(work(page)).toHaveAttribute("data-arc-mode", "arc");
    expect(await track()).toBe(before);
    await expect(page.locator("#work [data-arc-list] li").nth(i)).toHaveAttribute("data-near", "");
    await expect(page.locator("#work [data-arc-list] li[data-near]")).toHaveCount(1);
    await expect(label(page)).toContainText(TITLES[i]);
    await expect(counter(page)).toHaveText(`0${i + 1} / 06`);
    expect(errors).toEqual([]);
  });

  test("a height change mid-pin keeps the same card in the centre", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/?tier=full");
    await settle(page);
    await expect(work(page)).toHaveAttribute("data-arc-mode", "arc");
    await scrollToProgress(page, 0.4);
    await expect(counter(page)).toHaveText("03 / 06");
    await page.setViewportSize({ width: 1024, height: 700 });
    await page.waitForTimeout(600);
    await expect(counter(page)).toHaveText("03 / 06");
    await expect(label(page)).toContainText(TITLES[2]);
    expect(await centreNow(page, COUNT)).toBe(2);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.waitForTimeout(600);
    await expect(counter(page)).toHaveText("03 / 06");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(errors).toEqual([]);
  });
});

// Q4b: once the hero has landed on About's card its layer stays on screen
// (position: fixed, visibility: hidden), and its View still drew the
// headset's depth-only occluder there. The Stage's Views share one depth
// buffer, so the Selected Work scene drawn after it (the desktop arc, the
// phone deck) lost a headset-shaped hole where the two boxes overlap. That
// overlap must look the same with the hero's layer taken out of the page.
// Share of the pixels that differ by more than 32 in any channel.
const diffShare = (page, a, b) =>
  page.evaluate(async ([a, b]) => {
    const read = async (b64) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext("2d");
      ctx.drawImage(img, 0, 0);
      return ctx.getImageData(0, 0, c.width, c.height).data;
    };
    const [p, q] = await Promise.all([read(a), read(b)]);
    let n = 0;
    for (let i = 0; i < p.length; i += 4) {
      if (Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2])) > 32) n++;
    }
    return n / (p.length / 4);
  }, [a.toString("base64"), b.toString("base64")]);

// A screenshot of the clip once two in a row match (the frame has settled).
async function stableShot(page, clip) {
  let prev = null;
  let shot;
  await expect
    .poll(async () => {
      shot = await page.screenshot({ clip });
      const same = prev !== null && (await diffShare(page, prev, shot)) === 0;
      prev = shot;
      return same;
    }, { timeout: 15_000, intervals: [250] })
    .toBe(true);
  return shot;
}

for (const theme of ["light", "dark"]) test(`Q4b: no headset silhouette over the settled Selected Work scene (${theme})`, async ({ page, isMobile }) => {
  await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
  await page.goto("/?tier=full");
  await settle(page);
  await expect(work(page)).toHaveAttribute("data-arc-mode", isMobile ? "deck" : "arc");
  const scene = work(page).locator("[data-scene]");
  if (isMobile) {
    // The deck's scene centred on the hero's held layer (the middle of the screen).
    await scene.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
  } else {
    // Card 2 (of 0..5) in the middle of the arc, under the held layer.
    await scrollToProgress(page, 2 / (COUNT - 1));
  }
  await expect(scene).toHaveAttribute("data-scene", "live", { timeout: 20_000 });
  if (!isMobile) await expect(work(page)).toHaveAttribute("data-arc-arrived", "", { timeout: 8000 });
  await expect(page.locator("[data-hero]")).toHaveAttribute("data-exit", "landed");
  // Every card's screenshot faded in, then the frame at rest.
  await settledRects(page);
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll("#work *")].find((el) => el.__arcDrawn)?.__arcDrawn() ?? false), { timeout: 15_000 }).toBe(true);
  // Where the hero's layer and the scene overlap.
  const clip = await page.evaluate(() => {
    const l = document.querySelector("[data-hero-exit]").getBoundingClientRect();
    const s = document.querySelector("#work [data-scene]").getBoundingClientRect();
    const x = Math.max(l.left, s.left, 0), y = Math.max(l.top, s.top, 0);
    const r = Math.min(l.right, s.right, innerWidth), b = Math.min(l.bottom, s.bottom, innerHeight);
    return { x: Math.round(x), y: Math.round(y), width: Math.round(r - x), height: Math.round(b - y) };
  });
  expect(clip.width * clip.height).toBeGreaterThan(10_000);
  const withHero = await stableShot(page, clip);
  // Take the hero's layer out of the page (its View's box goes to 0×0), and
  // ask the stage for frames with a 1 px scroll there and back.
  await page.evaluate(() => (document.querySelector("[data-hero-exit]").style.display = "none"));
  await page.evaluate(() => scrollBy({ top: 1, behavior: "instant" }));
  await page.evaluate(() => scrollBy({ top: -1, behavior: "instant" }));
  await settledRects(page);
  const withoutHero = await stableShot(page, clip);
  expect(await diffShare(page, withHero, withoutHero)).toBeLessThan(0.005);
});

// The reverse path: scrolled down past the exit, then back to the top, the
// occluder and the wireframe draw again (the stage's data-headset-base).
for (const theme of ["light", "dark"]) test(`Q4b: the headset draws again after a scroll down and back to the top (${theme})`, async ({ page }) => {
  await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
  // No ghost lap (phones run it nonstop): the stage must come to rest for a
  // stable screenshot.
  await page.goto("/?tier=full&ghost=0");
  await settle(page);
  const stage = page.locator("[data-hero-stage]");
  await expect(stage).toHaveAttribute("data-headset", "drawn", { timeout: 20_000 });
  await expect(stage).toHaveAttribute("data-headset-base", "on");
  await scrollToProgress(page, 0.5);
  await expect(page.locator("[data-hero]")).toHaveAttribute("data-exit", "landed");
  await expect(stage).toHaveAttribute("data-headset-base", "off");
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await expect(stage).toHaveAttribute("data-headset-base", "on");
  const box = await stage.boundingBox();
  const clip = { x: Math.max(0, Math.round(box.x)), y: Math.max(0, Math.round(box.y)), width: Math.round(box.width), height: Math.round(box.height) };
  const shown = await stableShot(page, clip);
  await page.locator("[data-stage]").evaluate((el) => (el.style.visibility = "hidden"));
  const bare = await stableShot(page, clip);
  // The wireframe is visible: the stage box differs from the same box without the canvas (thin lines: a small share).
  expect(await diffShare(page, shown, bare)).toBeGreaterThan(0.0001);
});

test.describe("phones", () => {
  test.skip(({ isMobile }) => !isMobile, "the deck is the phone's");

  for (const tier of ["full", "lite"]) {
    test(`the deck shows, and a swipe left turns the counter to 02 / 06 (?tier=${tier})`, async ({ page }) => {
      const errors = trackErrors(page);
      await page.goto(`/?tier=${tier}`);
      await settle(page);
      await expect(work(page)).toHaveAttribute("data-arc-mode", "deck");
      const deck = page.locator("#work [data-arc-deck]");
      await deck.scrollIntoViewIfNeeded();
      await expect(deck).toBeVisible();
      await expect(counter(page)).toHaveText("01 / 06");
      if (tier === "full") await expect(work(page).locator("[data-scene]")).toHaveAttribute("data-scene", "live", { timeout: 20_000 });
      const b = await deck.boundingBox();
      await swipe(page, { x: b.x + b.width * 0.75, y: b.y + b.height / 2, dx: -b.width * 0.4 });
      await expect(counter(page)).toHaveText("02 / 06");
      await expect(label(page)).toContainText(TITLES[1]);
      // Not pinned on a phone.
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      expect(errors).toEqual([]);
    });
  }

  test("R6: the phone deck's cards are 16:10", async ({ page }) => {
    await page.goto("/?tier=lite");
    await settle(page);
    await expect(work(page)).toHaveAttribute("data-arc-mode", "deck");
    await page.locator("#work [data-arc-deck]").scrollIntoViewIfNeeded();
    await expectLandscape(links(page).first());
  });
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });
  test("no canvas: the cards are a still row of links", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/?tier=full");
    await page.waitForTimeout(2500);
    await expect(page.locator("[data-stage]")).toHaveCount(0);
    await expect(work(page)).toHaveAttribute("data-arc-mode", "still");
    await page.locator("#work").scrollIntoViewIfNeeded();
    await expect(links(page)).toHaveCount(COUNT);
    await links(page).first().scrollIntoViewIfNeeded();
    await expect(links(page).first()).toBeVisible();
    await expectLandscape(links(page).first());
    expect(errors).toEqual([]);
  });
});

test.describe("no JS", () => {
  test.use({ javaScriptEnabled: false });
  test("the list is a visible row of DOM cards, with every title, link and image", async ({ page }) => {
    await page.goto("/");
    await expect(links(page)).toHaveCount(COUNT);
    const first = links(page).first();
    await first.scrollIntoViewIfNeeded();
    await expect(first).toBeVisible();
    await expect(first.locator("img")).toHaveAttribute("src", /\/projects\/aloys-travels\.webp(\?|$)/);
    for (const [i, t] of TITLES.entries()) await expect(links(page).nth(i)).toContainText(t);
    // A row: the second card sits beside the first.
    const [a, b] = [await links(page).nth(0).boundingBox(), await links(page).nth(1).boundingBox()];
    expect(Math.abs(a.y - b.y)).toBeLessThan(2);
    await expectLandscape(links(page).first());
    expect(b.x).toBeGreaterThan(a.x + a.width - 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
});
