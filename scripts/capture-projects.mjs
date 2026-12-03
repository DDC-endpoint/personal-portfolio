// Project screenshots for the project cards: each live site at 1440×900,
// top of the page, saved as public/projects/<slug>.webp. sharp strips all
// metadata unless withMetadata() is called, so the output carries none. The
// "portfolio" shot comes from local dev, so `npm run dev` must be running for
// it.
//
// Usage: node scripts/capture-projects.mjs [--all-shots] [slug…]
//   (no slugs = every live card)
//
// --all-shots (V5 case studies) writes public/projects/<slug>/ instead:
// hero.webp (1440×900), phone.webp (390×844 at DPR 2 = 780×1688, when the
// case study asks for one) and page-<n>.webp (1440×900 of each path in
// CASE_STUDIES[slug].pages, resolved by pageUrl). A path with a #anchor is
// scrolled so that element sits at the top of the viewport. ai-studio sits
// behind a login and is skipped: its shots are taken by hand from a
// logged-in browser (lib/caseStudies.js). The "portfolio" project is shot from the
// live https://damiandc.com, not local dev.
//
// After any capture, run `npm run optimize-shots`: it makes the shots' sized
// copies and AVIFs (public/projects/sized, lib/shots.json), which the pages
// serve; tests/unit/shots.test.js fails until it has.
//
// A failed assertClean() (consent button, Error 1034, IP address) stops the
// run. After a partial re-run, keep only the files you meant to re-shoot
// (git checkout the rest).
//
// A page path's #fragment names the element to scroll to; when the live page
// has no such id, CASE_STUDIES[slug].anchors maps the fragment to a selector.
//
// A resolver that hands out a stale Cloudflare IP gets Error 1034, a page
// that prints this machine's public IP: never commit a shot like that (save()
// throws on "Error 1034", an IPv4 address or a consent button). Pin
// the host to a good IP for Chromium with CAPTURE_RESOLVE, e.g.
//   CAPTURE_RESOLVE="MAP www.example.org 203.0.113.10" node scripts/capture-projects.mjs example

import { chromium } from "@playwright/test";
import sharp from "sharp";
import { mkdir } from "node:fs/promises";
import { PROJECTS } from "../lib/projects.js";
import { CASE_STUDIES, pageUrl } from "../lib/caseStudies.js";

const OUT = "public/projects";
const LOCAL = "http://localhost:4224/?tier=full"; // the 3D hero, as a desktop sees it

// CAPTURE_SELF=http://localhost:4224 shoots the "portfolio" project's
// --all-shots from that origin instead of the live site (a redesign not yet
// on main), with ?tier=full so the hero shows its 3D headset.
const SELF = process.env.CAPTURE_SELF;
const urlFor = (p, path) => {
  if (!(p.self && SELF)) return pageUrl(p.href, path);
  const u = new URL(path || "/", SELF);
  u.searchParams.set("tier", "full");
  return u.href;
};

// Per-site preparation before the shot.
const PREP = {
  "aloys-travels": async (page) => {
    await page.locator('button:has-text("Reject")').first().click({ timeout: 5000 }).catch(() => {}); // "already dismissed" is fine; a banner left showing is caught by save()
    // The hero is a crossfading slideshow: wait for the next slide change,
    // then for its fade and text entrance to finish.
    const active = () => page.evaluate(() => [...document.querySelectorAll(".hero-slide")].findIndex((s) => s.classList.contains("active")));
    const start = await active();
    await page.waitForFunction(
      (i) => [...document.querySelectorAll(".hero-slide")].findIndex((s) => s.classList.contains("active")) !== i,
      start,
      { timeout: 20000 }
    );
    await page.waitForTimeout(2500);
  },
  // Its custom cursor dot rests at the screen centre, over the hero title.
  "interact-district-3220": async (page) => {
    await page.addStyleTag({ content: ".morph-cursor { display: none !important; }" });
  },
  portfolio: async (page) => {
    // No custom cursor ring, first-load cover or Next dev badge in the shot.
    await page.addStyleTag({
      content: ".cursor-ring, .cursor-dot, nextjs-portal, .intro-stamp, .morph-loader { display: none !important; }",
    });
    await page.waitForSelector('#top[data-arrival="done"]', {
      timeout: 20000,
    });
    await page.waitForTimeout(500);
  },
};

const args = process.argv.slice(2);
const allShots = args.includes("--all-shots");
const wanted = args.filter((a) => !a.startsWith("--"));
const targets = PROJECTS.filter((p) => p.status === "live" && (!wanted.length || wanted.includes(p.slug)));

const resolve = process.env.CAPTURE_RESOLVE;
const browser = await chromium.launch(resolve ? { args: [`--host-resolver-rules=${resolve}`] } : {});

