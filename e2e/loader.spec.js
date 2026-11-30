import { test, expect } from "@playwright/test";

// The morph loader (Phase 6 Task 7) and the entrances after the lift (Task 8).
const hero = (page) => page.locator("#top[data-hero]");
const loader = (page) => page.locator(".morph-loader");
const curtain = (page) => page.locator("[data-curtain]");
const gone = (page) => expect(loader(page)).toHaveCount(0, { timeout: 9000 });

// Records every data-arrival the hero passes through (V5, plan Task 12), from
// the first paint, when it started playing and when the curtain started to
// lift.
async function recordStates(page) {
  await page.addInitScript(() => {
    window.__states = [];
    new MutationObserver(() => {
      const s = document.querySelector("#top[data-hero]")?.getAttribute("data-arrival");
      if (s && window.__states.at(-1) !== s) {
        window.__states.push(s);
        if (s === "playing") window.__playAt = performance.now();
      }
      if (document.querySelector("[data-curtain]")?.dataset.curtain === "lifting" && window.__liftAt === undefined) window.__liftAt = performance.now();
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ["data-arrival", "data-curtain"], childList: true });
  });
}

test("the loader is in the server HTML on every page, hidden from screen readers", async ({ request }) => {
  for (const path of ["/", "/portfolio", "/services", "/privacy"]) {
    const html = await (await request.get(path)).text();
    expect(html, path).toContain("morph-loader");
    expect(html, path).toMatch(/<div[^>]*data-curtain="intro"[^>]*aria-hidden="true"/);
  }
});

test("full load: solid blob, no number in it, LOADING NNN% to 100, the status and the name", async ({ page }) => {
  await page.goto("/services");
  const progress = loader(page).locator("[data-progress]");
  await expect(progress).toHaveText(/^LOADING \d{3}%$/);
  await expect.poll(async () => Number((await progress.textContent()).slice(8, 11)), { timeout: 4000 }).toBeGreaterThan(0);
  await expect(loader(page).locator("[data-blob]")).toHaveCSS("fill-opacity", "1");
  expect(await loader(page).locator("[data-orb]").evaluate((el) => /\d/.test(el.textContent))).toBe(false);
  await expect(progress).toHaveText("LOADING 100%", { timeout: 6000 });
  const name = loader(page).locator("[data-name]");
  await expect(name).toHaveText("DAMIAN DE CRUZ");
  await expect(name).toHaveCSS("font-weight", "400");
  await expect(loader(page).locator("[data-status]")).toHaveText("P1 · ONLINE — BUILDING WEBSITES");
  expect(await loader(page).evaluate((el) => el.textContent.includes("°"))).toBe(false);
  await gone(page);
  await expect(page.locator("#top").first()).toBeVisible();
});

test("the loader's text is in the server HTML, readable without JS", async ({ request }) => {
  const html = await (await request.get("/services")).text();
  expect(html).toContain("DAMIAN");
  expect(html).toMatch(/>BUILDING<[^]*>WEBSITES</);
  expect(html).toMatch(/data-progress[^>]*>LOADING 000%</);
  expect(html).not.toContain("°");
});

