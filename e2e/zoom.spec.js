import { test, expect } from "@playwright/test";
import sharp from "sharp";
import { layoutSettled, trackErrors } from "./helpers";
import { homeStrip, END_CARD } from "../lib/projects.js";
import { moreProjects } from "../lib/caseStudies.js";
import { centreIndex, rotationForProgress } from "../lib/arc.js";

// The card → case-study zoom and back (docs/v5/design.md § 5.4, plan Task
// 25): components/transition/ZoomLink.jsx and zoomFlight.js (the flight, an
// overlay the compositor moves; no view transition since 2026-12-03), the
// arc's DOM bridge in components/work/SelectedWork.jsx, PageTransitions
// passing zoom links over. A zoom never plays the curtain.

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

// Logs every data-curtain state from now on (window.__curtain), and leaves a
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
// Installed before any page script runs. window.__flights: the slug of every
// flight launched (the zoom's overlay, .zoom-flight, added to the body).
// window.__vt: document.startViewTransition calls (the zoom makes none).
// window.__props: every property a flight's animations animate.
// window.__zoomRate: when set, the flight's animations play at that rate
// (a slowed flight, to stop on a frame).
const countTransitions = (page) =>
  page.addInitScript(() => {
    window.__vt = 0;
    window.__flights = [];
    window.__props = [];
    const start = Document.prototype.startViewTransition;
    if (start)
      Document.prototype.startViewTransition = function (...args) {
        window.__vt++;
        return start.apply(this, args);
      };
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (frames, opts) {
      const a = animate.call(this, frames, opts);
      if (this.closest?.(".zoom-flight")) {
        for (const f of [].concat(frames))
          for (const k of Object.keys(f)) if (!["offset", "easing", "composite"].includes(k) && !window.__props.includes(k)) window.__props.push(k);
        if (window.__zoomRate) a.playbackRate = window.__zoomRate;
      }
      return a;
    };
    const watch = () =>
      new MutationObserver((ms) => {
        for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1 && n.classList.contains("zoom-flight")) window.__flights.push(n.dataset.zoomFlight);
      }).observe(document.body, { childList: true });
    if (document.body) watch();
    else document.addEventListener("DOMContentLoaded", watch);
  });
const flights = (page) => page.evaluate(() => window.__flights);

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
    // `clip` may be a list of boxes: one list of shares per box.
    const clips = Array.isArray(clip) ? clip : [clip];
    const out = clips.map(() => []);
    for (const f of frames.filter((f) => f.at >= t0 && f.at - t0 <= ms)) {
      const png = Buffer.from(f.data, "base64");
      const { width, height } = await sharp(png).metadata();
      const k = width / vp.width;
      for (const [i, c] of clips.entries()) {
        const left = Math.max(0, Math.round(c.x * k));
        const top = Math.max(0, Math.round(c.y * k));
        const box = { left, top, width: Math.min(width - left, Math.round(c.width * k)), height: Math.min(height - top, Math.round(c.height * k)) };
        out[i].push(await inked(await sharp(png).extract(box).png().toBuffer()));
      }
    }
    return Array.isArray(clip) ? out : out[0];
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

// From /work/<slug>: wheels to the bottom, lets that glide end, starts a
// short one up and clicks More projects card `n` while it's still running
// (Lenis eases a wheel over 1.15 s). The click opens the card's case study at
// its top: the old page's glide used to carry on into it, landing it where
// the glide was headed (2567 px down, from ai-studio). Desktop only: Lenis
// smooths the wheel, not touch.
const MID_GLIDE = ["ai-studio", "aloys-travels"];
async function clickMidGlide(page, slug, n = 0) {
  await page.goto(`/work/${slug}`);
  await settle(page);
  await page.mouse.move(700, 450);
  for (let i = 0; i < 40; i++) {
    await page.mouse.wheel(0, 300);
    await page.waitForTimeout(25);
  }
  await page.waitForTimeout(1800); // that glide has ended
  const link = page.locator("[data-more-projects] a").nth(n);
  const next = await link.getAttribute("data-zoom");
  const start = await page.evaluate(() => scrollY);
  await page.mouse.wheel(0, -240);
  await page.waitForTimeout(120);
  const y = await page.evaluate(() => scrollY);
  // Still gliding: moved, but not yet the whole way.
  expect(start - y).toBeGreaterThan(0);
  expect(start - y).toBeLessThan(230);
  const b = await link.locator("img").boundingBox();
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await expect(page).toHaveURL(new RegExp(`/work/${next}$`), { timeout: 15_000 });
  return next;
}
async function expectAtTop(page) {
  await page.waitForTimeout(1500); // the zoom (or the curtain) and any glide are over
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await expect(page.locator("[data-case-hero] h1")).toBeInViewport();
}

