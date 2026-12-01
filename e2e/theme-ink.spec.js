import { test, expect } from "@playwright/test";
import { trackErrors } from "./helpers";

// The theme switch is a CRT channel flick (ThemeToggle + globals.css
// html.crt-switch): the old page collapses into a bright line, a frame of
// static, then the new theme springs open. All View Transition pseudos, blue
// and white only, 450 ms. Reduced motion is an instant cut.

const PSEUDOS = ["::view-transition", "::view-transition-group(root)", "::view-transition-old(root)", "::view-transition-new(root)"];
// From md the toggle is in the bar (revisions R1); on phones it's in the
// menu, which this opens first if it's closed.
const TOGGLE = /Switch to (dark|light) mode/;
async function toggle(page) {
  const inBar = page.locator("header").getByRole("button", { name: TOGGLE });
  if (await inBar.isVisible()) return inBar;
  // next dev's badge (bottom right) can sit over the menu's toggle; it isn't the site.
  await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
  const button = page.locator('header button[aria-controls="site-menu"]');
  if ((await button.getAttribute("aria-expanded")) !== "true") await button.click();
  return page.locator("#site-menu").getByRole("button", { name: TOGGLE });
}
const settle = (page) =>
  page.waitForFunction(() => document.querySelector("[data-curtain]")?.dataset.curtain === "idle", null, { timeout: 60_000 });
// The flick's animations, by pseudo-element.
const flick = (page) =>
  page.evaluate(
    (ps) =>
      Object.fromEntries(
        document
          .getAnimations()
          .filter((a) => ps.includes(a.effect?.pseudoElement))
          .map((a) => [a.effect.pseudoElement, { name: a.animationName, ms: a.effect.getTiming().duration, kf: a.effect.getKeyframes() }])
      ),
    PSEUDOS
  );
const flickRunning = (page) =>
  page.waitForFunction((p) => document.getAnimations().some((a) => a.effect?.pseudoElement === p), "::view-transition-new(root)");

test("the toggle plays the CRT flick (collapse, line, static, spring open), then cleans up", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/");
  await settle(page);
  const children = await page.evaluate(() => document.documentElement.children.length);

  await (await toggle(page)).click();
  await flickRunning(page);
  const f = await flick(page);
  expect(await page.evaluate(() => document.documentElement.className)).toContain("crt-switch");
  // All four parts run on the one 450 ms clock.
  expect(Object.keys(f).sort()).toEqual([...PSEUDOS].sort());
  for (const p of PSEUDOS) expect(f[p].ms).toBe(450);
  const scaleY = (k) => {
    const m = /scale\(([\d.]+)(?:,\s*([\d.]+))?\)/.exec(k.transform || "");
    return m ? parseFloat(m[2] ?? m[1]) : null;
  };
  // The old page collapses to a line (scaleY ≤ 0.01) and goes white as it does.
  const old = f["::view-transition-old(root)"].kf;
  expect(Math.min(...old.map(scaleY).filter((v) => v !== null))).toBeLessThanOrEqual(0.01);
  expect(old.some((k) => /contrast\(0\)/.test(k.filter))).toBe(true);
  // The new one opens from the line and overshoots before it settles at 1.
  const nu = f["::view-transition-new(root)"].kf;
  const ys = nu.map(scaleY).filter((v) => v !== null);
  expect(ys[0]).toBeLessThanOrEqual(0.01);
  expect(Math.max(...ys)).toBeGreaterThan(1);
  expect(ys.at(-1)).toBe(1);
  // The line blooms (an electric glow on the group) and the static is a
  // background on the tube behind the snapshots, shown only mid-flick.
  expect(f["::view-transition-group(root)"].kf.some((k) => /drop-shadow/.test(k.filter))).toBe(true);
  const tube = f["::view-transition"].kf;
  expect(tube.some((k) => /url\(/.test(k.backgroundImage))).toBe(true);
  expect(tube[0].backgroundImage).toBe("none");
  expect(tube.at(-1).backgroundImage).toBe("none");

  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  await expect(page.locator("html")).not.toHaveClass(/crt-switch/, { timeout: 4000 });
  expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("dark");
  // Nothing left behind: no pseudo animations, no extra layers on <html>.
  expect(Object.keys(await flick(page))).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.children.length)).toBe(children);

  await (await toggle(page)).click();
  await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
  await expect(page.locator("html")).not.toHaveClass(/crt-switch/, { timeout: 4000 });
  expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("light");
  expect(Object.keys(await flick(page))).toEqual([]);
  expect(errors).toEqual([]);
});

