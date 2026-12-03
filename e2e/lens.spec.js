import { test, expect } from "@playwright/test";
import { FRAMES, LENS_NOTE } from "../lib/lens.js";
import { progressForFrame } from "../lib/viewfinder.js";
import { showLensFrame, trackErrors } from "./helpers";

// § 07 Lens, the camera viewfinder (round 2, Q5: components/Lens.jsx,
// components/lens/Viewfinder.jsx, lib/viewfinder.js). One photo at a time in
// a viewfinder HUD, the section pinned while each scroll step clicks the
// shutter on to the next frame (desktop); on phones there's no pin, and a
// "Next frame →" pill or a tap on the photo clicks it, wrapping after the
// last. It's DOM on every tier (no 3D scene); the
// halftone develop is in lens-gallery.spec.js and the Viewer's own behaviour
// in lens-viewer.spec.js.

const desktopOnly = (info) => test.skip(info.project.name !== "desktop", "desktop layout");
const mobileOnly = (info) => test.skip(info.project.name !== "mobile", "phone layout");
const lens = (page) => page.locator("#lens");
const vf = (page) => page.locator("#lens [data-viewfinder]");
const shot = (page) => page.locator("#lens [data-frame]");
const counter = (page) => page.locator("#lens [data-hud-counter]");
const dialog = (page) => page.getByRole("dialog", { name: "Photo viewer" });
const N = FRAMES.length;

// Loads Home and waits for the Lens to take the viewfinder (it lands after
// load, with the device tier).
async function toViewfinder(page, query = "?tier=lite") {
  await page.goto(`/${query}`);
  await expect(page.locator(".morph-loader")).toHaveCount(0, { timeout: 9000 });
  await expect(lens(page)).toHaveAttribute("data-lens-mode", "viewfinder");
}

// Scrolls to progress p (0..1) through the pin.
async function pinTo(page, p) {
  await page.evaluate((pp) => {
    const t = document.querySelector("[data-lens-track]");
    const f = document.querySelector("[data-lens-frame]");
    const top = t.getBoundingClientRect().top + scrollY;
    window.scrollTo(0, Math.round(top + pp * (t.offsetHeight - f.offsetHeight)));
  }, p);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

// The pin's progress, read back from the page.
const progress = (page) =>
  page.evaluate(() => {
    const t = document.querySelector("[data-lens-track]");
    const f = document.querySelector("[data-lens-frame]");
    return -t.getBoundingClientRect().top / (t.offsetHeight - f.offsetHeight);
  });
const frameTop = (page) => page.locator("[data-lens-frame]").evaluate((el) => el.getBoundingClientRect().top);
const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth && scrollX === 0);

// Records the viewfinder's shutter and develop as they happen.
const record = (page) =>
  page.evaluate(() => {
    const v = document.querySelector("#lens [data-viewfinder]");
    const log = (window.__vf = []);
    new MutationObserver((ms) => {
      for (const m of ms) {
        if (m.attributeName === "data-blink") log.push(v.hasAttribute("data-blink") ? "blink" : "open");
        if (m.attributeName === "data-shown") log.push(`shown ${v.dataset.shown}`);
        if (m.attributeName === "data-develop") log.push(m.target.dataset.develop);
      }
    }).observe(v, { subtree: true, attributes: true, attributeFilter: ["data-blink", "data-shown", "data-develop"] });
  });
const recorded = (page) => page.evaluate(() => window.__vf);
const next = (page) => page.locator("#lens [data-lens-next]");

// One frame on from i - 1 to i: the pin scrolled to it (desktop), or the
// Next frame pill pressed (phones).
async function stepTo(page, i, info) {
  if (info.project.name === "mobile") await next(page).click();
  else await pinTo(page, progressForFrame(i, N));
}

