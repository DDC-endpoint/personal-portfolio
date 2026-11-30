import { test, expect } from "@playwright/test";
import sharp from "sharp";
import { layoutSettled, trackErrors } from "./helpers";
import { homeStrip, END_CARD } from "../lib/projects.js";
import { moreProjects } from "../lib/caseStudies.js";
import { centreIndex, rotationForProgress } from "../lib/arc.js";

// The card → case-study zoom and back (docs/v5/design.md § 5.4, plan Task
// 25): components/transition/ZoomLink.jsx, the arc's DOM bridge in
// components/work/SelectedWork.jsx, PageTransitions passing zoom links over.
// A zoom never plays the curtain; a browser without view transitions gets
// the curtain instead.

const STRIP = homeStrip();
const COUNT = STRIP.length + 1;
const TITLES = [...STRIP.map((p) => p.title), END_CARD.line];
const FIRST = "interact-district-3220"; // /portfolio's card 1 (newest first)

const curtain = (page) => page.locator("[data-curtain]");
const cards = (page) => page.locator("[data-work-card]");
const label = (page) => page.locator("#work [data-arc-label]");

// The first load's curtain has lifted and the controller is live.
async function settle(page) {
  await expect(page.locator(".morph-loader")).toHaveCount(0, { timeout: 15_000 });
  await page.waitForFunction(() => document.documentElement.dataset.transitions === "ready", null, { timeout: 20_000 });
  await expect(curtain(page)).toHaveAttribute("data-curtain", "idle", { timeout: 10_000 });
}

// Logs every data-curtain state from now on (window.__curtain), every
// document.startViewTransition call's types (window.__vt), and leaves a
// marker that only a client-side page change keeps.
async function watch(page) {
  await page.evaluate(() => {
    const c = document.querySelector("[data-curtain]");
    window.__curtain = [c.dataset.curtain];
    window.__marker = 1;
    if (!window.__mo) {
      window.__mo = new MutationObserver(() => {
        const v = c.dataset.curtain;
        if (window.__curtain.at(-1) !== v) window.__curtain.push(v);
      });
      window.__mo.observe(c, { attributes: true, attributeFilter: ["data-curtain"] });
    }
  });
}
// Counts the view transitions started (by React's navigation, with its
// types), installed before any page script runs.
const countTransitions = (page) =>
  page.addInitScript(() => {
    window.__vt = [];
    const start = Document.prototype.startViewTransition;
    if (!start) return;
    Document.prototype.startViewTransition = function (arg) {
      window.__vt.push(Array.from(arg?.types ?? []));
      return start.call(this, arg);
    };
  });

// The share of a screenshot's pixels that aren't the ivory page (#F6F6F1).
async function inked(png) {
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let n = 0;
  for (let i = 0; i < data.length; i += info.channels) {
    if (Math.abs(data[i] - 246) + Math.abs(data[i + 1] - 246) + Math.abs(data[i + 2] - 241) > 30) n++;
  }
  return n / (info.width * info.height);
}

// Films the page (the DevTools screencast: every frame the compositor paints,
// so nothing between two screenshots slips through). From go() on, for `ms`:
// stop() resolves to each frame's inked share inside `clip` (CSS px).
async function film(page, clip, ms = 600) {
  const vp = page.viewportSize();
  const cdp = await page.context().newCDPSession(page);
  const frames = [];
  cdp.on("Page.screencastFrame", ({ data, sessionId }) => {
    frames.push({ at: Date.now(), data });
    cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "png", maxWidth: vp.width, maxHeight: vp.height, everyNthFrame: 1 });
  let t0 = Infinity;
  const go = () => (t0 = Date.now());
  const stop = async () => {
    const left = ms - (Date.now() - t0);
    if (left > 0) await page.waitForTimeout(left);
    await cdp.send("Page.stopScreencast");
    await cdp.detach();
    const out = [];
    for (const f of frames.filter((f) => f.at >= t0 && f.at - t0 <= ms)) {
      const png = Buffer.from(f.data, "base64");
      const { width, height } = await sharp(png).metadata();
      const k = width / vp.width;
      const left = Math.max(0, Math.round(clip.x * k));
      const top = Math.max(0, Math.round(clip.y * k));
      const box = { left, top, width: Math.min(width - left, Math.round(clip.width * k)), height: Math.min(height - top, Math.round(clip.height * k)) };
      out.push(await inked(await sharp(png).extract(box).png().toBuffer()));
    }
    return out;
  };
  return { go, stop };
}

