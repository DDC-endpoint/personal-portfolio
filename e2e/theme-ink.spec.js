import { test, expect } from "@playwright/test";
import { trackErrors } from "./helpers";

// The theme switch is a CRT channel change (components/crtSwitch.js): an
// overlay above everything switches the screen off (the bars close onto a
// bright line, static fills it), the theme flips under the static, and it
// switches back on in the new theme. Only the overlay's transform and opacity
// animate; there's no view transition. Reduced motion is an instant cut.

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
const settle = async (page) => {
  await page.waitForFunction(() => document.querySelector("[data-curtain]")?.dataset.curtain === "idle", null, { timeout: 60_000 });
  // The overlay is built on idle after the toggle mounts.
  await page.locator(".crt").waitFor({ state: "attached", timeout: 15_000 });
};
const overlayAnims = (page) =>
  page.evaluate(() => document.getAnimations().filter((a) => a.effect?.target?.closest?.(".crt")).map((a) => a.effect.target.className));
// The switch has ended: the overlay hidden, nothing of it animating, the
// colour transitions back on.
const switchDone = async (page) => {
  await expect(page.locator(".crt:not([hidden])")).toHaveCount(0, { timeout: 4000 });
  expect(await overlayAnims(page)).toEqual([]);
  await expect(page.locator("html")).not.toHaveAttribute("data-theme-freeze");
};
// Logs the overlay's phases, each `dark` flip (with the phase it landed in),
// every overlay animation's animated properties, and view transitions.
const record = (page) =>
  page.evaluate(() => {
    const html = document.documentElement;
    const crt = document.querySelector(".crt");
    const log = (window.__crt = { phases: [], flips: [], props: new Set(), vt: 0 });
    const phase = () => (crt.hidden ? "idle" : crt.dataset.crt);
    new MutationObserver(() => {
      if (log.phases.at(-1) !== phase()) log.phases.push(phase());
      for (const a of document.getAnimations().filter((a) => a.effect?.target?.closest?.(".crt")))
        for (const k of a.effect.getKeyframes()) for (const p of Object.keys(k)) if (!["offset", "computedOffset", "easing", "composite"].includes(p)) log.props.add(p);
    }).observe(crt, { attributes: true, attributeFilter: ["hidden", "data-crt"] });
    let dark = html.classList.contains("dark");
    new MutationObserver(() => {
      const now = html.classList.contains("dark");
      if (now !== dark) log.flips.push({ dark: now, phase: phase() });
      dark = now;
    }).observe(html, { attributes: true, attributeFilter: ["class"] });
    const vt = document.startViewTransition?.bind(document);
    if (vt) document.startViewTransition = (cb) => (log.vt++, vt(cb));
  });
const recorded = (page) => page.evaluate(() => ({ ...window.__crt, props: [...window.__crt.props].sort() }));

test("the toggle plays the CRT channel change (off to a line, static, on), flipping the theme under the static, then cleans up", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/");
  await settle(page);
  const children = await page.evaluate(() => document.body.children.length);
  await record(page);

  await (await toggle(page)).click();
  // Switching off: the bars close onto the line while the theme is still light.
  await expect(page.locator(".crt")).toHaveAttribute("data-crt", "off");
  const off = await page.evaluate(() =>
    Object.fromEntries(document.getAnimations().filter((a) => a.effect?.target?.closest?.(".crt")).map((a) => [a.effect.target.className, a.effect.getKeyframes()]))
  );
  expect(off["crt-bar crt-bar-top"][0].transform).toMatch(/scaleY\(0\)/);
  expect(off["crt-bar crt-bar-bottom"].at(-1).transform).toMatch(/scaleY\(1\)/);
  expect(Math.max(...off["crt-line"].map((k) => +k.opacity))).toBe(1);
  expect(+off["crt-static"].at(-1).opacity).toBe(1); // fully covered when the off ends
  await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);

  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  await switchDone(page);
  const log = await recorded(page);
  expect(log.phases).toEqual(["off", "static", "on", "idle"]);
  // The theme flipped once, while the static covered the screen.
  expect(log.flips).toEqual([{ dark: true, phase: "static" }]);
  // The compositor runs it all: only transform and opacity animate, and no view transition.
  expect(log.props).toEqual(["opacity", "transform"]);
  expect(log.vt).toBe(0);
  expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("dark");
  // Nothing left behind: the one overlay, hidden, and nothing new on <body>.
  expect(await page.evaluate(() => document.body.children.length)).toBe(children);
  await expect(page.locator(".crt")).toHaveCount(1);

  await (await toggle(page)).click();
  await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
  await switchDone(page);
  expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("light");
  expect(errors).toEqual([]);
});

test("the overlay sits above everything and never takes a click", async ({ page }) => {
  await page.goto("/");
  await settle(page);
  const s = await page.evaluate(() => {
    const c = getComputedStyle(document.querySelector(".crt"));
    const z = [...document.querySelectorAll("body *")].filter((e) => !e.closest(".crt")).map((e) => +getComputedStyle(e).zIndex || 0);
    return { position: c.position, pe: c.pointerEvents, z: +c.zIndex, top: Math.max(...z) };
  });
  expect(s.position).toBe("fixed");
  expect(s.pe).toBe("none");
  expect(s.z).toBeGreaterThan(s.top);
});