// Samples every animation frame while the wipe runs (a run's start is
// data-run="running", its end "done"). A gap is a frame where some line still
// has unrevealed characters but no block is visible; `adjacency` is a frame
// where the visible block is more than one character from the reveal edge.
// `tail` counts frames after the block has left the last line, with the
// noise still resolving (by design, as in the headings).
async function sampleWipe(page) {
  await page.addInitScript(() => {
    const out = (window.__wipe = { frames: 0, gaps: [], adjacency: [], tail: 0, ran: false });
    const tick = () => {
      const root = document.querySelector(".morph-loader");
      const run = root?.dataset.run;
      if (run === "running") {
        out.ran = true;
        out.frames++;
        const lines = [...root.querySelectorAll("[data-wipe-text]")].map((l) => [...l.querySelectorAll(".ml-part")].filter((p) => p.querySelector(".ml-real").offsetWidth > 0));
        const sums = lines.map((parts) => ({
          rev: parts.reduce((n, p) => n + p.querySelector(".ml-ov").textContent.length, 0),
          len: parts.reduce((n, p) => n + p.querySelector(".ml-real").textContent.length, 0),
        }));
        const visible = lines.flat().filter((p) => p.querySelector(".ml-block").style.visibility === "visible");
        const unrevealed = sums.some((x) => x.rev < x.len);
        if (unrevealed && !visible.length) out.gaps.push({ frame: out.frames, sums });
        if (!unrevealed && sums.some(() => root.querySelector(".ml-ov")) && [...root.querySelectorAll(".ml-ov")].some((o) => o.textContent) && !visible.length) out.tail++;
        for (const p of visible) {
          const w = p.querySelector(".ml-real").offsetWidth, n = p.querySelector(".ml-real").textContent.length;
          const edge = (p.querySelector(".ml-ov").textContent.length * w) / n;
          const x = new DOMMatrixReadOnly(getComputedStyle(p.querySelector(".ml-block")).transform).m41;
          if (Math.abs(x - edge) > w / n) out.adjacency.push({ frame: out.frames, x, edge });
        }
      }
      if (run !== "done") requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

test("the wipe's block is visible, at the reveal edge, in every frame it is revealing (full load and reload)", async ({ page }) => {
  await sampleWipe(page);
  for (const load of [() => page.goto("/services"), () => page.reload()]) {
    await load();
    await page.waitForFunction(() => document.querySelector(".morph-loader")?.dataset.run === "done", null, { timeout: 12000 });
    const w = await page.evaluate(() => window.__wipe);
    expect(w.ran).toBe(true);
    expect(w.frames).toBeGreaterThan(10);
    expect(w.gaps).toEqual([]);
    expect(w.adjacency).toEqual([]);
    // The noise resolves a little after the block leaves the last line (by
    // design), and only a little: ~8–18 frames of a 33–74 frame run here.
    expect(w.tail).toBeGreaterThan(0);
    expect(w.tail).toBeLessThan(w.frames / 2);
  }
});

test("on a 320 px phone the status stays at 9 px or more, inside the middle panel with 6 px to each seam", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/services");
  await page.waitForFunction(() => document.querySelector(".morph-loader")?.dataset.run === "done", null, { timeout: 12000 });
  const r = await page.evaluate(() => {
    const root = document.querySelector(".morph-loader");
    const panel = root.getBoundingClientRect();
    const st = root.querySelector("[data-status]");
    const parts = [...st.querySelectorAll(".ml-part")].filter((p) => p.offsetWidth);
    const boxes = parts.map((p) => p.getBoundingClientRect());
    return {
      size: parseFloat(getComputedStyle(st).fontSize),
      left: Math.min(...boxes.map((b) => b.left)) - panel.left,
      right: panel.right - Math.max(...boxes.map((b) => b.right)),
      lines: new Set(boxes.map((b) => Math.round(b.top))).size,
    };
  });
  expect(r.size).toBeGreaterThanOrEqual(9);
  expect(r.left).toBeGreaterThanOrEqual(6);
  expect(r.right).toBeGreaterThanOrEqual(6);
  expect(r.lines).toBe(3);
});

test("the loader lifts with the middle panel", async ({ page }) => {
  await page.goto("/services");
  await expect(curtain(page)).toHaveAttribute("data-curtain", "lifting", { timeout: 8000 });
  const sample = () =>
    page.evaluate(() => ({
      loader: document.querySelector(".morph-loader [data-name]").getBoundingClientRect().top,
      panel: document.querySelector('[data-panel="2"]').getBoundingClientRect().top,
    }));
  const a = await sample();
  await page.waitForTimeout(250);
  const b = await sample();
  expect(b.panel).toBeLessThan(a.panel);
  // They move together.
  expect(Math.abs(b.loader - a.loader - (b.panel - a.panel))).toBeLessThan(4);
  await gone(page);
});

test("a reload in the same session is short; a new session is full", async ({ page, browser }) => {
  await page.goto("/services");
  await gone(page);
  await page.reload();
  await expect(loader(page)).toHaveCount(1);
  await expect(loader(page).locator("[data-orb]")).toBeVisible();
  await expect(loader(page).locator("[data-progress]")).toBeHidden();
  await expect(loader(page).locator("[data-name]")).toBeVisible();
  // Short: the curtain is lifting well before a full load's 1.2 s minimum,
  // plus at most the 1.5 s the lift waits for the main thread to keep up
  // (PageTransitions → settled), which the dev server's slow frames reach.
  const t0 = Date.now();
  await expect(curtain(page)).toHaveAttribute("data-curtain", "lifting", { timeout: 5000 });
  expect(Date.now() - t0).toBeLessThan(3500);
  await gone(page);

  const fresh = await browser.newContext();
  const other = await fresh.newPage();
  await other.goto("/services");
  await expect(other.locator(".morph-loader [data-orb]")).toBeVisible();
  await fresh.close();
});

test("a slow hero photo holds the count at 96", async ({ page }) => {
  await page.route("**/hero/hoodie@*", async (r) => {
    await new Promise((res) => setTimeout(res, 2200));
    await r.continue().catch(() => {});
  });
  // The photo is an <img>, so "load" waits for it: sample before then.
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.querySelector(".morph-loader [data-progress]") && performance.now() > 1900, null, { timeout: 8000 });
  const n = Number((await loader(page).locator("[data-progress]").textContent()).slice(8, 11));
  expect(n).toBeGreaterThan(0);
  expect(n).toBeLessThanOrEqual(96);
  await gone(page);
});

test("reduced motion: no curtain, no loader, no arrival", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await recordStates(page);
  await page.goto("/");
  await expect(curtain(page)).toBeHidden();
  await expect(hero(page)).toHaveAttribute("data-arrival", "done", { timeout: 10000 });
  expect(await page.evaluate(() => window.__states)).not.toContain("playing");
});

test("forced colours: no curtain, no arrival", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await recordStates(page);
  await page.goto("/");
  await expect(curtain(page)).toBeHidden();
  await expect(hero(page)).toHaveAttribute("data-arrival", "done", { timeout: 10000 });
  expect(await page.evaluate(() => window.__states)).not.toContain("playing");
});

