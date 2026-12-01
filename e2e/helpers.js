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
// (components/Lens.jsx): in the viewfinder (data-lens-mode "viewfinder") it
// scrolls the page to the middle of that frame's share of the pin and waits
// for the shutter to put it in (lib/viewfinder.js → progressForFrame); on the
// static strip ("static", "still") it scrolls the frame's tile into view,
// sliding the strip itself sideways. Waits for the layout first.
export async function showLensFrame(page, n) {
  await page.waitForFunction(() => {
    const m = document.querySelector("#lens")?.dataset.lensMode;
    return m && m !== "static";
  });
  const pinned = await page.evaluate((nn) => {
    const t = document.querySelector("#lens [data-lens-track]");
    if (!t) {
      document.querySelector(`#lens [data-frame="${nn}"]`).scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
      return false;
    }
    const count = Number(t.dataset.count);
    const f = document.querySelector("#lens [data-lens-frame]");
    const top = t.getBoundingClientRect().top + window.scrollY;
    const p = (Number(nn) - 1 + 0.5) / count;
    window.scrollTo({ top: Math.round(top + p * (t.offsetHeight - f.offsetHeight)), behavior: "instant" });
    return true;
  }, n);
  if (pinned)
    await page.waitForFunction(
      (nn) => {
        const v = document.querySelector("#lens [data-viewfinder]");
        return v?.dataset.shown === nn && !v.hasAttribute("data-blink");
      },
      n,
      { timeout: 8000 }
    );
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}