// Damian: no red anywhere, blue and white only. Every colour the flick paints
// (the tube, the bloom, the scanlines, the static's SVG) has blue as its
// largest channel or is a grey/white.
test("the flick is blue and white only", async ({ page }) => {
  await page.goto("/");
  await settle(page);
  await (await toggle(page)).click();
  await flickRunning(page);
  const colours = await page.evaluate((ps) => {
    const text = [];
    for (const a of document.getAnimations().filter((a) => ps.includes(a.effect?.pseudoElement))) text.push(JSON.stringify(a.effect.getKeyframes()));
    text.push(getComputedStyle(document.documentElement, "::view-transition").backgroundColor);
    text.push(decodeURIComponent(getComputedStyle(document.documentElement).getPropertyValue("--crt-noise")));
    text.push(getComputedStyle(document.documentElement).getPropertyValue("--splash-red"));
    const all = text.join(" ");
    const rgb = [...all.matchAll(/rgba?\((\d+)[ ,]+(\d+)[ ,]+(\d+)/g)].map((m) => m.slice(1, 4).map(Number));
    const hex = [...all.matchAll(/#([0-9a-f]{6})\b/gi)].map((m) => [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)));
    // The static's colour matrix: its R, G, B constants (white specks, blue cast).
    const matrix = /values='([^']+)'/.exec(all)?.[1].split(/\s+/).map(Number);
    return { list: [...rgb, ...hex], matrix: matrix && [matrix[4], matrix[9], matrix[14]], red: text.at(-1).trim() };
  }, PSEUDOS);
  expect(colours.red).toBe("");
  expect(colours.list.length).toBeGreaterThan(3);
  for (const [r, g, b] of colours.list) {
    expect(r, `rgb(${r}, ${g}, ${b})`).toBeLessThanOrEqual(b);
    expect(g, `rgb(${r}, ${g}, ${b})`).toBeLessThanOrEqual(b);
  }
  const [r, g, b] = colours.matrix;
  expect(r).toBeLessThanOrEqual(b);
  expect(g).toBeLessThanOrEqual(b);
});

// No layout shift: the new theme's page must sit exactly where the old one
// did, or the flick opens onto a page that has stepped. The Terminal's
// dark-only border once moved everything below it by 2px.
test("switching theme moves no element", async ({ page }) => {
  await page.goto("/");
  await settle(page);
  const boxes = () =>
    page.evaluate(() =>
      [...document.querySelectorAll("main, footer, [data-terminal], main section, h2")].map((el) => {
        const r = el.getBoundingClientRect();
        return [r.x, r.y + scrollY, r.width, r.height].map((v) => Math.round(v * 10) / 10);
      })
    );
  const light = await boxes();
  await page.evaluate(() => document.documentElement.classList.add("crt-switch", "dark"));
  const dark = await boxes();
  expect(dark).toEqual(light);
});

// Damian saw text "move" in a switch: frames showed the HUD reading
// "ONLI8Y / Building websMGT9". That was the hero arrival's decode, still
// running when the switch began. A switch now changes no text, and settles
// any decode in flight before the old page is captured.
test("no text changes during a switch", async ({ page }) => {
  await page.goto("/");
  await settle(page);
  await page.waitForFunction(() => document.querySelector("[data-arrival]")?.dataset.arrival === "done", null, { timeout: 15_000 });
  const btn = await toggle(page);
  for (const theme of ["dark", "light"]) {
    // On phones toggle() has just opened the menu, whose links wipe in: the
    // baseline is taken once that's done (settling a wipe in flight is the
    // next test's job).
    await page.waitForFunction(() => !document.querySelector('#site-menu [data-wipe]:not([data-wipe="done"]), [data-wipe="running"]'));
    await page.evaluate(() => {
      const leaves = () =>
        [...document.body.querySelectorAll("*")]
          .filter((e) => !e.children.length && !["SCRIPT", "STYLE"].includes(e.tagName))
          .map((e) => e.textContent);
      const before = new Set(leaves());
      window.__changed = [];
      window.__mo = new MutationObserver(() => {
        for (const t of leaves()) if (!before.has(t)) window.__changed.push(t);
      });
      window.__mo.observe(document.body, { subtree: true, childList: true, characterData: true });
    });
    await btn.click();
    if (theme === "dark") await expect(page.locator("html")).toHaveClass(/\bdark\b/);
    else await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
    await expect(page.locator("html")).not.toHaveClass(/crt-switch/, { timeout: 4000 });
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => (window.__mo.disconnect(), window.__changed))).toEqual([]);
  }
});