test.describe("zooms", () => {
  for (const slug of MID_GLIDE) {
    test(`from ${slug}, a More projects card clicked mid-glide zooms into its case study at the top`, async ({ page }, info) => {
      test.skip(info.project.name === "mobile", "Lenis smooths the wheel, not touch");
      const errors = trackErrors(page);
      await countTransitions(page);
      const next = await clickMidGlide(page, slug);
      await expect(page.getByRole("heading", { level: 1, name: moreProjects(slug)[0].title, exact: true })).toHaveCount(1);
      await expectAtTop(page);
      expect(await flights(page)).toContain(next);
      expect(await page.evaluate(() => window.__vt)).toBe(0);
      expect(errors).toEqual([]);
    });
  }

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
    // A real zoom: the card's shot flew, with no view transition.
    expect(await flights(page)).toEqual([FIRST]);
    expect(await page.evaluate(() => window.__vt)).toBe(0);
    await expect(page.locator(".zoom-flight")).toHaveCount(0);
    // The case study opens at its top, its hero shot in view.
    expect(await page.evaluate(() => scrollY)).toBe(0);
    await expect(page.locator(`img[data-zoom-target="${FIRST}"]`)).toBeInViewport();

    // Back: the page shrinks into the card. The card's area is never the bare page.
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
    expect(await flights(page)).toEqual([FIRST, FIRST]);
    expect(await page.evaluate(() => window.__vt)).toBe(0);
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
    expect(await flights(page)).toEqual([next.slug]);
    // Back returns to More projects, where it was left.
    await page.goBack();
    await expect(page).toHaveURL(/\/work\/aloys-travels$/);
    await expect(page.locator("[data-more-projects] a").first()).toBeInViewport();
    expect(await page.evaluate(() => window.__curtain)).toEqual(["idle"]);
    expect(errors).toEqual([]);
  });

  test("More projects Back shrinks the shot into its card with no blank frame, and the nav stays", async ({ page }) => {
    const errors = trackErrors(page);
    await countTransitions(page);
    await page.goto("/work/aloys-travels");
    await settle(page);
    const next = moreProjects("aloys-travels")[1]; // a navy shot: the pale ones sit near the page's ivory
    const link = page.locator("[data-more-projects] a").nth(1);
    await link.scrollIntoViewIfNeeded();
    await expect(link).toHaveAttribute("data-zoom", next.slug);
    await page.waitForTimeout(1500);
    const y = await page.evaluate(() => scrollY);
    const box = await link.locator("img").boundingBox();
    await watch(page);
    await link.click();
    await expect(page).toHaveURL(new RegExp(`/work/${next.slug}$`), { timeout: 15_000 });
    await page.waitForTimeout(1200);
    // The card's shot, and the nav bar's logo, in every frame of the Back.
    const logo = await page.locator("header[data-site-nav] a").first().boundingBox();
    const camera = await film(page, [
      { x: box.x + 8, y: box.y + 8, width: box.width - 16, height: box.height - 16 },
      { x: logo.x, y: logo.y, width: logo.width, height: logo.height },
    ]);
    camera.go();
    await page.goBack();
    const [shots, marks] = await camera.stop();
    await expect(page).toHaveURL(/\/work\/aloys-travels$/);
    expect(shots.length).toBeGreaterThanOrEqual(5);
    for (const s of shots) expect(s).toBeGreaterThan(0.1);
    // The nav's logo is on screen in every frame: it never fades with the page.
    expect(marks.length).toBeGreaterThanOrEqual(5);
    for (const m of marks) expect(m).toBeGreaterThan(0.03);
    expect(await page.evaluate(() => window.__curtain)).toEqual(["idle"]);
    expect(Math.abs((await page.evaluate(() => scrollY)) - y)).toBeLessThanOrEqual(2);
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
    // No shot flew over the curtain either way.
    expect(await flights(page)).toEqual([]);
    expect(await page.evaluate(() => document.querySelectorAll("[data-zoom-bridge]").length)).toBe(0);
  });
});