test("without JS there's no loader", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/");
  await expect(curtain(page)).toBeHidden();
  await expect(page.locator("#top [data-hero-lede]")).toBeVisible();
  await context.close();
});

test("the first paint already has the curtain covering, flat (no change when scripts arrive)", async ({ page }) => {
  await page.route("**/_next/static/chunks/**", async (route) => {
    if (route.request().url().endsWith(".css")) return route.continue();
    await new Promise((r) => setTimeout(r, 4000));
    return route.continue().catch(() => {});
  });
  await page.goto("/services", { waitUntil: "domcontentloaded" });
  await expect(curtain(page)).toHaveAttribute("data-curtain", "intro");
  const r = await page.locator('[data-panel="2"]').evaluate((el) => {
    const b = el.getBoundingClientRect();
    return { top: b.top, covers: b.bottom >= innerHeight - 0.1, filter: getComputedStyle(el).filter };
  });
  expect(r).toEqual({ top: 0, covers: true, filter: "none" });
});

// A slow link: the count rises from the first paint, before any script of the
// bundle has run (lib/loader.js → firstPaintCount), and never past 96; the
// loader then takes it over and the curtain lifts at 100 (2026-10-29).
test("the count rises before the scripts arrive, and the curtain holds until 100", async ({ page }) => {
  await page.route("**/_next/static/chunks/**", async (route) => {
    if (route.request().url().endsWith(".css")) return route.continue();
    await new Promise((r) => setTimeout(r, 4000));
    return route.continue().catch(() => {});
  });
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      const c = document.querySelector("[data-curtain]");
      new MutationObserver(() => {
        if (c.dataset.curtain === "lifting" && window.__countAtLift === undefined) window.__countAtLift = document.querySelector("[data-progress]")?.textContent;
      }).observe(c, { attributes: true, attributeFilter: ["data-curtain"] });
    });
  });
  await page.goto("/services", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);
  const before = await page.evaluate(() => ({ count: Number(document.querySelector("[data-progress]").textContent.slice(8, 11)), hydrated: document.documentElement.dataset.transitions === "ready" }));
  expect(before.hydrated).toBe(false);
  expect(before.count).toBeGreaterThan(20);
  expect(before.count).toBeLessThanOrEqual(96);
  await expect(curtain(page)).toHaveAttribute("data-curtain", "idle", { timeout: 15000 });
  expect(await page.evaluate(() => window.__countAtLift)).toBe("LOADING 100%");
});

test("the failsafe hides it if scripts never run", async ({ page }) => {
  test.setTimeout(60_000);
  await page.route("**/_next/static/chunks/**", async (route) => {
    if (route.request().url().endsWith(".css")) return route.continue();
    await new Promise((r) => setTimeout(r, 20000));
    return route.continue().catch(() => {});
  });
  await page.goto("/services", { waitUntil: "domcontentloaded" });
  await expect(curtain(page)).toBeVisible();
  await expect(curtain(page)).toBeHidden({ timeout: 17000 });
});

test("a hidden tab gets the finished hero", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(document, "visibilityState", { get: () => "hidden" });
    Object.defineProperty(document, "hidden", { get: () => true });
  });
  await recordStates(page);
  await page.goto("/");
  await expect(hero(page)).toHaveAttribute("data-arrival", "done", { timeout: 10000 });
  expect(await page.evaluate(() => window.__states)).not.toContain("playing");
});

test("landing below the hero gets the finished hero", async ({ page }) => {
  await recordStates(page);
  await page.goto("/#about");
  await expect(hero(page)).toHaveAttribute("data-arrival", "done", { timeout: 10000 });
  expect(await page.evaluate(() => window.__states)).not.toContain("playing");
});