// /portfolio's card 1, scrolled into the middle of the screen; its shot's box.
async function firstCard(page) {
  await page.goto("/portfolio");
  await settle(page);
  await page.waitForFunction(() => document.querySelector("[data-work]")?.dataset.ready === "true");
  const card = cards(page).first();
  await expect(card).toHaveAttribute("data-slug", FIRST);
  await card.evaluate((el) => window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - 140, behavior: "instant" }));
  await expect(card).toHaveAttribute("data-in", "", { timeout: 5000 });
  await page.waitForTimeout(1300); // its rise has finished
  return card;
}

// Clicks a card where it is, without scrolling it (a locator click would
// scroll the tall card's middle into view first, moving the page).
async function clickCard(page, card) {
  const b = await card.locator("[data-face]").boundingBox();
  await page.mouse.click(b.x + b.width / 2, b.y + 120);
}

test.describe("view transitions", () => {
  test("from /portfolio, card 1 zooms into its case study with no curtain; Back shrinks it home with no blank frame", async ({ page }) => {
    const errors = trackErrors(page);
    await countTransitions(page);
    const card = await firstCard(page);
    const y = await page.evaluate(() => scrollY);
    const box = await card.locator("[data-face]").boundingBox();
    await watch(page);
    await clickCard(page, card);
    await expect(page).toHaveURL(new RegExp(`/work/${FIRST}$`), { timeout: 15_000 });
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Interact");
    await page.waitForTimeout(900);
    expect(await page.evaluate(() => window.__curtain)).toEqual(["idle"]);
    expect(await page.evaluate(() => window.__marker)).toBe(1);
    expect(await page.evaluate(() => window.__vt.some((t) => t.includes("zoom")))).toBe(true);
    // The case study opens at its top, its hero shot in view.
    expect(await page.evaluate(() => scrollY)).toBe(0);
    await expect(page.locator(`img[data-zoom-target="${FIRST}"]`)).toBeInViewport();

    // Back: the page shrinks into the card. The card's area is never the bare page.
    const n = await page.evaluate(() => window.__vt.length);
    const camera = await film(page, { x: box.x + 8, y: box.y + 8, width: box.width - 16, height: box.height - 16 });
    camera.go();
    await page.goBack();
    const shots = await camera.stop();
    await expect(page).toHaveURL(/\/portfolio$/);
    expect(shots.length).toBeGreaterThanOrEqual(5);
    // Inked: not the bare ivory page (the card's navy face, its shot, or the
    // case study still on screen until the router has the page).
    for (const s of shots) expect(s).toBeGreaterThan(0.1);
    expect(await page.evaluate(() => window.__curtain)).toEqual(["idle"]);
    expect(await page.evaluate((n) => window.__vt.length > n, n)).toBe(true);
    // It lands where it was left, the card in its place.
    expect(Math.abs((await page.evaluate(() => scrollY)) - y)).toBeLessThanOrEqual(2);
    const back = await cards(page).first().locator("[data-face]").boundingBox();
    expect(Math.abs(back.y - box.y)).toBeLessThanOrEqual(2);
    await expect(cards(page).first()).toHaveAttribute("data-in", "");
    expect(errors).toEqual([]);
  });

  test("from a More projects card, it zooms into that project", async ({ page }) => {
    const errors = trackErrors(page);
    await countTransitions(page);
    await page.goto("/work/aloys-travels");
    await settle(page);
    const next = moreProjects("aloys-travels")[0];
    const link = page.locator("[data-more-projects] a").first();
    await link.scrollIntoViewIfNeeded();
    await expect(link).toHaveAttribute("data-zoom", next.slug);
    await page.waitForTimeout(1300); // its mask wipe has finished
    await watch(page);
    await link.click();
    await expect(page).toHaveURL(new RegExp(`/work/${next.slug}$`), { timeout: 15_000 });
    await expect(page.getByRole("heading", { level: 1, name: next.title, exact: true })).toHaveCount(1);
    await page.waitForTimeout(900);
    expect(await page.evaluate(() => window.__curtain)).toEqual(["idle"]);
    expect(await page.evaluate(() => window.__vt.some((t) => t.includes("zoom")))).toBe(true);
    // Back returns to More projects, where it was left.
    await page.goBack();
    await expect(page).toHaveURL(/\/work\/aloys-travels$/);
    await expect(page.locator("[data-more-projects] a").first()).toBeInViewport();
    expect(await page.evaluate(() => window.__curtain)).toEqual(["idle"]);
    expect(errors).toEqual([]);
  });

  test("a normal link still plays the curtain, and its Back too (no zoom between a case study and /portfolio)", async ({ page }) => {
    await countTransitions(page);
    await page.goto("/work/aloys-travels");
    await settle(page);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await watch(page);
    await page.evaluate(() => document.querySelector('a[href="/portfolio"]').click());
    await expect(page).toHaveURL(/\/portfolio$/, { timeout: 15_000 });
    await expect(curtain(page)).toHaveAttribute("data-curtain", "idle", { timeout: 10_000 });
    expect(await page.evaluate(() => window.__curtain)).toContain("covering");
    await page.evaluate(() => (window.__curtain = ["idle"]));
    await page.goBack();
    await expect(page).toHaveURL(/\/work\/aloys-travels$/);
    await expect(curtain(page)).toHaveAttribute("data-curtain", "idle", { timeout: 10_000 });
    expect(await page.evaluate(() => window.__curtain)).toContain("covered");
    // No shared element flew over the curtain either way.
    expect(await page.evaluate(() => document.querySelectorAll("[data-zoom-bridge]").length)).toBe(0);
  });
});