// The flight's last frame, held: waits for its two animations (played slowed,
// window.__zoomRate), stops them at their end and measures the overlay (its
// clipping box and its shot) and the shot it lands on; then finishes them.
async function heldAtEnd(page, targetSel) {
  await page.waitForFunction(() => document.getAnimations().filter((a) => a.effect?.target?.closest?.(".zoom-flight")).length === 2, null, {
    polling: "raf",
    timeout: 15_000,
  });
  return page.evaluate((sel) => {
    const anims = document.getAnimations().filter((a) => a.effect?.target?.closest?.(".zoom-flight"));
    for (const a of anims) {
      a.pause();
      a.currentTime = a.effect.getComputedTiming().endTime;
    }
    const r = (el) => {
      const b = el.getBoundingClientRect();
      return { x: b.x, y: b.y, w: b.width, h: b.height };
    };
    const root = document.querySelector(".zoom-flight");
    const target = document.querySelector(sel);
    const out = {
      box: r(root),
      shot: r(root.querySelector("img")),
      target: r(target),
      hidden: target.hasAttribute("data-zoom-hidden"),
      rootPosition: getComputedStyle(root).position,
    };
    for (const a of anims) a.finish();
    return out;
  }, targetSel);
}
const within = (a, b, d = 1) => {
  for (const k of ["x", "y", "w", "h"]) expect(Math.abs(a[k] - b[k]), `${k}: ${a[k]} vs ${b[k]}`).toBeLessThanOrEqual(d);
};