// Damian: no red anywhere, blue and white only. Every colour the overlay
// paints (the tube, the wash, the line and its glow, the static's pixels) has
// blue as its largest channel or is a grey/white.
test("the channel change is blue and white only", async ({ page }) => {
  await page.goto("/");
  await settle(page);
  const colours = await page.evaluate(() => {
    const text = [];
    for (const e of document.querySelectorAll(".crt, .crt *")) {
      const c = getComputedStyle(e);
      text.push(c.backgroundColor, c.boxShadow);
    }
    const rgb = [...text.join(" ").matchAll(/rgba?\((\d+)[ ,]+(\d+)[ ,]+(\d+)(?:[ ,/]+([\d.]+))?/g)]
      .filter((m) => m[4] === undefined || +m[4] > 0)
      .map((m) => m.slice(1, 4).map(Number));
    // The static's pixels, sampled across the canvas.
    const cv = document.querySelector(".crt-noise");
    const d = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data;
    const px = [];
    for (let i = 0; i < d.length; i += 4 * 997) px.push([d[i], d[i + 1], d[i + 2]]);
    return { list: rgb, px, size: [cv.width, cv.height], view: [innerWidth, innerHeight] };
  });
  expect(colours.list.length).toBeGreaterThan(3);
  expect(colours.px.length).toBeGreaterThan(100);
  // The static overhangs the screen on every side, for its jitter.
  expect(colours.size[0]).toBeGreaterThanOrEqual(colours.view[0] + 128);
  expect(colours.size[1]).toBeGreaterThanOrEqual(colours.view[1] + 128);
  for (const [r, g, b] of [...colours.list, ...colours.px]) {
    expect(r, `rgb(${r}, ${g}, ${b})`).toBeLessThanOrEqual(b);
    expect(g, `rgb(${r}, ${g}, ${b})`).toBeLessThanOrEqual(b);
  }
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
  await page.evaluate(() => (document.documentElement.setAttribute("data-theme-freeze", ""), document.documentElement.classList.add("dark")));
  const dark = await boxes();
  expect(dark).toEqual(light);
});

// Damian saw text "move" in a switch: frames showed the HUD reading
// "ONLI8Y / Building websMGT9". That was the hero arrival's decode, still
// running when the switch began. A switch now changes no text, and settles
// any decode in flight before the screen switches off.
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
    await switchDone(page);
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
          // The settled text is written in the click's own task.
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

test("a double click inside the switch-off lands back on the same theme, with one channel change", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/");
  await settle(page);
  await record(page);
  const btn = await toggle(page);
  // Both clicks in one task, so the second surely lands inside the 150 ms off.
  await btn.evaluate((b) => {
    b.click();
    b.click();
  });
  await switchDone(page);
  const log = await recorded(page);
  expect(log.phases).toEqual(["off", "static", "on", "idle"]);
  expect(log.flips).toEqual([]);
  await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
  expect(errors).toEqual([]);
});

test("a click after the swap queues a second channel change, which switches back", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/");
  await settle(page);
  await record(page);
  const btn = await toggle(page);
  const scope = await btn.evaluate((b) => (b.closest("#site-menu") ? "#site-menu" : "header"));
  // The second click as soon as the switch-on starts (the theme has flipped).
  await btn.evaluate(
    (b) =>
      new Promise((resolve) => {
        const crt = document.querySelector(".crt");
        const mo = new MutationObserver(() => {
          if (crt.dataset.crt !== "on") return;
          mo.disconnect();
          b.click();
          resolve();
        });
        mo.observe(crt, { attributes: true, attributeFilter: ["data-crt"] });
        b.click();
      })
  );
  await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
  await switchDone(page);
  const log = await recorded(page);
  expect(log.phases).toEqual(["off", "static", "on", "idle", "off", "static", "on", "idle"]);
  expect(log.flips).toEqual([
    { dark: true, phase: "static" },
    { dark: false, phase: "static" },
  ]);
  expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("light");
  // The toggle follows the theme that landed.
  await expect(page.locator(`${scope} button[aria-label="Switch to dark mode"]`)).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("rapid clicks settle on the last click's theme, and clean up", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/");
  await settle(page);
  const btn = await toggle(page);
  // Five clicks 70 ms apart: odd, so the theme ends dark.
  await btn.evaluate(async (b) => {
    for (let k = 0; k < 5; k++) {
      b.click();
      await new Promise((r) => setTimeout(r, 70));
    }
  });
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  await switchDone(page);
  await page.waitForTimeout(300);
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  await expect(page.locator(".crt:not([hidden])")).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("dark");
  expect(errors).toEqual([]);
});

test("reduced motion switches instantly, without the overlay", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.waitForTimeout(1500);
  const btn = await toggle(page);
  // The page's colours are final the moment the class flips: no fade, no overlay.
  const at = await btn.evaluate((b) => {
    b.click();
    const crt = document.querySelector(".crt");
    return { bg: getComputedStyle(document.body).backgroundColor, shown: !!crt && !crt.hidden };
  });
  expect(at).toEqual({ bg: "rgb(6, 20, 42)", shown: false });
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  await switchDone(page);
});