test.describe("without view transitions", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      delete Document.prototype.startViewTransition;
    });
  });

  test("a card plays the curtain and lands on its case study; Back plays it too and lands on the card", async ({ page }) => {
    const errors = trackErrors(page);
    const card = await firstCard(page);
    const y = await page.evaluate(() => scrollY);
    await watch(page);
    await clickCard(page, card);
    await expect(page).toHaveURL(new RegExp(`/work/${FIRST}$`), { timeout: 15_000 });
    await expect(curtain(page)).toHaveAttribute("data-curtain", "idle", { timeout: 10_000 });
    expect(await page.evaluate(() => window.__curtain)).toContain("covering");
    expect(await page.evaluate(() => window.__marker)).toBe(1);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Interact");
    await page.evaluate(() => (window.__curtain = ["idle"]));
    await page.goBack();
    await expect(page).toHaveURL(/\/portfolio$/);
    await expect(curtain(page)).toHaveAttribute("data-curtain", "idle", { timeout: 10_000 });
    expect(await page.evaluate(() => window.__curtain)).toContain("covered");
    expect(Math.abs((await page.evaluate(() => scrollY)) - y)).toBeLessThanOrEqual(2);
    expect(errors).toEqual([]);
  });
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("a card swaps to its case study at once: no curtain, no zoom", async ({ page }) => {
    const errors = trackErrors(page);
    await countTransitions(page);
    await page.goto("/portfolio");
    await page.waitForFunction(() => document.documentElement.dataset.transitions === "ready", null, { timeout: 20_000 });
    await watch(page);
    await cards(page).first().locator("a").click();
    await expect(page).toHaveURL(new RegExp(`/work/${FIRST}$`), { timeout: 15_000 });
    expect(await page.evaluate(() => window.__curtain)).toEqual(["idle"]);
    expect(await page.evaluate(() => window.__marker)).toBe(1);
    expect(await page.evaluate(() => window.__vt.some((t) => t.includes("zoom")))).toBe(false);
    await page.goBack();
    await expect(page).toHaveURL(/\/portfolio$/);
    await expect(cards(page).first()).toBeVisible();
    expect(errors).toEqual([]);
  });
});

