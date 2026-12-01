// Collects uncaught page errors and console errors so a test can assert
// the page stayed clean.
export function trackErrors(page) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  return errors;
}

// Aborts (or delays) the chunk holding the curtain's engine: the only one
// naming its "lifting" state. Since 2026-10-29 the engine ships with the
// first-load bundle, so this holds hydration itself: the page stays the
// server HTML (plain links, the CSS failsafe) until the chunk arrives.
// `until`: a promise that releases it, for a test that must act while it's held.
export async function blockCurtain(page, { delay, until } = {}) {
  await page.route("**/_next/static/chunks/**", async (route) => {
    const res = await route.fetch();
    const body = await res.text();
    if (!body.includes('"lifting"')) return route.fulfill({ response: res, body });
    if (delay === undefined && !until) return route.abort();
    await (until ?? new Promise((r) => setTimeout(r, delay)));
    return route.fulfill({ response: res, body }).catch(() => {});
  });
}

// Waits for the home page's pinned sections to pick their layout. Selected
// Work (#work[data-arc-mode]) and the Lens (#lens[data-lens-mode]) both
// decide after load, with the device tier, and their pins add thousands of
// px: an absolute offset below them read before that is wrong. "static" is
// only their pre-tier state, so once both have left it the layout is final
// (and the page has been scrolled to keep the visitor's place: LayoutAnchor
// does that in the same commit); then one frame for it to settle.
export async function layoutSettled(page) {
  await page.waitForFunction(() => {
    const w = document.querySelector("#work")?.dataset.arcMode;
    const l = document.querySelector("#lens")?.dataset.lensMode;
    return w && w !== "static" && l && l !== "static";
  });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r())));
}

// Brings Lens frame `n` ("01"…"10") into view, whatever the Lens's layout
// (components/Lens.jsx): in the pinned viewfinder (desktop, data-pinned on
// the track) it scrolls the page to the middle of that frame's share of the
// pin and waits for the shutter to put it in (lib/viewfinder.js →
// progressForFrame); in the phone viewfinder (no pin) it centres the
// viewfinder on the screen and presses "Next frame" until the frame is in
// (it wraps); on the static strip ("static", "still") it scrolls the frame's
// tile into view, sliding the strip itself sideways. Waits for the layout first.
export async function showLensFrame(page, n) {
  await page.waitForFunction(() => {
    const m = document.querySelector("#lens")?.dataset.lensMode;
    return m && m !== "static";
  });
  const mode = await page.evaluate((nn) => {
    const t = document.querySelector("#lens [data-lens-track]");
    if (!t) {
      document.querySelector(`#lens [data-frame="${nn}"]`).scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
      return "strip";
    }
    if (!t.hasAttribute("data-pinned")) {
      document.querySelector("#lens [data-viewfinder]").scrollIntoView({ block: "center", behavior: "instant" });
      return "phone";
    }
    const count = Number(t.dataset.count);
    const f = document.querySelector("#lens [data-lens-frame]");
    const top = t.getBoundingClientRect().top + window.scrollY;
    const p = (Number(nn) - 1 + 0.5) / count;
    window.scrollTo({ top: Math.round(top + p * (t.offsetHeight - f.offsetHeight)), behavior: "instant" });
    return "pinned";
  }, n);
  const settled = (nn) =>
    page.waitForFunction(
      (want) => {
        const v = document.querySelector("#lens [data-viewfinder]");
        return (want === null || v?.dataset.shown === want) && !v?.hasAttribute("data-blink");
      },
      nn,
      { timeout: 8000 }
    );
  if (mode === "pinned") await settled(n);
  if (mode === "phone") {
    const vf = page.locator("#lens [data-viewfinder]");
    // Each press waits for the last blink to end, so it's one frame on.
    for (let i = 0; i < 20; i++) {
      await settled(null);
      const from = await vf.getAttribute("data-shown");
      if (from === n) break;
      await page.locator("#lens [data-lens-next]").click();
      await page.waitForFunction((f) => document.querySelector("#lens [data-viewfinder]").dataset.shown !== f, from, { timeout: 8000 });
    }
    await settled(n);
  }
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}
