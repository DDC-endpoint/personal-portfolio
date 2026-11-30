import { test, expect } from "@playwright/test";

// The terminal marks itself once its observer is attached.
const hydrated = (page) => page.locator("[data-terminal][data-armed]").waitFor({ state: "attached" });

const ITEMS = ["JavaScript", "Python", "Java", "HTML / CSS", "React (learning)", "Git & GitHub", "Figma", "Photoshop", "Type & layout", "Colour systems", "Motion basics", "VS Code", "Vercel", "Notion", "Linear", "GitHub Pages", "AI / LLMs", "Generative art", "Web 3D", "Audio & music tech", "Hardware"];

// Each typed string clips to its typed width; "visible" compares the
// clipped box with the full text width.
const clipState = (page) =>
  page.evaluate(() => {
    const layout = [...document.querySelectorAll("[data-terminal] [data-layout]")].find((l) => l.offsetParent !== null);
    const items = [...layout.querySelectorAll('[data-k*=":item:"]')];
    return {
      layout: layout.dataset.layout,
      items: items.map((el) => ({ text: el.textContent, shown: el.clientWidth / el.scrollWidth })),
    };
  });
const allVisible = async (page) => (await clipState(page)).items.every((i) => i.shown >= 0.999);

const toTerminal = (page, ratio = 0.5) =>
  page.locator("[data-terminal]").evaluate((el, ratio) => {
    const r = el.getBoundingClientRect();
    // put `ratio` of the panel (or of the viewport, if taller) on screen
    const visible = Math.min(r.height, innerHeight) * ratio;
    window.scrollTo(0, window.scrollY + r.top - innerHeight + visible);
  }, ratio);

test.describe("no JS", () => {
  test.use({ javaScriptEnabled: false });
  test("server HTML has the whole stack", async ({ page }) => {
    await page.goto("/");
    const text = await page.locator("[data-terminal]").textContent();
    expect(text).toContain("damian@colombo ~ $");
    for (const d of ["code/", "design/", "tooling/", "curious-about/"]) expect(text).toContain(d);
    for (const it of ITEMS) expect(text).toContain(it);
    expect(await allVisible(page)).toBe(true);
  });
  test("no JS: the plain panel shows, with no outline and no build", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("[data-terminal]")).toHaveCSS("opacity", "1");
    await expect(page.locator("[data-terminal]")).not.toHaveAttribute("data-build", /.+/);
    await expect(page.locator("[data-terminal] + [data-build-outline]")).toHaveCSS("opacity", "0");
    await expect(page.locator("#skills h2")).toContainText("Tools of the");
  });
});

test.describe("desktop", () => {
  test.skip(({ isMobile }) => isMobile);

  test("types once in view and ends on a blinking prompt", async ({ page }) => {
    await page.goto("/");
    await hydrated(page);
    const before = await clipState(page);
    expect(before.layout).toBe("columns");
    expect(before.items[0].shown).toBe(0);

    await toTerminal(page, 0.5);
    await expect.poll(() => allVisible(page), { timeout: 6000 }).toBe(true);
    await expect(page.locator("[data-terminal]")).toHaveAttribute("data-term", "done");
    const blink = await page
      .locator('[data-terminal] [data-layout="columns"] [data-cursor]')
      .evaluate((el) => el.getAnimations().some((a) => a.playState === "running"));
    expect(blink).toBe(true);

    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(300);
    await toTerminal(page, 0.5);
    await page.waitForTimeout(100);
    expect(await allVisible(page)).toBe(true);
  });

  test("scrolled away mid-typing, it still finishes", async ({ page }) => {
    await page.goto("/");
    await hydrated(page);
    await toTerminal(page, 0.5);
    await page.waitForTimeout(300);
    expect(await allVisible(page)).toBe(false);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(5000);
    await toTerminal(page, 0.5);
    expect(await allVisible(page)).toBe(true);
  });

  test("resized across lg mid-typing, it shows finished", async ({ page }) => {
    await page.goto("/");
    await hydrated(page);
    await toTerminal(page, 0.5);
    await page.waitForTimeout(300);
    await page.setViewportSize({ width: 390, height: 844 });
    await toTerminal(page, 0.5);
    await expect.poll(() => allVisible(page), { timeout: 6000 }).toBe(true);
    expect((await clipState(page)).layout).toBe("folders");
  });

  test("a theme toggle mid-typing doesn't stop it", async ({ page }) => {
    await page.goto("/");
    await hydrated(page);
    await toTerminal(page, 0.5);
    // The build (outline, fill) comes first; wait until the typing is under way.
    await expect(page.locator("[data-terminal]")).toHaveAttribute("data-term", "typing", { timeout: 3000 });
    await page.waitForTimeout(300);
    // Typed progress so far, in px; a toggle must neither reset nor freeze it.
    const typed = () => page.evaluate(() => [...document.querySelectorAll('[data-terminal] [data-layout="columns"] [data-k]')].reduce((s, el) => s + el.clientWidth, 0));
    const before = await typed();
    expect(before).toBeGreaterThan(0);
    await page.evaluate(() => document.documentElement.classList.toggle("dark"));
    await expect(page.locator("[data-terminal]")).not.toHaveAttribute("data-term", "idle");
    expect(await typed()).toBeGreaterThanOrEqual(before);
    await expect.poll(() => allVisible(page), { timeout: 6000 }).toBe(true);
  });
});