test.describe("the flight", () => {
  test("a card's shot flies by transform alone, lands on the hero to the pixel, and goes", async ({ page }) => {
    const errors = trackErrors(page);
    await countTransitions(page);
    const card = await firstCard(page);
    await page.evaluate(() => (window.__zoomRate = 0.1));
    await clickCard(page, card);
    const held = await heldAtEnd(page, `img[data-zoom-target="${FIRST}"]`);
    expect(held.rootPosition).toBe("fixed");
    // The hero stayed hidden under it, and the overlay's last frame is the hero's box.
    expect(held.hidden).toBe(true);
    within(held.box, held.target);
    within(held.shot, held.target);
    // Landed: the overlay is gone, and the hero (and its frame) show.
    await expect(page.locator(".zoom-flight")).toHaveCount(0);
    await expect(page.locator(`img[data-zoom-target="${FIRST}"]`)).not.toHaveAttribute("data-zoom-hidden", "");
    await expect(page.locator("[data-zoom-frame][data-zooming]")).toHaveCount(0);
    expect(await page.evaluate(() => getComputedStyle(document.querySelector(`[data-zoom-target]`)).visibility)).toBe("visible");
    // Only transform (and at most opacity) animate: the compositor's properties.
    const props = await page.evaluate(() => window.__props);
    expect(props).toContain("transform");
    for (const k of props) expect(["transform", "opacity"]).toContain(k);
    expect(await page.evaluate(() => window.__vt)).toBe(0);
    expect(errors).toEqual([]);
  });

  test("Back: the hero's shot flies back and lands on its card to the pixel", async ({ page }) => {
    const errors = trackErrors(page);
    await countTransitions(page);
    const card = await firstCard(page);
    await clickCard(page, card);
    await expect(page).toHaveURL(new RegExp(`/work/${FIRST}$`), { timeout: 15_000 });
    await expect(page.locator(".zoom-flight")).toHaveCount(0, { timeout: 5000 });
    await page.waitForTimeout(300);
    await page.evaluate(() => (window.__zoomRate = 0.1));
    await page.goBack();
    await expect(page).toHaveURL(/\/portfolio$/);
    const held = await heldAtEnd(page, `[data-zoom-shot="${FIRST}"]`);
    expect(held.hidden).toBe(true);
    within(held.box, held.target);
    await expect(page.locator(".zoom-flight")).toHaveCount(0);
    await expect(page.locator(`[data-zoom-shot="${FIRST}"]`)).not.toHaveAttribute("data-zoom-hidden", "");
    // The card's text fades in once it has landed.
    await expect(cards(page).first().locator("[data-zoom-copy]")).toHaveAttribute("data-shown", "");
    expect(await flights(page)).toEqual([FIRST, FIRST]);
    expect(await page.evaluate(() => window.__vt)).toBe(0);
    expect(errors).toEqual([]);
  });

  test("Back with no zoom behind it (a deep link, then a normal link) plays the curtain, with no flight", async ({ page }) => {
    const errors = trackErrors(page);
    await countTransitions(page);
    await page.goto(`/work/${FIRST}`);
    await settle(page);
    await watch(page);
    await page.evaluate(() => document.querySelector('a[href="/portfolio"]').click());
    await expect(page).toHaveURL(/\/portfolio$/, { timeout: 15_000 });
    await expect(curtain(page)).toHaveAttribute("data-curtain", "idle", { timeout: 10_000 });
    await page.evaluate(() => (window.__curtain = ["idle"]));
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/work/${FIRST}$`));
    await expect(curtain(page)).toHaveAttribute("data-curtain", "idle", { timeout: 10_000 });
    expect(await page.evaluate(() => window.__curtain)).toContain("covered");
    expect(await flights(page)).toEqual([]);
    expect(await page.evaluate(() => window.__vt)).toBe(0);
    expect(errors).toEqual([]);
  });
});

// Records the popstate events a listener registered after the site's own hears.
const spyPopstate = (page) =>
  page.evaluate(() => {
    window.__pop = [];
    window.addEventListener("popstate", () => window.__pop.push(location.pathname));
  });
// The real gtag script is blocked (see the analytics test), so its dataLayer
// is a stand-in: every push lands in window.__ga.
const stubGA = async (page) => {
  await page.route("**/googletagmanager.com/**", (r) => r.abort());
  await page.addInitScript(() => {
    window.__ga = [];
    window.dataLayer = window.dataLayer || [];
    const push = window.dataLayer.push.bind(window.dataLayer);
    window.dataLayer.push = (...args) => {
      window.__ga.push(Array.from(args[0] ?? []));
      return push(...args);
    };
  });
};
// Stands in for GA4 enhanced measurement's history tracking, which needs the
// real script: a page_view whenever a history step changes the URL, from a
// popstate listener and from wrapped pushState/replaceState.
const mimicGA4History = (page) =>
  page.evaluate(() => {
    let last = location.href;
    const view = () => {
      if (location.href === last) return;
      last = location.href;
      window.dataLayer.push(["event", "page_view", { page_location: location.href }]);
    };
    for (const k of ["pushState", "replaceState"]) {
      const orig = history[k].bind(history);
      history[k] = (...a) => {
        const r = orig(...a);
        view();
        return r;
      };
    }
    window.addEventListener("popstate", view);
  });
// The paths of the page_view signals GA would have recorded since the last reset.
const pageViews = (page) =>
  page.evaluate(() =>
    window.__ga.filter((e) => e[0] === "event" && e[1] === "page_view").map((e) => new URL(e[2].page_location).pathname),
  );
const zoomsSince = (page, n) => page.evaluate((n) => window.__flights.length > n, n);

test.describe("history steps across zooms", () => {
  test("Forward after a zoom Back zooms again, and the page is where it was left", async ({ page }) => {
    const errors = trackErrors(page);
    await countTransitions(page);
    const card = await firstCard(page);
    await watch(page);
    await clickCard(page, card);
    await expect(page).toHaveURL(new RegExp(`/work/${FIRST}$`), { timeout: 15_000 });
    await page.waitForTimeout(900);
    await page.evaluate(() => window.scrollTo({ top: 500, behavior: "instant" }));
    await page.waitForTimeout(300);
    await page.goBack();
    await expect(page).toHaveURL(/\/portfolio$/);
    await page.waitForTimeout(1200);
    const n = await page.evaluate(() => window.__flights.length);
    await page.goForward();
    await expect(page).toHaveURL(new RegExp(`/work/${FIRST}$`));
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Interact");
    await page.waitForTimeout(1200);
    expect(await zoomsSince(page, n)).toBe(true);
    expect(await page.evaluate(() => window.__curtain)).toEqual(["idle"]);
    expect(await page.evaluate(() => window.__marker)).toBe(1);
    expect(Math.abs((await page.evaluate(() => scrollY)) - 500)).toBeLessThanOrEqual(2);
    expect(errors).toEqual([]);
  });

  test("Back across a curtain step reached after a zoom plays the curtain; the zoom step itself still zooms", async ({ page }) => {
    const errors = trackErrors(page);
    await countTransitions(page);
    const card = await firstCard(page);
    await watch(page);
    await clickCard(page, card);
    await expect(page).toHaveURL(new RegExp(`/work/${FIRST}$`), { timeout: 15_000 });
    await page.waitForTimeout(900);
    // /portfolio -(zoom)-> case study -(a normal link, the curtain)-> /portfolio
    await page.evaluate(() => document.querySelector('a[href="/portfolio"]').click());
    await expect(page).toHaveURL(/\/portfolio$/, { timeout: 15_000 });
    await expect(curtain(page)).toHaveAttribute("data-curtain", "idle", { timeout: 10_000 });
    await page.waitForTimeout(500);
    // Back to the case study: a curtain step, though it joins the two URLs the zoom did.
    let n = await page.evaluate(() => window.__flights.length);
    await page.evaluate(() => (window.__curtain = ["idle"]));
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/work/${FIRST}$`));
    await expect(curtain(page)).toHaveAttribute("data-curtain", "idle", { timeout: 10_000 });
    expect(await page.evaluate(() => window.__curtain)).toContain("covered");
    expect(await zoomsSince(page, n)).toBe(false);
    // Back again: the zoom's own step (once the curtain's lift is over).
    await page.waitForFunction(() => document.querySelector("[data-curtain]").dataset.curtain === "idle");
    await page.waitForTimeout(1200);
    n = await page.evaluate(() => window.__flights.length);
    await page.evaluate(() => (window.__curtain = ["idle"]));
    await page.goBack();
    await expect(page).toHaveURL(/\/portfolio$/);
    await page.waitForTimeout(1200);
    expect(await zoomsSince(page, n)).toBe(true);
    expect(await page.evaluate(() => window.__curtain)).toEqual(["idle"]);
    expect(errors).toEqual([]);
  });

  test("a zoom Back and a curtain Back each record one page_view to /portfolio (the site's analytics hears history steps)", async ({ page }) => {
    await stubGA(page);
    await countTransitions(page);
    const card = await firstCard(page);
    await watch(page);
    await clickCard(page, card);
    await expect(page).toHaveURL(new RegExp(`/work/${FIRST}$`), { timeout: 15_000 });
    await page.waitForTimeout(900);
    await spyPopstate(page);
    await mimicGA4History(page);
    await page.evaluate(() => (window.__ga = []));
    await page.goBack(); // the zoom's step
    await expect(page).toHaveURL(/\/portfolio$/);
    await page.waitForTimeout(1200);
    const zoomed = await page.evaluate(() => window.__pop);
    expect(await pageViews(page)).toEqual(["/portfolio"]);
    // A curtain step: /portfolio -> /services through a normal link, then Back.
    await page.evaluate(() => document.querySelector('a[href="/services"]').click());
    await expect(page).toHaveURL(/\/services$/, { timeout: 15_000 });
    await expect(curtain(page)).toHaveAttribute("data-curtain", "idle", { timeout: 10_000 });
    await page.evaluate(() => {
      window.__pop = [];
      window.__ga = [];
    });
    await page.goBack();
    await expect(page).toHaveURL(/\/portfolio$/);
    await expect(curtain(page)).toHaveAttribute("data-curtain", "idle", { timeout: 10_000 });
    await page.waitForTimeout(1200);
    expect(await pageViews(page)).toEqual(["/portfolio"]);
    expect(await page.evaluate(() => window.__pop)).toEqual(["/portfolio"]);
    expect(zoomed).toEqual(["/portfolio"]);
  });

  test("a reload keeps its scroll after a zoom round trip (the browser's own restore is back)", async ({ page }) => {
    await countTransitions(page);
    const card = await firstCard(page);
    await clickCard(page, card);
    await expect(page).toHaveURL(new RegExp(`/work/${FIRST}$`), { timeout: 15_000 });
    await page.waitForTimeout(900);
    await page.goBack();
    await expect(page).toHaveURL(/\/portfolio$/);
    await page.waitForTimeout(1200);
    const y = await page.evaluate(() => scrollY);
    expect(y).toBeGreaterThan(300);
    await page.reload();
    await settle(page);
    await page.waitForTimeout(500);
    expect(Math.abs((await page.evaluate(() => scrollY)) - y)).toBeLessThanOrEqual(80);
  });
});

