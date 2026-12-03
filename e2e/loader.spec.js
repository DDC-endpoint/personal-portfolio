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

// The count inside the blob: three digit cells, read as one string.
const countText = (page) => page.evaluate(() => [...document.querySelectorAll(".morph-loader [data-digit]")].map((d) => d.textContent).join(""));

test("full load: a solid blob with a white 3-digit count from 001 to 100, then the name and the status; no progress line", async ({ page }) => {
  // The count's box and each digit cell's width, every frame, to the end.
  await page.addInitScript(() => {
    const out = (window.__count = { texts: [], widths: new Set(), cells: new Set() });
    const tick = () => {
      const c = document.querySelector(".morph-loader [data-count]");
      if (c) {
        const cells = [...c.querySelectorAll("[data-digit]")];
        out.texts.push(cells.map((d) => d.textContent).join(""));
        out.widths.add(c.getBoundingClientRect().width.toFixed(1));
        for (const d of cells) out.cells.add(d.getBoundingClientRect().width.toFixed(1));
      }
      if (document.querySelector(".morph-loader")?.dataset.phase !== "done") requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.goto("/services");
  const count = loader(page).locator("[data-count]");
  await expect(count).toBeVisible();
  await expect(loader(page).locator("[data-digit]")).toHaveCount(3);
  await expect(loader(page).locator("[data-progress]")).toHaveCount(0);
  expect(await loader(page).evaluate((el) => el.textContent.includes("LOADING"))).toBe(false);
  await expect(loader(page).locator("[data-blob]")).toHaveCSS("fill-opacity", "1");
  await expect(count).toHaveCSS("color", "rgb(255, 255, 255)");
  await expect(count).toHaveCSS("font-variant-numeric", "tabular-nums");
  await expect.poll(async () => Number(await countText(page)), { timeout: 4000 }).toBeGreaterThan(1);
  await expect.poll(() => countText(page), { timeout: 6000 }).toBe("100");
  await page.waitForFunction(() => document.querySelector(".morph-loader")?.dataset.phase === "done", null, { timeout: 8000 });
  const seen = await page.evaluate(() => ({ texts: window.__count.texts, widths: [...window.__count.widths].map(Number), cells: [...window.__count.cells].map(Number) }));
  expect(seen.texts.length).toBeGreaterThan(10);
  for (const t of seen.texts) expect(t).toMatch(/^(?!000)[0-9]{3}$/);
  expect(Math.min(...seen.texts.map(Number))).toBeGreaterThanOrEqual(1);
  expect(seen.texts.at(-1)).toBe("100");
  // Nothing shifts: the box and every cell keep their width (+/-0.5 px).
  expect(Math.max(...seen.widths) - Math.min(...seen.widths)).toBeLessThanOrEqual(0.5);
  expect(Math.max(...seen.cells) - Math.min(...seen.cells)).toBeLessThanOrEqual(0.5);
  const name = loader(page).locator("[data-name]");
  await expect(name).toHaveText("DAMIAN DE CRUZ");
  await expect(name).toHaveCSS("font-weight", "400");
  await expect(loader(page).locator("[data-status]")).toHaveText("P1 · ONLINE — BUILDING WEBSITES");
  expect(await loader(page).evaluate((el) => el.textContent.includes("°"))).toBe(false);
  await gone(page);
  await expect(page.locator("#top").first()).toBeVisible();
});

test("the loader's text is in the server HTML, readable without JS, with the count at 001", async ({ request }) => {
  const html = await (await request.get("/services")).text();
  expect(html).toContain("DAMIAN");
  expect(html).toMatch(/>BUILDING<[^]*>WEBSITES</);
  expect(html).toMatch(/data-count[^]*?data-digit[^>]*>0<[^]*?data-digit[^>]*>0<[^]*?data-digit[^>]*>1</);
  expect(html).not.toContain("data-progress");
  expect(html).not.toContain("LOADING");
  expect(html).not.toContain("°");
});

// Samples every animation frame while the decode runs (a run's start is
// data-run="running", its end "done"). The name and the status are mono text,
// so they decode: noise characters resolving left to right, no wipe block, and
// the part's box never changes width (monospace).
async function sampleDecode(page) {
  await page.addInitScript(() => {
    const out = (window.__decode = { frames: 0, noisy: 0, blocks: 0, bad: [], widths: new Set(), ran: false });
    const NOISE = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#$%&@*+=<>/\\";
    const tick = () => {
      const root = document.querySelector(".morph-loader");
      const run = root?.dataset.run;
      if (run === "running") {
        out.ran = true;
        out.frames++;
        out.blocks += root.querySelectorAll("[data-wipe-block]").length;
        for (const line of root.querySelectorAll("[data-decode-text]")) {
          const real = [...line.querySelectorAll(".ml-real")].map((r) => r.textContent).join("").replace(/ /g, "");
          const shown = [...line.querySelectorAll(".ml-ov")].map((o) => o.textContent).join("").replace(/ /g, "");
          if (shown.length > real.length) out.bad.push({ real, shown });
          for (let i = 0; i < shown.length; i++) if (shown[i] !== real[i] && !NOISE.includes(shown[i])) out.bad.push({ real, shown });
          if (shown && shown !== real) out.noisy++;
        }
        for (const p of root.querySelectorAll("[data-name] .ml-part")) out.widths.add(p.getBoundingClientRect().width.toFixed(1));
      }
      if (run !== "done") requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

test("the name and the status decode (noise resolving to the letters, no wipe block), on a full load and a reload", async ({ page }) => {
  await sampleDecode(page);
  for (const load of [() => page.goto("/services"), () => page.reload()]) {
    await load();
    // The reload shows the blob, and the decode.
    await expect(loader(page).locator("[data-orb]")).toBeVisible();
    await page.waitForFunction(() => document.querySelector(".morph-loader")?.dataset.run === "done", null, { timeout: 12000 });
    const w = await page.evaluate(() => ({ ...window.__decode, widths: [...window.__decode.widths] }));
    expect(w.ran).toBe(true);
    expect(w.frames).toBeGreaterThan(5);
    expect(w.noisy).toBeGreaterThan(0);
    expect(w.blocks).toBe(0);
    expect(w.bad).toEqual([]);
    // Monospace: noise never changes a part's width (two parts: DAMIAN, DE CRUZ).
    expect(w.widths.length).toBeLessThanOrEqual(2);
    await expect(loader(page).locator("[data-name]")).toHaveText("DAMIAN DE CRUZ");
    await expect(loader(page).locator("[data-status]")).toHaveText("P1 · ONLINE — BUILDING WEBSITES");
    await page.evaluate(() => (window.__decode.ran = false));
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
  // The reload is the blob and the decode, with no count in it.
  await expect(loader(page).locator("[data-count]")).toBeHidden();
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
  await page.waitForFunction(() => document.querySelector(".morph-loader [data-digit]") && performance.now() > 1900, null, { timeout: 8000 });
  const n = Number(await countText(page));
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
        if (c.dataset.curtain === "lifting" && window.__countAtLift === undefined) window.__countAtLift = [...document.querySelectorAll(".morph-loader [data-digit]")].map((d) => d.textContent).join("");
      }).observe(c, { attributes: true, attributeFilter: ["data-curtain"] });
    });
  });
  await page.goto("/services", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);
  const before = await page.evaluate(() => ({ count: Number([...document.querySelectorAll(".morph-loader [data-digit]")].map((d) => d.textContent).join("")), hydrated: document.documentElement.dataset.transitions === "ready" }));
  expect(before.hydrated).toBe(false);
  expect(before.count).toBeGreaterThan(20);
  expect(before.count).toBeLessThanOrEqual(96);
  await expect(curtain(page)).toHaveAttribute("data-curtain", "idle", { timeout: 15000 });
  expect(await page.evaluate(() => window.__countAtLift)).toBe("100");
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

  // The photo is covered (the page-coloured cover) until the arrival starts
  // its rise, on a reload and on a change to Home: never shown bare in place
  // and then raised from below.
  test("the photo stays covered until its rise, on a reload or a change to Home", async ({ page }) => {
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