const settle = async (page, slug) => {
  // A page that reserves the scrollbar's room (scrollbar-gutter: stable)
  // would show it as an empty strip down the right edge: headless Chromium
  // draws no scrollbar.
  await page.addStyleTag({ content: "html, body { scrollbar-gutter: auto !important; }" });
  if (slug === "portfolio") {
    await page.addStyleTag({
      content: ".cursor-ring, .cursor-dot, nextjs-portal, .intro-stamp, .morph-loader { display: none !important; }",
    });
  }
  if (slug === "interact-district-3220") {
    await page.addStyleTag({ content: ".morph-cursor { display: none !important; }" });
  }
  await page.waitForTimeout(4000);
  if (slug === "aloys-travels") {
    // The cookie banner: reject it wherever it shows.
    // "Already dismissed" is fine; a banner that stays is caught by save().
    await page.locator('button:has-text("Reject")').first().click({ timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(800);
  }
};

// Never write a shot that shows a consent banner, a Cloudflare error page or
// an IP address (Error 1034 prints this machine's public IP).
const assertClean = async (page, file) => {
  const consent = await page
    .locator("button:visible")
    .filter({ hasText: /^\s*(reject( all)?|accept( all)?|allow( all)?|decline|i agree|got it)\s*$/i })
    .count();
  if (consent) throw new Error(`${file}: a cookie/consent button is still showing`);
  const text = await page.evaluate(() => document.body.innerText);
  if (/Error 1034/i.test(text)) throw new Error(`${file}: Cloudflare Error 1034 page`);
  if (/\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/.test(text)) throw new Error(`${file}: an IPv4 address is on the page`);
};

const save = async (page, file) => {
  await assertClean(page, file);
  const info = await sharp(await page.screenshot()).webp({ quality: 78 }).toFile(file);
  console.log(`${file}  ${info.width}×${info.height}  ${(info.size / 1024).toFixed(0)} KB`);
};

const shootAll = async (p) => {
  const dir = `${OUT}/${p.slug}`;
  await mkdir(dir, { recursive: true });
  const c = CASE_STUDIES[p.slug];
  const home = urlFor(p, "");
  const goto = async (page, url) => {
    await page.goto(url, { waitUntil: "networkidle", timeout: 60000 });
    await settle(page, p.slug);
    const hash = new URL(url).hash.slice(1);
    if (hash) {
      // Put the target just below any fixed/sticky header; throw if it's missing.
      const found = await page.evaluate(
        ([id, selector]) => {
          const el = selector ? document.querySelector(selector) : document.getElementById(id);
          if (!el) return null;
          let header = 0;
          for (const e of document.querySelectorAll("body *")) {
            const pos = getComputedStyle(e).position;
            if (pos !== "fixed" && pos !== "sticky") continue;
            // Header-sized only: not a full-screen layer (grain, curtain, backdrop).
            if (getComputedStyle(e).pointerEvents === "none") continue;
            const r = e.getBoundingClientRect();
            if (r.height > innerHeight / 3) continue;
            if (r.top <= 1 && r.bottom > 0 && r.width >= innerWidth * 0.5) header = Math.max(header, r.bottom);
          }
          const top = el.getBoundingClientRect().top + scrollY - (header ? header + 16 : 0);
          window.scrollTo({ top: Math.max(0, top), behavior: "instant" });
          return { header: Math.round(header) };
        },
        [hash, c.anchors?.[`#${hash}`] ?? null]
      );
      if (!found) throw new Error(`${url}: no element for the anchor #${hash}`);
      console.log(`${url}  header ${found.header}px`);
      await page.waitForTimeout(1500);
    }
  };
  let page = await browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: "light" });
  await goto(page, home);
  await PREP[p.slug]?.(page);
  await save(page, `${dir}/hero.webp`);
  for (const [i, path] of (c.pages ?? []).entries()) {
    await goto(page, urlFor(p, path));
    await save(page, `${dir}/page-${i + 1}.webp`);
  }
  await page.close();
  if (c.phone) {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
      colorScheme: "light",
    });
    page = await ctx.newPage();
    await goto(page, home);
    await PREP[p.slug]?.(page);
    await save(page, `${dir}/phone.webp`);
    await ctx.close();
  }
};

try {
  for (const p of targets) {
    if (allShots) {
      if (p.slug === "ai-studio") {
        console.log("ai-studio  skipped: behind a login, shot by hand");
        continue;
      }
      await shootAll(p);
      continue;
    }
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: "light" });
    await page.goto(p.self ? LOCAL : p.href, { waitUntil: "networkidle", timeout: 60000 });
    await page.addStyleTag({ content: "html, body { scrollbar-gutter: auto !important; }" });
    await page.waitForTimeout(4000);
    await PREP[p.slug]?.(page);
    await save(page, `${OUT}/${p.slug}.webp`);
    await page.close();
  }
} finally {
  await browser.close();
}