test.describe("the arc", () => {
  test.skip(({ isMobile }) => isMobile, "the pinned arc is desktop's");

  // The arc's progress for card i, as e2e/arc.spec.js scrolls it.
  const toCard = (page, i) =>
    page.evaluate((p) => {
      const t = document.querySelector("#work [data-arc-track]");
      const top = t.getBoundingClientRect().top + scrollY;
      scrollTo({ top: Math.round(top + p * (t.offsetHeight - innerHeight)), behavior: "instant" });
    }, i / (COUNT - 1));
  const centreNow = (page) =>
    page
      .evaluate(() => {
        const r = document.querySelector("#work [data-arc-track]").getBoundingClientRect();
        return -r.top / (r.height - innerHeight);
      })
      .then((p) => centreIndex(rotationForProgress(p, COUNT), COUNT));

  async function home(page) {
    await page.goto("/?tier=full");
    await settle(page);
    await layoutSettled(page);
  }
  async function live(page) {
    await expect(page.locator("#work [data-scene]")).toHaveAttribute("data-scene", "live", { timeout: 20_000 });
    await expect(page.locator("#work")).toHaveAttribute("data-arc-arrived", "", { timeout: 8000 });
  }

  test("scrolled to card 3 and clicked, it zooms; Back turns the arc to card 3", async ({ page }) => {
    const errors = trackErrors(page);
    await countTransitions(page);
    await home(page);
    await toCard(page, 2);
    await live(page);
    await expect(label(page)).toContainText(TITLES[2]);
    await page.waitForTimeout(600); // the shelf has settled on it
    const frame = await page.locator("#work [data-arc-frame]").boundingBox();
    await watch(page);
    await page.mouse.click(frame.x + frame.width / 2, frame.y + frame.height / 2);
    await expect(page).toHaveURL(new RegExp(`/work/${STRIP[2].slug}$`), { timeout: 15_000 });
    await page.waitForTimeout(900);
    expect(await page.evaluate(() => window.__curtain)).toEqual(["idle"]);
    expect(await page.evaluate(() => window.__vt.some((t) => t.includes("zoom")))).toBe(true);
    // Back from the top of the case study, after scrolling it.
    await page.evaluate(() => window.scrollTo({ top: 600, behavior: "instant" }));
    await page.goBack();
    await expect(page).toHaveURL(/\/\?tier=full$/);
    await expect(label(page)).toContainText(TITLES[2]);
    expect(await centreNow(page)).toBe(2);
    expect(await page.evaluate(() => window.__curtain)).toEqual(["idle"]);
    // The bridge has handed back to the 3D card.
    await expect(page.locator("[data-zoom-bridge]")).toHaveCount(0, { timeout: 5000 });
    expect(errors).toEqual([]);
  });

  test("a side card clicked while another is centred: Back lands with the clicked card in the centre", async ({ page }) => {
    await home(page);
    await toCard(page, 1);
    await live(page);
    await expect(label(page)).toContainText(TITLES[1]);
    await page.waitForTimeout(600);
    const frame = await page.locator("#work [data-arc-frame]").boundingBox();
    // Find card 3 to the right of the centre by hovering.
    const y = frame.y + frame.height / 2;
    let x = null;
    for (let px = frame.x + frame.width * 0.72; px < frame.x + frame.width - 10; px += 16) {
      await page.mouse.move(px, y);
      if ((await page.locator("#work").getAttribute("data-arc-hover")) === STRIP[2].slug) {
        x = px;
        break;
      }
    }
    expect(x).not.toBeNull();
    await page.mouse.click(x, y);
    await expect(page).toHaveURL(new RegExp(`/work/${STRIP[2].slug}$`), { timeout: 15_000 });
    await page.waitForTimeout(900);
    await page.goBack();
    await expect(page).toHaveURL(/\/\?tier=full$/);
    await expect(label(page)).toContainText(TITLES[2]);
    expect(await centreNow(page)).toBe(2);
  });
});