// The flight needs no view transitions: a browser without them zooms too.
test.describe("without view transitions", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      delete Document.prototype.startViewTransition;
    });
  });

  for (const slug of MID_GLIDE) {
    test(`from ${slug}, a More projects card clicked mid-glide zooms and lands at the top`, async ({ page }, info) => {
      test.skip(info.project.name === "mobile", "Lenis smooths the wheel, not touch");
      const errors = trackErrors(page);
      await countTransitions(page);
      const next = await clickMidGlide(page, slug, 1);
      await expect(curtain(page)).toHaveAttribute("data-curtain", "idle", { timeout: 10_000 });
      expect(await flights(page)).toEqual([next]);
      await expect(page.getByRole("heading", { level: 1, name: moreProjects(slug)[1].title, exact: true })).toHaveCount(1);
      await expectAtTop(page);
      expect(errors).toEqual([]);
    });
  }

  test("a card zooms into its case study and Back zooms it home, with no curtain", async ({ page }) => {
    const errors = trackErrors(page);
    await countTransitions(page);
    const card = await firstCard(page);
    const y = await page.evaluate(() => scrollY);
    await watch(page);
    await clickCard(page, card);
    await expect(page).toHaveURL(new RegExp(`/work/${FIRST}$`), { timeout: 15_000 });
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Interact");
    await page.waitForTimeout(900);
    expect(await page.evaluate(() => window.__curtain)).toEqual(["idle"]);
    expect(await page.evaluate(() => window.__marker)).toBe(1);
    await page.goBack();
    await expect(page).toHaveURL(/\/portfolio$/);
    await page.waitForTimeout(1200);
    expect(await page.evaluate(() => window.__curtain)).toEqual(["idle"]);
    expect(await flights(page)).toEqual([FIRST, FIRST]);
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
    expect(await flights(page)).toEqual([]);
    expect(await page.evaluate(() => window.__vt)).toBe(0);
    await page.goBack();
    await expect(page).toHaveURL(/\/portfolio$/);
    await expect(cards(page).first()).toBeVisible();
    expect(await page.evaluate(() => window.__curtain)).toEqual(["idle"]);
    expect(await flights(page)).toEqual([]);
    expect(await page.evaluate(() => window.__vt)).toBe(0);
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
    expect(await flights(page)).toEqual([STRIP[2].slug]);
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

test.describe("the arc by keyboard", () => {
  test.skip(({ isMobile }) => isMobile, "the pinned arc is desktop's");

  test("Enter on a hidden card link while the scene is live zooms it, and Back brings the arc to it", async ({ page }) => {
    const errors = trackErrors(page);
    await countTransitions(page);
    await page.goto("/?tier=full");
    await settle(page);
    await layoutSettled(page);
    await page.evaluate((p) => {
      const t = document.querySelector("#work [data-arc-track]");
      const top = t.getBoundingClientRect().top + scrollY;
      scrollTo({ top: Math.round(top + p * (t.offsetHeight - innerHeight)), behavior: "instant" });
    }, 2 / (COUNT - 1));
    await expect(page.locator("#work [data-scene]")).toHaveAttribute("data-scene", "live", { timeout: 20_000 });
    await expect(page.locator("#work")).toHaveAttribute("data-arc-arrived", "", { timeout: 8000 });
    await page.waitForTimeout(600);
    await watch(page);
    await page.locator(`#work [data-arc-card="${STRIP[2].slug}"]`).first().focus({ timeout: 5000 });
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/work/${STRIP[2].slug}$`), { timeout: 15_000 });
    await page.waitForTimeout(900);
    expect(await page.evaluate(() => window.__curtain)).toEqual(["idle"]);
    expect(await flights(page)).toEqual([STRIP[2].slug]);
    await page.goBack();
    await expect(page).toHaveURL(/\/\?tier=full$/);
    await expect(page.locator("#work [data-arc-label]")).toContainText(TITLES[2]);
    expect(errors).toEqual([]);
  });
});

test.describe("the phone's deck", () => {
  test.skip(({ isMobile }) => !isMobile, "the deck is the phone's");

  for (const tier of ["full", "lite"]) {
    test(`a tap on the deck's card opens its case study (a zoom on full, the curtain on lite); Back lands on the deck (?tier=${tier})`, async ({ page }) => {
      const errors = trackErrors(page);
      await countTransitions(page);
      await page.goto(`/?tier=${tier}`);
      await settle(page);
      await layoutSettled(page);
      await expect(page.locator("#work")).toHaveAttribute("data-arc-mode", "deck");
      const deck = page.locator("#work [data-arc-deck]");
      await deck.scrollIntoViewIfNeeded();
      if (tier === "full") await expect(page.locator("#work [data-scene]")).toHaveAttribute("data-scene", "live", { timeout: 20_000 });
      await page.waitForTimeout(800);
      await watch(page);
      const b = await deck.boundingBox();
      await page.mouse.click(b.x + b.width / 2, b.y + Math.min(b.height, 300) / 2);
      await expect(page).toHaveURL(new RegExp(`/work/${STRIP[0].slug}$`), { timeout: 15_000 });
      await expect(curtain(page)).toHaveAttribute("data-curtain", "idle", { timeout: 10_000 });
      await page.waitForTimeout(900);
      // "full": the scene's card zooms. "lite": the deck is plain DOM links, which take the curtain (as before Task 25).
      if (tier === "full") {
        expect(await page.evaluate(() => window.__curtain)).toEqual(["idle"]);
        expect(await flights(page)).toEqual([STRIP[0].slug]);
      } else {
        expect(await page.evaluate(() => window.__curtain)).toContain("covering");
      }
      await page.goBack();
      await expect(page).toHaveURL(new RegExp(`/\\?tier=${tier}$`));
      await expect(curtain(page)).toHaveAttribute("data-curtain", "idle", { timeout: 10_000 });
      await expect(page.locator("#work [data-arc-label]")).toContainText(TITLES[0]);
      await expect(page.locator("[data-zoom-bridge]")).toHaveCount(0, { timeout: 5000 });
      expect(errors).toEqual([]);
    });
  }
});
