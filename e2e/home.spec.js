import { test, expect } from "@playwright/test";
import { trackErrors } from "./helpers";

test("home renders with no errors", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/");
  await expect(page.locator("h1")).toContainText("Damian");
  expect(errors).toEqual([]);
});

test("marquee is gone", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("✦")).toHaveCount(0);
  const next = await page.locator("main > #top").evaluate((el) => el.nextElementSibling?.id);
  expect(next).toBe("about");
});

test("reduced motion hydrates cleanly and keeps the saved theme", async ({ page }) => {
  // A hydration mismatch makes React rebuild the document from <html> down,
  // wiping the classes the pre-paint theme script set (dark, js).
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => localStorage.setItem("theme", "dark"));
  const errors = trackErrors(page);
  for (const path of ["/", "/services"]) {
    await page.goto(path);
    await page.waitForTimeout(2000);
    const cls = await page.evaluate(() => document.documentElement.className);
    expect(cls, path).toContain("dark");
    expect(cls, path).toContain("js");
  }
  expect(errors).toEqual([]);
});

// Some browser extensions inject a <script> into <head> before React loads.
// React skips unexpected nodes there, unless it can mistake one for a script
// of ours: so the page renders no scripts of its own in <head>. This injects
// one after every script the parser adds to <head>, so every position is hit.
test("a script injected into <head> doesn't break hydration", async ({ page }) => {
  await page.addInitScript(() => {
    const ours = new WeakSet();
    const mo = new MutationObserver((records) => {
      for (const r of records)
        for (const node of r.addedNodes) {
          if (node.nodeName !== "SCRIPT" || node.parentNode !== document.head || ours.has(node)) continue;
          const s = document.createElement("script");
          s.src = URL.createObjectURL(new Blob([""], { type: "text/javascript" }));
          ours.add(s);
          node.after(s);
        }
    });
    mo.observe(document, { childList: true, subtree: true });
    addEventListener("DOMContentLoaded", () => setTimeout(() => mo.disconnect(), 0));
  });
  const errors = trackErrors(page);
  await page.goto("/");
  await page.waitForTimeout(1500);
  expect(errors.filter((e) => /hydrat|didn't match/i.test(e))).toEqual([]);
});

test("structured data is still on the page", async ({ page }) => {
  await page.goto("/");
  const types = await page
    .locator('script[type="application/ld+json"]')
    .evaluateAll((els) => els.flatMap((el) => JSON.parse(el.textContent)["@graph"].map((n) => n["@type"])));
  expect(types.sort()).toEqual(["Organization", "Person", "ProfilePage", "WebSite"]);
});

test("the sections run in the V5 order, with no Contact (it lives in the footer), and Leadership and Résumé are gone", async ({ page }) => {
  await page.goto("/");
  const ids = await page.locator("main > section[id]").evaluateAll((els) => els.map((el) => el.id));
  expect(ids).toEqual(["top", "about", "work", "skills", "timeline", "lens"]);
  await expect(page.locator("#leadership, #resume, #contact")).toHaveCount(0);
  await expect(page.getByText("Want the long form")).toHaveCount(0);
});

test("the footer is the page's contentinfo landmark, outside <main>", async ({ page }) => {
  for (const path of ["/", "/portfolio", "/services", "/privacy"]) {
    await page.goto(path);
    await expect(page.locator("main footer"), path).toHaveCount(0);
    await expect(page.locator("body > footer"), path).toHaveCount(1);
    await expect(page.getByRole("contentinfo"), path).toHaveCount(1);
  }
});

// About's manifesto is one WipeLines that waits for the hero's "ddc:handoff"
// (Task 15), with no failsafe: a reader resting mid-hero-exit has its first
// line in view, and it must not wipe before the handoff.
const manifesto = (page) => page.locator("#about [data-handoff-target]");
const settled = (page) => expect(page.locator("[data-curtain]")).toHaveAttribute("data-curtain", "idle", { timeout: 20_000 });

test("the manifesto is the handoff target, in the server HTML", async ({ request }) => {
  const html = await (await request.get("/")).text();
  expect(html).toMatch(/<p[^>]*data-handoff-target[^>]*data-wipe="idle"|<p[^>]*data-wipe="idle"[^>]*data-handoff-target/);
});

test("the manifesto stays idle until ddc:handoff, even in view past the 6 s failsafe", async ({ page }) => {
  await page.goto("/");
  await settled(page);
  // Mid hero-exit (p 0.6): About's first line is in view, the handoff point (0.85) is not reached.
  const y = await page.evaluate(() => Math.round(document.getElementById("top").offsetHeight * 0.6));
  await page.evaluate((y) => window.scrollTo(0, y), y);
  await expect(manifesto(page)).toBeInViewport();
  await page.waitForTimeout(7500);
  await expect(manifesto(page)).toHaveAttribute("data-wipe", "idle");
  // The handoff plays it.
  await page.evaluate(() => window.scrollTo(0, Math.round(document.getElementById("top").offsetHeight * 0.9)));
  await expect(manifesto(page)).toHaveAttribute("data-wipe", /running|done/, { timeout: 5000 });
  await expect(manifesto(page)).toHaveAttribute("data-wipe", "done", { timeout: 15_000 });
});

test("scrolling to About brings the first wipe to done", async ({ page }) => {
  await page.goto("/");
  await settled(page);
  await page.evaluate(() => document.getElementById("about").scrollIntoView());
  await expect(page.locator("#about [data-wipe]").first()).toHaveAttribute("data-wipe", "done", { timeout: 15_000 });
});

test("loading /#about starts the manifesto", async ({ page }) => {
  await page.goto("/#about");
  await expect(page.locator("#about [data-wipe]").first()).toHaveAttribute("data-wipe", "done", { timeout: 25_000 });
});

test("reduced motion: the manifesto is just there", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(manifesto(page)).toHaveAttribute("data-wipe", "done");
  await expect(manifesto(page)).toContainText("creative technologist");
});

test.describe("no JS", () => {
  test.use({ javaScriptEnabled: false });
  test("the manifesto and About's columns read", async ({ page }) => {
    await page.goto("/");
    await expect(manifesto(page)).toBeVisible();
    await expect(page.locator("#about h3", { hasText: "What I build" })).toBeVisible();
    await expect(page.locator("#about h3", { hasText: "How I work" })).toBeVisible();
  });
});