// The shutter's order: the blades close, frame nn goes in behind them, they
// open, and it develops from its halftone print.
function expectBlinkThenDevelop(log, nn) {
  const at = (s, from = 0) => log.indexOf(s, from);
  expect(at("blink"), log.join(", ")).toBeGreaterThanOrEqual(0);
  expect(at(`shown ${nn}`)).toBeGreaterThan(at("blink"));
  expect(at("open", at(`shown ${nn}`))).toBeGreaterThan(at(`shown ${nn}`));
  expect(at("halftone", at(`shown ${nn}`))).toBeGreaterThan(at("blink"));
  expect(at("developing", at("halftone", at(`shown ${nn}`)))).toBeGreaterThan(0);
  expect(at("developed", at("developing", at(`shown ${nn}`)))).toBeGreaterThan(0);
}

test("one photo at a time, in a viewfinder HUD: focus brackets, an exposure readout, the counter", async ({ page }) => {
  const errors = trackErrors(page);
  await toViewfinder(page);
  await showLensFrame(page, "01");
  await expect(shot(page)).toHaveCount(1);
  await expect(shot(page)).toHaveAttribute("data-frame", "01");
  await expect(shot(page).locator("[data-photo] img")).toHaveCount(1);
  await expect(vf(page).locator("[data-hud-bracket]")).toHaveCount(4);
  await expect(vf(page).locator("[data-hud-reticle]")).toHaveCount(0); // no centre focus target
  await expect(vf(page).locator("[data-hud-af]")).toBeVisible();
  await expect(vf(page).locator("[data-hud-exposure]")).toBeVisible();
  await expect(counter(page)).toHaveText("01 / 10");
  await expect(counter(page)).toBeVisible();
  // The brackets frame the photo: one at each of its corners.
  const photo = await shot(page).locator("[data-photo]").boundingBox();
  const corners = await vf(page).locator("[data-hud-bracket]").evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
  for (const c of corners) {
    const nearX = Math.min(Math.abs(c.left - photo.x), Math.abs(c.right - (photo.x + photo.width)));
    const nearY = Math.min(Math.abs(c.top - photo.y), Math.abs(c.bottom - (photo.y + photo.height)));
    expect(nearX).toBeLessThan(24);
    expect(nearY).toBeLessThan(24);
  }
  // No 3D scene: the Lens is DOM on every tier.
  await expect(lens(page).locator("[data-scene]")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("desktop: a framed viewfinder on the page, the photo at most 60% of the viewport's height", async ({ page }, info) => {
  desktopOnly(info);
  for (const size of [
    { width: 1440, height: 900 },
    { width: 1920, height: 955 },
    { width: 1280, height: 720 },
  ]) {
    await page.setViewportSize(size);
    await toViewfinder(page);
    await showLensFrame(page, "03");
    const photo = await shot(page).locator("[data-photo]").boundingBox();
    expect(photo.height, `${size.width}×${size.height}`).toBeLessThanOrEqual(size.height * 0.6);
    expect(photo.height).toBeGreaterThan(size.height * 0.4); // still a good size
    expect(photo.height / photo.width).toBeCloseTo(4 / 3, 1);
    // Not full-bleed: the viewfinder sits well inside the screen, centred.
    const box = await vf(page).boundingBox();
    expect(box.width).toBeLessThan(size.width * 0.6);
    expect(Math.abs(box.x + box.width / 2 - size.width / 2)).toBeLessThan(24);
    // Its caption is on the screen too, under the photo.
    const cap = await page.locator('#lens [data-caption="03"]').boundingBox();
    expect(cap.y).toBeGreaterThanOrEqual(photo.y + photo.height);
    expect(cap.y + cap.height).toBeLessThanOrEqual(size.height);
  }
  // Desktop keeps the pin: no Next frame pill.
  await expect(page.locator("#lens [data-lens-track]")).toHaveAttribute("data-pinned", "");
  await expect(next(page)).toHaveCount(0);
});

test("each scroll step clicks the shutter on one frame: a blink, the next photo, the counter follows", async ({ page }, info) => {
  desktopOnly(info);
  const errors = trackErrors(page);
  await toViewfinder(page);
  await showLensFrame(page, "01");
  await expect(shot(page)).toHaveAttribute("data-develop", "developed", { timeout: 6000 });
  await record(page);
  await pinTo(page, progressForFrame(1, N));
  await expect(shot(page)).toHaveAttribute("data-frame", "02");
  await expect(counter(page)).toHaveText("02 / 10");
  await expect(page.locator('#lens [data-caption="02"]')).toContainText(FRAMES[1].caption);
  await expect(shot(page)).toHaveAttribute("data-develop", "developed", { timeout: 6000 });
  await expect(vf(page)).not.toHaveAttribute("data-blink", "");
  expectBlinkThenDevelop(await recorded(page), "02");

  // Each step after it is one more frame, the counter following.
  for (const i of [2, 3, 4]) {
    await pinTo(page, progressForFrame(i, N));
    await expect(counter(page)).toHaveText(`${FRAMES[i].n} / 10`);
    await expect(shot(page)).toHaveAttribute("data-frame", FRAMES[i].n);
  }
  // And back.
  await pinTo(page, progressForFrame(3, N));
  await expect(counter(page)).toHaveText("04 / 10");
  expect(errors).toEqual([]);
});

test("a mid-blink frame: the blades cover the photo", async ({ page }, info) => {
  await toViewfinder(page);
  await showLensFrame(page, "01");
  // Hold the blades shut: the closing animation is caught as it starts.
  await page.evaluate(() => {
    const v = document.querySelector("#lens [data-viewfinder]");
    new MutationObserver(() => {
      if (!v.hasAttribute("data-blink")) return;
      for (const a of document.getAnimations()) {
        if (!a.effect?.target?.closest?.("[data-shutter]")) continue;
        a.pause();
        a.currentTime = a.effect.getTiming().duration; // held at the end of the close
      }
    }).observe(v, { attributes: true, attributeFilter: ["data-blink"] });
  });
  await stepTo(page, 1, info);
  await expect(vf(page)).toHaveAttribute("data-blink", "");
  const blades = await vf(page).locator("[data-shutter] > *").count();
  expect(blades).toBeGreaterThanOrEqual(2);
  // Coverage: the two blades meet and together cover the photo's box.
  const scales = await vf(page).locator("[data-shutter] > *").evaluateAll((els) => els.map((el) => new DOMMatrix(getComputedStyle(el).transform).d));
  for (const sy of scales) expect(sy).toBeGreaterThanOrEqual(0.5);
  const photo = await shot(page).locator("[data-photo]").boundingBox();
  const [top, bottom] = await vf(page).locator("[data-shutter] > *").evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
  expect(top.top).toBeLessThanOrEqual(photo.y + 1);
  expect(bottom.bottom).toBeGreaterThanOrEqual(photo.y + photo.height - 1);
  expect(top.bottom).toBeGreaterThanOrEqual(bottom.top - 2);
});

test("the pin holds through frame 10, then releases with the note after it", async ({ page }, info) => {
  desktopOnly(info);
  await toViewfinder(page);
  await pinTo(page, progressForFrame(N - 1, N));
  expect(await frameTop(page)).toBe(0);
  await expect(counter(page)).toHaveText("10 / 10");
  await pinTo(page, 1);
  expect(Math.abs(await frameTop(page))).toBeLessThan(1); // the last px of the pin (rounding)
  await expect(counter(page)).toHaveText("10 / 10");
  // Past the end: the frame goes up with the page (no jump), still on 10.
  const y = await page.evaluate(() => scrollY);
  await page.evaluate((v) => window.scrollTo(0, v + 200), y);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  expect(await frameTop(page)).toBeCloseTo(-200, 0);
  await expect(counter(page)).toHaveText("10 / 10");
  const order = await page.evaluate(() => ({
    trackBottom: document.querySelector("[data-lens-track]").getBoundingClientRect().bottom,
    noteTop: document.querySelector("#lens [data-lens-note]").getBoundingClientRect().top,
  }));
  expect(order.noteTop).toBeGreaterThanOrEqual(order.trackBottom);
});

test("captions are DOM text, the shown frame's, readable", async ({ page }) => {
  await toViewfinder(page);
  for (const i of [0, 6]) {
    await showLensFrame(page, FRAMES[i].n);
    const cap = page.locator(`#lens [data-caption="${FRAMES[i].n}"]`);
    await expect(cap).toHaveCount(1);
    await expect(cap).toContainText(FRAMES[i].caption);
    await expect(cap).toContainText(new RegExp(`Frame ${FRAMES[i].n}`, "i"));
    await expect(cap).toContainText(FRAMES[i].month, { ignoreCase: true });
    expect(await cap.evaluate((el) => Number(getComputedStyle(el).opacity))).toBe(1);
    // A real size, not a whisper.
    expect(await cap.locator("[data-caption-title]").evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(11);
  }
});

test("the Viewer opens on click and on Enter, and focus returns to the viewfinder", async ({ page }, info) => {
  desktopOnly(info);
  await toViewfinder(page);
  await showLensFrame(page, "04");
  await shot(page).click();
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).locator("[data-viewer-caption]")).toContainText("FRAME 04");
  await expect(dialog(page).locator("[data-viewer-caption]")).toContainText(FRAMES[3].caption);
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);
  await expect(shot(page)).toBeFocused();

  const y = await page.evaluate(() => scrollY);
  await page.keyboard.press("Enter");
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).locator("[data-viewer-caption]")).toContainText("FRAME 04");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(dialog(page).locator("[data-viewer-caption]")).toContainText("FRAME 06");
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);
  // The page stays put, on the frame the visitor was on.
  expect(Math.abs((await page.evaluate(() => scrollY)) - y)).toBeLessThanOrEqual(1);
  await expect(shot(page)).toBeFocused();
  await expect(shot(page)).toHaveAttribute("data-frame", "04");
});