test("a switch settles a text decode in flight at once", async ({ page }) => {
  await page.goto("/");
  await settle(page);
  // The HUD's arrival decode (hero, ~1.2 s after the reveal): switch while
  // its labels are still noise.
  const hud = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const labels = [...document.querySelectorAll("[data-hud-decode]")];
        const real = labels.map((el) => el.textContent);
        const hero = document.querySelector("[data-arrival]");
        const tick = () => {
          if (labels.some((el, i) => el.textContent !== real[i])) {
            document.querySelector('header button[aria-label^="Switch to"]').click();
            return resolve({ seen: true, now: labels.map((el) => el.textContent), real });
          }
          if (hero?.dataset.arrival === "done") return resolve({ seen: false });
          requestAnimationFrame(tick);
        };
        tick();
      })
  );
  expect(hud.seen).toBe(true);
  expect(hud.now).toEqual(hud.real);
  await page.waitForTimeout(700);
  expect(await page.locator("[data-hud-decode]").allTextContents()).toEqual(hud.real);

  // A link's hover/focus scramble (components/Scramble.jsx), mid-run.
  const link = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const label = [...document.querySelectorAll("footer a span[aria-hidden]")].find((s) => s.textContent === "WhatsApp");
        label.closest("a").focus({ preventScroll: true });
        const tick = () => {
          if (label.textContent === "WhatsApp") return requestAnimationFrame(tick);
          document.querySelector('header button[aria-label^="Switch to"]').click();
          resolve({ now: label.textContent, busy: label.hasAttribute("aria-busy") });
        };
        requestAnimationFrame(tick);
      })
  );
  expect(link).toEqual({ now: "WhatsApp", busy: false });

  // Phones: the menu's links wipe in as it opens (WipeLines); a switch from
  // the menu's own toggle mid-wipe writes their real text at once.
  const menuButton = page.locator('header button[aria-controls="site-menu"]');
  if (!(await menuButton.isVisible())) return;
  await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
  await menuButton.click();
  const menu = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const tick = () => {
          const running = document.querySelector('#site-menu [data-wipe="running"]');
          if (!running) return requestAnimationFrame(tick);
          document.querySelector('#site-menu button[aria-label^="Switch to"]').click();
          // The settled text is written in the click's own task, before the
          // old page is captured.
          const now = [...document.querySelectorAll("#site-menu [data-wipe] [data-overlay]")].map((o) => o.textContent);
          resolve({ now });
        };
        tick();
      })
  );
  expect(menu.now.length).toBeGreaterThan(0);
  for (const t of menu.now) expect(t).toMatch(/^(Home|Work|Services|Privacy)$/i);
  await expect(page.locator('#site-menu [data-wipe]:not([data-wipe="done"])')).toHaveCount(0);
});

test("a quick double click keeps crt-switch until the second flick finishes, then cleans everything up", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/");
  await settle(page);

  // Wrap startViewTransition so each transition's `finished` is a promise the
  // test resolves by hand; ready and updateCallbackDone stay the real ones.
  await page.evaluate(() => {
    const real = document.startViewTransition.bind(document);
    window.__finish = [];
    window.__real = [];
    document.startViewTransition = (cb) => {
      const t = real(cb);
      window.__real.push(t.finished.catch(() => {}));
      let resolve;
      const finished = new Promise((r) => (resolve = r));
      window.__finish.push(resolve);
      return { ready: t.ready, updateCallbackDone: t.updateCallbackDone, finished, skipTransition: () => t.skipTransition() };
    };
  });

  const btn = await toggle(page);
  await btn.click();
  await page.waitForFunction(() => window.__finish.length === 1);
  await flickRunning(page);
  await btn.click();
  await page.waitForFunction(() => window.__finish.length === 2);
  await expect(page.locator("html")).not.toHaveClass(/dark/);

  // The first transition finishing must not strip the class from the second flick.
  await page.evaluate(() => window.__finish[0]());
  await page.waitForTimeout(150);
  await expect(page.locator("html")).toHaveClass(/crt-switch/);

  // Only the latest transition's end clears it.
  await page.evaluate(() => window.__finish[1]());
  await expect(page.locator("html")).not.toHaveClass(/crt-switch/);
  // The hand-resolved promises run ahead of the real transitions (slow phone
  // captures can still be animating): clean-up is checked once they've ended.
  await page.evaluate(() => Promise.all(window.__real));
  expect(Object.keys(await flick(page))).toEqual([]);
  expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("light");
  expect(errors).toEqual([]);
});

test("reduced motion switches instantly, without the flick", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.waitForTimeout(1500);
  const btn = await toggle(page);
  // The page's colours are final the moment the class flips: no fade.
  const bg = await btn.evaluate((b) => {
    b.click();
    return getComputedStyle(document.body).backgroundColor;
  });
  expect(bg).toBe("rgb(6, 20, 42)");
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  expect(Object.keys(await flick(page))).toEqual([]);
  await expect(page.locator("html")).not.toHaveClass(/crt-switch/);
  await expect(page.locator("html")).not.toHaveClass(/theme-cut/);
});
