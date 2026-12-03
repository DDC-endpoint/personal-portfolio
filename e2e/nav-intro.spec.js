import { test, expect } from "@playwright/test";

// A click on Work in the nav while Home's first-load intro is still playing
// must always open /portfolio (the bug, 2026-12-02: such a click was
// sometimes dropped and nothing navigated). The click is a real pointer click
// at each point of the intro: as the server HTML paints (before hydration),
// under the loader's curtain, as the curtain lifts, during the hero's arrival,
// and right after `load`.
//
// Desktop only: the bar's Work link is there from md up; phones reach the
// pages through the menu, which the nav spec covers.

const curtain = (page) => page.locator("[data-curtain]");
const work = (page) => page.locator('[data-site-nav] nav a[href="/portfolio"]');

// The curtain's states and the hero's arrival, from the first paint, so a
// failure says where the intro was.
async function record(page) {
  await page.addInitScript(() => {
    window.__log = [];
    const log = () => {
      const c = document.querySelector("[data-curtain]")?.getAttribute("data-curtain");
      const a = document.querySelector("#top[data-hero]")?.getAttribute("data-arrival");
      const v = `${c ?? "-"}/${a ?? "-"}`;
      if (window.__log.at(-1) !== v) window.__log.push(v);
    };
    new MutationObserver(log).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-curtain", "data-arrival"] });
  });
}

async function opensPortfolio(page) {
  await expect(page, `intro log: ${await page.evaluate(() => window.__log?.join(" > ")).catch(() => "?")}`).toHaveURL(/\/portfolio$/, { timeout: 20_000 });
  await expect(curtain(page)).toHaveAttribute("data-curtain", "idle", { timeout: 20_000 });
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Work");
  await expect(page.locator("[data-work-card]").first()).toBeVisible({ timeout: 10_000 });
}

const POINTS = [
  // The server HTML has painted; hydration may not have happened yet.
  ["as the first paint shows", async (page) => {
    await page.goto("/", { waitUntil: "commit" });
    await work(page).waitFor({ state: "attached" });
  }],
  // The engine has taken the curtain over; the loader is still counting.
  ["under the loader's curtain", async (page) => {
    await page.goto("/", { waitUntil: "commit" });
    await expect(curtain(page)).toHaveAttribute("data-curtain", "covered", { timeout: 20_000 });
  }],
  ["as the curtain lifts", async (page) => {
    await page.goto("/", { waitUntil: "commit" });
    await expect(curtain(page)).toHaveAttribute("data-curtain", "lifting", { timeout: 20_000 });
  }],
  ["during the hero's arrival", async (page) => {
    await page.goto("/", { waitUntil: "commit" });
    await expect(page.locator("#top[data-hero]")).toHaveAttribute("data-arrival", "playing", { timeout: 20_000 });
  }],
  ["right after load", async (page) => {
    await page.goto("/");
  }],
];

test.describe("Work clicked during Home's intro", () => {
  test.describe.configure({ retries: 0 });

  for (const [when, reach] of POINTS) {
    test(`${when}: opens /portfolio`, async ({ page, isMobile }) => {
      test.skip(isMobile, "the bar's Work link is desktop; phones use the menu");
      test.setTimeout(60_000);
      await record(page);
      await reach(page);
      await work(page).click({ timeout: 10_000 });
      await opensPortfolio(page);
    });
  }
});