test("keyboard: the arrow keys step through the frames, Enter opens the one shown", async ({ page }, info) => {
  desktopOnly(info);
  await toViewfinder(page);
  await showLensFrame(page, "01");
  await shot(page).focus();
  await page.keyboard.press("ArrowRight");
  await expect(counter(page)).toHaveText("02 / 10", { timeout: 4000 });
  await page.keyboard.press("ArrowRight");
  await expect(counter(page)).toHaveText("03 / 10", { timeout: 4000 });
  await page.keyboard.press("ArrowLeft");
  await expect(counter(page)).toHaveText("02 / 10", { timeout: 4000 });
  await expect(shot(page)).toBeFocused();
  // The step scrolled the pin: the page is where frame 02 belongs.
  await expect.poll(() => progress(page), { timeout: 4000 }).toBeCloseTo(progressForFrame(1, N), 1);
  await page.keyboard.press("Enter");
  await expect(dialog(page).locator("[data-viewer-caption]")).toContainText("FRAME 02");
});

test("keyboard: a step announces the new frame in a polite live region", async ({ page }) => {
  await toViewfinder(page);
  await showLensFrame(page, "01");
  const status = page.locator("#lens [data-lens-status]");
  await expect(status).toHaveAttribute("aria-live", "polite");
  await shot(page).focus();
  await page.keyboard.press("ArrowRight");
  await expect(status).toHaveText(`Frame 02 of ${N}: ${FRAMES[1].caption}`, { timeout: 4000 });
});

