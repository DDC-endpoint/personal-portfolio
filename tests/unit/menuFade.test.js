import { MENU_FADE, SWAP_OPACITY, easeCss, swapMs, timeForProgress } from "@/lib/menuFade";

// The nav's colour swap is timed from the menu's fades (ledger item 2): one
// source for both.
test("timeForProgress inverts a cubic-bezier", () => {
  expect(timeForProgress([0, 0, 1, 1], 0.3)).toBeCloseTo(0.3, 5); // linear
  expect(timeForProgress([0.25, 0.1, 0.25, 1], 0)).toBeCloseTo(0, 5);
  expect(timeForProgress([0.25, 0.1, 0.25, 1], 1)).toBeCloseTo(1, 5);
  // CSS ease reaches half way at ~0.29 of its time; the fade-in curve sooner.
  expect(timeForProgress([0.25, 0.1, 0.25, 1], 0.5)).toBeCloseTo(0.293, 2);
  expect(timeForProgress([0.22, 1, 0.36, 1], 0.5)).toBeLessThan(0.2);
});

test("the swap lands where the overlay passes SWAP_OPACITY, inside each fade", () => {
  expect(SWAP_OPACITY).toBeCloseTo(0.57, 2);
  // The values the bar used to carry by hand (72 ms, 79 ms), within a couple of ms.
  expect(Math.abs(swapMs("in") - 72)).toBeLessThanOrEqual(3);
  expect(Math.abs(swapMs("out") - 79)).toBeLessThanOrEqual(3);
  expect(swapMs("in")).toBeLessThan(MENU_FADE.in.seconds * 1000);
  expect(swapMs("out")).toBeLessThan(MENU_FADE.out.seconds * 1000);
});

test("the fades as CSS", () => {
  expect(easeCss(MENU_FADE.in)).toBe("cubic-bezier(0.22,1,0.36,1)");
  expect(easeCss(MENU_FADE.out)).toBe("cubic-bezier(0.25,0.1,0.25,1)");
});