test("/services' and /portfolio's headings wait for the lift", async ({ page }) => {
  for (const [path, sel] of [["/services", "#top h1 > *"], ["/portfolio", "h1 > [aria-hidden]"]]) {
    await page.addInitScript((sel) => {
      new MutationObserver(() => {
        if (document.querySelector("[data-curtain]")?.dataset.curtain !== "lifting" || window.__atLift !== undefined) return;
        const el = document.querySelector(sel);
        if (el) window.__atLift = { opacity: getComputedStyle(el).opacity, transform: getComputedStyle(el).transform, visibility: getComputedStyle(el).visibility };
      }).observe(document, { subtree: true, attributes: true, attributeFilter: ["data-curtain"] });
    }, sel);
    await page.goto(path);
    await gone(page);
    const at = await page.evaluate(() => window.__atLift);
    expect(at, path).toBeTruthy();
    // /portfolio's heading is a WipeLines (V5): hidden by visibility until it plays.
    expect(at.opacity === "0" || at.transform !== "none" || at.visibility === "hidden", `${path}: ${JSON.stringify(at)}`).toBe(true);
    await expect(page.locator(sel).first()).toHaveCSS("opacity", "1", { timeout: 4000 });
    await expect(page.locator(sel).first()).toHaveCSS("visibility", "visible", { timeout: 6000 });
  }
});

// Timing-dependent: an unminified dev build under parallel workers is
// occasionally slow enough to miss a frame they sample. Only these retry.
test.describe("every load (timing-dependent)", () => {
  test.describe.configure({ retries: 2 });

  // The photo is covered (the wipe's ivory cover) until the arrival, on a
  // reload and on a change to Home: never shown bare and then covered.
  test("the photo stays covered until its wipe, on a reload or a change to Home", async ({ page }) => {
    const sample = () => {
      window.__bareBefore = false;
      const tick = () => {
        const h = document.querySelector("#top[data-hero]");
        const cover = h?.querySelector("[data-hero-cover]"), img = h?.querySelector("[data-hero-photo]");
        if (h && !h.dataset.arrival && cover && img && cover.getBoundingClientRect().width < img.getBoundingClientRect().width * 0.99) window.__bareBefore = true;
        if (h?.dataset.arrival !== "done") requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };
    const check = async () => {
      await expect(hero(page)).toHaveAttribute("data-arrival", "done", { timeout: 12000 });
      expect(await page.evaluate(() => window.__bareBefore)).toBe(false);
    };
    await page.addInitScript(sample);
    await page.goto("/");
    await gone(page);
    await page.reload();
    await check();
    await page.goto("/services");
    await expect(curtain(page)).toHaveAttribute("data-curtain", "idle", { timeout: 9000 });
    await page.evaluate(sample);
    await page.evaluate(() => document.querySelector('#site-menu nav a[href="/"]').click());
    await check();
  });

  test("the arrival starts after the curtain lifts, on a first load and a reload", async ({ page }) => {
    await recordStates(page);
    for (const load of [() => page.goto("/"), () => page.reload()]) {
      await load();
      await expect(hero(page)).toHaveAttribute("data-arrival", "done", { timeout: 10000 });
      const { playAt, liftAt, states } = await page.evaluate(() => ({ playAt: window.__playAt, liftAt: window.__liftAt, states: window.__states }));
      expect(states.slice(0, 2)).toEqual(["playing", "done"]);
      // The arrival starts as the panels clear, never while they still cover.
      expect(liftAt).toBeDefined();
      expect(playAt).toBeGreaterThan(liftAt);
    }
  });

  test("the name is below its line before the lift and rises after it", async ({ page }) => {
    await page.addInitScript(() => {
      new MutationObserver(() => {
        if (document.querySelector("[data-curtain]")?.dataset.curtain !== "lifting" || window.__nameAtLift) return;
        const word = document.querySelector("#top h1 span.inline-block");
        if (word) window.__nameAtLift = getComputedStyle(word).transform;
      }).observe(document, { subtree: true, attributes: true, attributeFilter: ["data-curtain"] });
    });
    for (const load of [() => page.goto("/"), () => page.reload()]) {
      await load();
      await gone(page);
      const t = await page.evaluate(() => window.__nameAtLift);
      expect(Number(t.match(/^matrix\(1, 0, 0, 1, 0, (-?[\d.]+)\)$/)?.[1])).toBeGreaterThan(1);
      await expect(page.locator("#top h1 span.inline-block").first()).toHaveCSS("transform", /^(none|matrix\(1, 0, 0, 1, 0, 0\))$/, { timeout: 4000 });
      await page.evaluate(() => (window.__nameAtLift = undefined));
    }
  });

  test("the hero entrance never shifts layout", async ({ page }) => {
    await page.addInitScript(() => {
      window.__cls = 0;
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) if (!e.hadRecentInput) window.__cls += e.value;
      }).observe({ type: "layout-shift", buffered: true });
    });
    await page.goto("/");
    await expect(hero(page)).toHaveAttribute("data-arrival", "playing", { timeout: 10000 });
    await expect(hero(page)).toHaveAttribute("data-arrival", "done", { timeout: 5000 });
    expect(await page.evaluate(() => window.__cls)).toBeLessThan(0.01);
  });
});