test("keyboard: a wheel scroll interrupting an arrow step doesn't leave a stale aim", async ({ page }, info) => {
  desktopOnly(info); // a wheel
  await toViewfinder(page);
  await showLensFrame(page, "01");
  await expect(counter(page)).toHaveText("01 / 10");
  await shot(page).focus();
  // The key aims at 02, and a wheel back up lands in the same task, before the
  // scroll has left frame 01 (so nothing has cleared the aim).
  await page.evaluate(() => {
    document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }));
    document.body.dispatchEvent(new WheelEvent("wheel", { deltaY: -3000, bubbles: true, cancelable: true }));
  });
  await page.waitForTimeout(1500);
  await expect(counter(page)).toHaveText("01 / 10", { timeout: 4000 });
  await expect(vf(page)).not.toHaveAttribute("data-blink", "");
  // The next step is one frame from the shown one: 02, not 03.
  await shot(page).focus();
  await page.keyboard.press("ArrowRight");
  await expect(counter(page)).toHaveText("02 / 10", { timeout: 4000 });
  await page.waitForTimeout(1200);
  await expect(counter(page)).toHaveText("02 / 10");
});

test("keyboard: Tab into the Lens brings the viewfinder in to its pin", async ({ page }, info) => {
  desktopOnly(info);
  await toViewfinder(page);
  // Above the Lens, focus on the last link before it, then Tab in.
  await page.evaluate(() => window.scrollTo(0, document.querySelector("#lens").getBoundingClientRect().top + scrollY - innerHeight));
  await page.evaluate(() => {
    const els = [...document.querySelectorAll("main a, main button")].filter((el) => !document.querySelector("#lens").contains(el));
    const before = els.filter((el) => el.compareDocumentPosition(document.querySelector("#lens")) & Node.DOCUMENT_POSITION_FOLLOWING);
    before[before.length - 1].focus();
  });
  await page.keyboard.press("Tab");
  await expect(shot(page)).toBeFocused();
  await expect.poll(() => frameTop(page), { timeout: 4000 }).toBe(0);
});