test("phones list one folder at a time", async ({ page, isMobile }) => {
  test.skip(!isMobile);
  await page.goto("/");
  await hydrated(page);
  const layout = page.locator('[data-terminal] [data-layout="folders"]');
  await expect(layout).toBeVisible();
  const cmds = await layout.locator('[data-k^="f:cmd:"]').allTextContents();
  expect(cmds).toEqual(["ls tools/code/", "ls tools/design/", "ls tools/tooling/", "ls tools/curious-about/"]);
  await toTerminal(page, 0.5);
  await expect.poll(() => allVisible(page), { timeout: 8000 }).toBe(true);
  // no sideways scroll inside the panel
  const overflow = await page.locator("[data-terminal]").evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("reduced motion is fully typed", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  expect(await allVisible(page)).toBe(true);
  const blink = await page
    .locator("[data-terminal] [data-layout] [data-cursor]")
    .evaluateAll((els) => els.some((el) => el.getAnimations().length > 0));
  expect(blink).toBe(false);
});

// The build (docs/v5/design.md § 6.4): once in view, the outline draws (500 ms),
// the panel fills (300 ms), then the typing starts. data-build goes
// outline → fill → typing → done; each step's time is recorded as it's set.
async function recordBuild(page) {
  await page.addInitScript(() => {
    window.__build = [];
    new MutationObserver(() => {
      const v = document.querySelector("[data-terminal]")?.dataset.build;
      if (v && v !== window.__build.at(-1)?.v) window.__build.push({ v, t: performance.now() });
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ["data-build"] });
  });
}

test("builds from its outline, then fills, then types", async ({ page }) => {
  await recordBuild(page);
  await page.goto("/");
  await hydrated(page);
  // Not in view yet: the build is pending.
  await expect(page.locator("[data-terminal]")).toHaveAttribute("data-build", "pending");
  await toTerminal(page, 0.5);
  await expect(page.locator("[data-terminal]")).toHaveAttribute("data-build", "done", { timeout: 10000 });
  const seq = await page.evaluate(() => window.__build);
  expect(seq.map((s) => s.v)).toEqual(["pending", "outline", "fill", "typing", "done"]);
  const [, outline, fill, typing] = seq;
  expect(fill.t - outline.t).toBeGreaterThanOrEqual(450);
  expect(fill.t - outline.t).toBeLessThan(900);
  expect(typing.t - fill.t).toBeGreaterThanOrEqual(250);
  // The outline is a build effect: it fades out at done, the panel's border stays.
  await expect(page.locator("[data-terminal] + [data-build-outline]")).toHaveCSS("opacity", "0");
  // The typed output is the same as before the build.
  expect(await allVisible(page)).toBe(true);
  const typed = await page.evaluate(() => [...document.querySelectorAll("[data-terminal] [data-k]")].map((el) => el.textContent));
  for (const it of ITEMS) expect(typed.join("\n")).toContain(it);
});

test("the outline is an SVG rect beside the panel", async ({ page }) => {
  await page.goto("/");
  const rect = page.locator("[data-terminal] + [data-build-outline] rect");
  await expect(rect).toHaveCount(1);
  await expect(page.locator("[data-build-outline]")).toHaveAttribute("aria-hidden", "true");
});

// Already on screen at load (a deep link to #skills): no start state and no
// build. The panel is never hidden, so it never flashes.
test("in view at load: finished at once, never pending, the panel never fades", async ({ page }) => {
  await page.addInitScript(() => {
    window.__seen = [];
    window.__op = [];
    new MutationObserver(() => {
      const v = document.querySelector("[data-terminal]")?.dataset.build ?? null;
      if (v !== window.__seen.at(-1)) window.__seen.push(v);
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ["data-build"] });
    const tick = () => {
      const p = document.querySelector("[data-terminal]");
      if (p) window.__op.push(Number(getComputedStyle(p).opacity));
      if (p?.dataset.build !== "done") requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.goto("/#skills");
  await hydrated(page);
  await expect(page.locator("[data-terminal]")).toHaveAttribute("data-build", "done");
  const { seen, op } = await page.evaluate(() => ({ seen: window.__seen, op: window.__op }));
  expect(seen).not.toContain("pending");
  expect(seen).not.toContain("outline");
  expect(op.length).toBeGreaterThan(0);
  for (const o of op) expect(o).toBeCloseTo(1, 2);
  expect(await allVisible(page)).toBe(true);
});

// The start state is keyed to data-build="pending", not to a timer, so a
// visitor who arrives late (after any 15 s) still gets the build with no flash:
// the panel stays at opacity 0 through the outline, and its opacity only rises
// on the way to done.
test("arriving late: the build starts from its start state, with no flash", async ({ page }) => {
  test.setTimeout(60000);
  await page.goto("/");
  await hydrated(page);
  await page.waitForTimeout(16000); // well past the old 15 s hold
  await page.evaluate(() => {
    window.__s = [];
    const p = document.querySelector("[data-terminal]");
    const tick = () => {
      window.__s.push({ b: p.dataset.build ?? null, o: Number(getComputedStyle(p).opacity) });
      if (p.dataset.build !== "done") requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await toTerminal(page, 0.5);
  await expect(page.locator("[data-terminal]")).toHaveAttribute("data-build", "done", { timeout: 10000 });
  const s = await page.evaluate(() => window.__s);
  const outline = s.filter((x) => x.b === "outline");
  expect(outline.length).toBeGreaterThan(0);
  for (const x of outline) expect(x.o).toBeLessThan(0.01);
  for (let i = 1; i < s.length; i++) expect(s[i].o).toBeGreaterThanOrEqual(s[i - 1].o - 0.001);
  expect(s.at(-1).o).toBeCloseTo(1, 2);
});

test("reduced motion: the build is done at once, typed in full, the heading shown", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator("[data-terminal]")).toHaveAttribute("data-build", "done");
  await expect(page.locator("[data-terminal] + [data-build-outline]")).toHaveCSS("opacity", "0");
  expect(await allVisible(page)).toBe(true);
  await expect(page.locator("#skills h2")).toHaveAttribute("data-wipe", "done");
});

test("the heading uses the cursor wipe", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#skills h2")).toHaveAttribute("data-wipe", /idle|running|done/);
  await expect(page.locator("#skills h2 .sr-only")).toHaveText("Tools of the trade.");
});

// WCAG relative luminance contrast, from computed rgb() colours.
const contrast = (page, sel) =>
  page.evaluate((sel) => {
    const lum = (c) => {
      const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map(Number).map((v) => {
        v /= 255;
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const panel = document.querySelector("[data-terminal]");
    const bg = lum(getComputedStyle(panel).backgroundColor);
    const fg = lum(getComputedStyle(panel.querySelector(sel)).color);
    const [hi, lo] = fg > bg ? [fg, bg] : [bg, fg];
    return (hi + 0.05) / (lo + 0.05);
  }, sel);

for (const theme of ["light", "dark"]) {
  test(`terminal text passes AA (${theme})`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
    await page.goto("/");
    for (const sel of ['[data-k$=":p"], [data-k^="f:p:"]', '[data-k*=":dir:"], [data-k^="f:cmd:"]', '[data-k*=":item:"]']) {
      expect(await contrast(page, sel), sel).toBeGreaterThanOrEqual(4.5);
    }
  });
}

// Four columns need about 950 px; narrower screens list folder by folder.
test("the terminal never overlaps its columns or clips text", async ({ page, isMobile }) => {
  test.skip(isMobile);
  await page.emulateMedia({ reducedMotion: "reduce" }); // finished at once
  for (const [width, layout] of [[800, "folders"], [1000, "folders"], [1024, "columns"], [1280, "columns"]]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const r = await page.evaluate(() => {
      const panel = document.querySelector("[data-terminal]").getBoundingClientRect();
      const layout = [...document.querySelectorAll("[data-terminal] [data-layout]")].find((l) => l.offsetParent !== null);
      const cols = [...layout.querySelectorAll("ul")].map((u) => u.getBoundingClientRect());
      const overlaps = [];
      layout.querySelectorAll("[data-k]").forEach((el) => {
        const b = el.getBoundingClientRect();
        if (b.right > panel.right + 0.5 || el.scrollWidth > el.clientWidth + 0.5) overlaps.push(el.textContent);
        // an item in a column must end before the next column starts
        if (!el.closest("ul")) return;
        cols.forEach((c) => {
          if (c.left > b.left + 1 && b.right > c.left + 0.5) overlaps.push(`${el.textContent} → column at ${c.left}`);
        });
      });
      return { layout: layout.dataset.layout, overlaps };
    });
    expect(r.layout, `${width}px`).toBe(layout);
    expect(r.overlaps, `${width}px`).toEqual([]);
  }
});

// Damian: the stack fills the section's full width, not just the nine
// columns right of the label.
test("the terminal spans the section's full width", async ({ page }) => {
  await page.goto("/");
  const term = await page.locator("[data-terminal]").boundingBox();
  // The page's width: the window less the scrollbar's room (globals.css →
  // scrollbar-gutter). The breakpoint is the window's.
  const vw = await page.evaluate(() => document.body.getBoundingClientRect().width);
  const gutter = page.viewportSize().width >= 768 ? 40 : 24;
  expect(Math.round(term.x)).toBe(gutter);
  expect(Math.round(term.width)).toBe(vw - 2 * gutter);
});