test("phones: the same viewfinder, sized to the screen, with no pin", async ({ page }, info) => {
  mobileOnly(info);
  const errors = trackErrors(page);
  await toViewfinder(page);
  await showLensFrame(page, "02");
  const vw = page.viewportSize().width, vh = page.viewportSize().height;
  const box = await vf(page).boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(12);
  expect(box.x + box.width).toBeLessThanOrEqual(vw - 12);
  const photo = await shot(page).locator("[data-photo]").boundingBox();
  expect(photo.height).toBeLessThanOrEqual(vh * 0.6);
  expect(photo.width).toBeGreaterThan(vw * 0.6);
  const cap = await page.locator('#lens [data-caption="02"]').boundingBox();
  expect(cap.y + cap.height).toBeLessThanOrEqual(vh);
  await expect(counter(page)).toBeVisible();
  expect(await noSideScroll(page)).toBe(true);
  // No pin and no runway: the track is the frame's own height.
  const track = await page.evaluate(() => {
    const t = document.querySelector("[data-lens-track]");
    const f = document.querySelector("[data-lens-frame]");
    return { pinned: t.hasAttribute("data-pinned"), extra: t.offsetHeight - f.offsetHeight, sticky: getComputedStyle(f).position };
  });
  expect(track).toEqual({ pinned: false, extra: 0, sticky: "static" });
  // A tap on the photo clicks the shutter on to the next frame (no Viewer).
  await shot(page).tap();
  await expect(counter(page)).toHaveText("03 / 10");
  await expect(dialog(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("phones: the Next frame pill, in the HUD's mono, clicks the shutter on and wraps after the last", async ({ page }, info) => {
  mobileOnly(info);
  const errors = trackErrors(page);
  await toViewfinder(page);
  await showLensFrame(page, "01");
  // A real button, named for its action; the arrow isn't read out.
  await expect(page.getByRole("button", { name: "Next frame", exact: true })).toBeVisible();
  await expect(next(page)).toHaveText(/Next frame\s*→/);
  await expect(next(page).locator("[aria-hidden=true]")).toHaveText("→");
  const look = await next(page).evaluate((el) => {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return { tag: el.tagName, type: el.type, upper: cs.textTransform, mono: cs.fontFamily, radius: parseFloat(cs.borderTopLeftRadius), w: r.width, h: r.height };
  });
  expect(look.tag).toBe("BUTTON");
  expect(look.type).toBe("button");
  expect(look.upper).toBe("uppercase");
  expect(look.mono).toMatch(/mono/i);
  expect(look.radius).toBeGreaterThanOrEqual(20);
  expect(look.h).toBeGreaterThanOrEqual(44);
  // Under the caption, centred.
  const cap = await page.locator('#lens [data-caption="01"]').boundingBox();
  const btn = await next(page).boundingBox();
  expect(btn.y).toBeGreaterThanOrEqual(cap.y + cap.height);
  expect(Math.abs(btn.x + btn.width / 2 - page.viewportSize().width / 2)).toBeLessThan(4);

  // A press: the blink, frame 02, the develop; the counter, caption and live
  // region follow.
  await expect(shot(page)).toHaveAttribute("data-develop", "developed", { timeout: 6000 });
  await record(page);
  const y = await page.evaluate(() => scrollY);
  await next(page).click();
  await expect(counter(page)).toHaveText("02 / 10");
  await expect(page.locator('#lens [data-caption="02"]')).toContainText(FRAMES[1].caption);
  await expect(page.locator("#lens [data-lens-status]")).toHaveText(`Frame 02 of ${N}: ${FRAMES[1].caption}`);
  await expect(shot(page)).toHaveAttribute("data-develop", "developed", { timeout: 6000 });
  expectBlinkThenDevelop(await recorded(page), "02");
  // The page didn't move.
  expect(Math.abs((await page.evaluate(() => scrollY)) - y)).toBeLessThanOrEqual(1);

  // On to 10, then round to 01.
  await showLensFrame(page, "10");
  await expect(counter(page)).toHaveText("10 / 10");
  await next(page).click();
  await expect(counter(page)).toHaveText("01 / 10");
  await expect(shot(page)).toHaveAttribute("data-frame", "01");
  await expect(page.locator("#lens [data-lens-status]")).toHaveText(`Frame 01 of ${N}: ${FRAMES[0].caption}`);
  // Quick presses catch up: three in a row land three frames on.
  await expect(vf(page)).not.toHaveAttribute("data-blink", "");
  for (let i = 0; i < 3; i++) await next(page).click();
  await expect(counter(page)).toHaveText("04 / 10", { timeout: 4000 });
  await expect(vf(page)).not.toHaveAttribute("data-blink", "");
  expect(errors).toEqual([]);
});

test("phones: the footer comes within about 1.5 screens of scrolling past the Lens's top", async ({ page }, info) => {
  mobileOnly(info);
  await toViewfinder(page);
  await showLensFrame(page, "01");
  const m = await page.evaluate(() => {
    const top = (el) => el.getBoundingClientRect().top + scrollY;
    return { lens: top(document.querySelector("#lens")), footer: top(document.querySelector("#footer")), vh: innerHeight };
  });
  // Scrolled so the Lens's top is at the screen's top, the footer shows after
  // this much more scrolling.
  const scroll = m.footer - m.lens - m.vh;
  expect(scroll / m.vh).toBeLessThanOrEqual(1.5);
  // And scrolling there really shows it (nothing pins on the way).
  await page.evaluate((v) => window.scrollTo(0, v), Math.round(m.lens + scroll + m.vh * 0.25));
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await expect(page.locator("#footer")).toBeInViewport();
});

test("resizing while pinned keeps the frame and adds no side scroll", async ({ page }, info) => {
  desktopOnly(info);
  await toViewfinder(page);
  await showLensFrame(page, "05");
  const p = await progress(page);
  for (const size of [
    { width: 1100, height: 760 },
    { width: 820, height: 1180 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(size);
    await page.waitForTimeout(250);
    expect(await noSideScroll(page), `${size.width}×${size.height}`).toBe(true);
    expect(Math.abs((await progress(page)) - p), `${size.width}×${size.height}`).toBeLessThan(0.02);
    expect(await frameTop(page)).toBe(0);
    await expect(counter(page)).toHaveText("05 / 10");
  }
  // Down to a phone's width the pin goes (the Next frame pill comes) and the
  // frame stays; back up, the pin returns on the same frame.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(next(page)).toBeVisible();
  await expect(counter(page)).toHaveText("05 / 10");
  expect(await noSideScroll(page)).toBe(true);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(next(page)).toHaveCount(0);
  await page.waitForTimeout(250);
  expect(await frameTop(page)).toBe(0);
  expect(Math.abs((await progress(page)) - progressForFrame(4, N))).toBeLessThan(0.02);
  await expect(counter(page)).toHaveText("05 / 10");
});

test("a fast scroll lands on the frame for where it stopped", async ({ page }, info) => {
  desktopOnly(info);
  await toViewfinder(page);
  await showLensFrame(page, "01");
  for (const p of [0.3, 0.1, 0.7, 0.42, 0.95, 0.05, 0.55, 0.63]) {
    await pinTo(page, p);
    await page.waitForTimeout(20);
  }
  await expect(counter(page)).toHaveText("07 / 10");
  await expect(shot(page)).toHaveAttribute("data-frame", "07");
  await expect(page.locator('#lens [data-caption="07"]')).toHaveCount(1);
  await expect(vf(page)).not.toHaveAttribute("data-blink", "");
  await expect(shot(page)).toHaveAttribute("data-develop", "developed", { timeout: 6000 });
});

test("?tier=full: no Stage scene, canvas or 3D for the Lens", async ({ page }, info) => {
  desktopOnly(info);
  const errors = trackErrors(page);
  await toViewfinder(page, "?tier=full");
  await showLensFrame(page, "03");
  await expect(lens(page).locator("[data-scene]")).toHaveCount(0);
  // The only canvas in the Lens is the halftone print's 2D one.
  const kinds = await lens(page).locator("canvas").evaluateAll((els) => els.map((c) => (c.closest("[data-photo]") ? "print" : "other")));
  expect(kinds).toEqual(["print"]);
  // The Stage's canvas never covers the Lens: no scene box tracks it.
  const boxes = await page.evaluate(() => [...document.querySelectorAll("[data-scene]")].map((el) => el.closest("section")?.id ?? ""));
  expect(boxes).not.toContain("lens");
  expect(errors).toEqual([]);
});

test("nothing scrolls sideways at page level, 320 to 1440 px, in every layout", async ({ browser }, info) => {
  desktopOnly(info);
  for (const [opts, query] of [
    [{}, "?tier=lite"],
    [{ reducedMotion: "reduce" }, ""],
  ]) {
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(`/${query}`);
      await page.waitForFunction(() => {
        const m = document.querySelector("#lens")?.dataset.lensMode;
        return m && m !== "static";
      });
      for (const p of [0, 0.5, 1]) {
        await page.evaluate((pp) => {
          const t = document.querySelector("[data-lens-track]") ?? document.querySelector("#lens");
          const top = t.getBoundingClientRect().top + scrollY;
          window.scrollTo(0, Math.round(top + pp * Math.max(0, t.offsetHeight - innerHeight)));
        }, p);
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        const side = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, x: scrollX, vw: innerWidth }));
        expect(side.sw, `${query || "reduced"} ${width}px at ${p}`).toBeLessThanOrEqual(side.vw);
        expect(side.x).toBe(0);
      }
    }
    await ctx.close();
  }
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });
  test("a still strip of every photo with its caption, no pin, no viewfinder, no canvas", async ({ page }) => {
    await page.goto("/?tier=full");
    await expect(lens(page)).toHaveAttribute("data-lens-mode", "still");
    const tiles = page.locator("#lens [data-lens-strip] [data-frame]");
    await expect(tiles).toHaveCount(10);
    for (const [i, f] of FRAMES.entries()) await expect(tiles.nth(i).locator(`[data-caption="${f.n}"]`)).toContainText(f.caption);
    await expect(page.locator("[data-stage]")).toHaveCount(0);
    await expect(page.locator("#lens [data-lens-track]")).toHaveCount(0);
    await expect(vf(page)).toHaveCount(0);
    await expect(page.locator('#lens [data-frame][data-develop="static"]')).toHaveCount(10);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
});

test.describe("no JS", () => {
  test.use({ javaScriptEnabled: false });
  test("the server HTML is the static strip, with every photo and caption", async ({ page }) => {
    await page.goto("/");
    await expect(lens(page)).toHaveAttribute("data-lens-mode", "static");
    const tiles = page.locator("#lens [data-lens-strip] [data-frame]");
    await expect(tiles).toHaveCount(10);
    for (const [i, f] of FRAMES.entries()) {
      await expect(tiles.nth(i).locator("img")).toHaveAttribute("alt", new RegExp(f.caption));
      await expect(tiles.nth(i).locator(`[data-caption="${f.n}"]`)).toContainText(f.caption);
    }
    const boxes = await tiles.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
    for (let i = 1; i < boxes.length; i++) {
      expect(Math.abs(boxes[i].top - boxes[0].top)).toBeLessThan(0.5);
      expect(boxes[i].left).toBeGreaterThan(boxes[i - 1].left);
    }
    await expect(vf(page)).toHaveCount(0);
    await expect(page.locator("#lens [data-lens-note] a")).toHaveAttribute("href", LENS_NOTE.href);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
});

// Spec § 6: the note card is a bit bigger than R11's (22rem) and centred.
test("the note card is centred, and bigger than before", async ({ page }) => {
  await toViewfinder(page);
  const note = page.locator("#lens [data-lens-note]");
  await note.scrollIntoViewIfNeeded();
  const box = await note.boundingBox();
  const mid = await lens(page).evaluate((el) => {
    const r = el.getBoundingClientRect();
    return r.left + r.width / 2;
  });
  expect(Math.abs(box.x + box.width / 2 - mid)).toBeLessThan(2);
  const vw = page.viewportSize().width;
  if (vw >= 768) expect(box.width).toBeGreaterThan(22 * 16 + 40);
  else expect(box.width).toBeGreaterThan(vw - 2 * 24 - 2);
  // Its words are centred in it, the count bigger than the old 36px.
  const count = await note.locator("[data-note-count]").evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(count).toBeGreaterThan(36);
  const link = await note.locator("a").boundingBox();
  expect(Math.abs(link.x + link.width / 2 - (box.x + box.width / 2))).toBeLessThan(2);
});

// Revisions R11: the Instagram link is a pill box with a real hit area.
test("the Instagram link is a visible pill, at least 44x44 CSS px, in both themes", async ({ page }) => {
  await page.goto("/");
  const link = page.locator("#lens [data-lens-note] a");
  await link.scrollIntoViewIfNeeded();
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  await expect(link).toContainText(LENS_NOTE.handle);
  const box = await link.boundingBox();
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
  for (const dark of [false, true]) {
    await page.evaluate((d) => document.documentElement.classList.toggle("dark", d), dark);
    const look = await link.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { w: parseFloat(cs.borderTopWidth), color: cs.borderTopColor, radius: parseFloat(cs.borderTopLeftRadius) };
    });
    expect(look.w, `border (${dark ? "dark" : "light"})`).toBeGreaterThanOrEqual(1);
    expect(look.color).not.toMatch(/, 0\)$|rgba\(0, 0, 0, 0\)/);
    expect(look.radius).toBeGreaterThanOrEqual(20);
  }
});
