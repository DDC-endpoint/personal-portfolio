import { describe, it, expect } from "vitest";
import { ARRIVAL, FADE_S, arrivalAt, cubicBezier, lineWindow, timing } from "../../lib/heroArrival.js";
import { EASE } from "../../lib/motion.js";

const KEYS = ["brackets", "wipe", "name", "draw", "hud"];

describe("ARRIVAL", () => {
  it("holds the five windows, in seconds", () => {
    expect(ARRIVAL).toEqual({ brackets: [0, 0.3], wipe: [0.15, 0.75], name: [0.4, 1.4], draw: [0.9, 1.5], hud: [1.2, 1.8] });
  });
  it("ends at 1.8 s", () => expect(Math.max(...Object.values(ARRIVAL).map(([, b]) => b))).toBe(1.8));
  it("fades the HUD's text in inside its window", () => expect(ARRIVAL.hud[0] + FADE_S).toBeLessThan(ARRIVAL.hud[1]));
});

describe("arrivalAt", () => {
  it("has every value 0 at the start", () => {
    const a = arrivalAt(0);
    expect(Object.keys(a).sort()).toEqual([...KEYS].sort());
    for (const k of KEYS) expect(a[k], k).toBe(0);
  });

  it("has every value 1 at 1.8 s, and after", () => {
    for (const t of [1.8, 5]) for (const k of KEYS) expect(arrivalAt(t)[k], `${k}@${t}`).toBe(1);
  });

  it("is mid-wipe at 0.45 s", () => {
    const { wipe } = arrivalAt(0.45);
    expect(wipe).toBeGreaterThan(0);
    expect(wipe).toBeLessThan(1);
  });

  it("hasn't started the name at 0.2 s", () => expect(arrivalAt(0.2).name).toBe(0));

  it("clamps before the start", () => {
    for (const k of KEYS) expect(arrivalAt(-1)[k]).toBe(0);
  });

  it("rises monotonically through each window", () => {
    let prev = arrivalAt(0);
    for (let t = 0.01; t <= 1.8; t += 0.01) {
      const a = arrivalAt(t);
      for (const k of KEYS) expect(a[k]).toBeGreaterThanOrEqual(prev[k] - 1e-9);
      prev = a;
    }
  });

  it("eases out: past halfway at the window's middle", () => expect(arrivalAt(0.45).wipe).toBeGreaterThan(0.5));
});

describe("cubicBezier", () => {
  const ease = cubicBezier(...EASE);
  it("pins the ends", () => {
    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
  });
  it("is linear for the linear curve", () => {
    const lin = cubicBezier(0, 0, 1, 1);
    for (const x of [0.1, 0.33, 0.5, 0.9]) expect(lin(x)).toBeCloseTo(x, 5);
  });
  it("matches the CSS curve (EASE at x = 0.5, checked against a brute-force solve)", () => {
    // cubic-bezier(0.22, 1, 0.36, 1) is a strong ease-out: ~0.961 at half time.
    expect(ease(0.5)).toBeCloseTo(0.96138, 4);
  });
});

describe("lineWindow", () => {
  it("staggers the name's lines inside its window, the last ending with it", () => {
    expect(lineWindow(0, 2)).toEqual([0.4, 1.25]);
    const [a, b] = lineWindow(1, 2);
    expect(a).toBeCloseTo(0.55, 9);
    expect(b).toBeCloseTo(1.4, 9);
  });
  it("gives one line the whole window", () => expect(lineWindow(0, 1)).toEqual([0.4, 1.4]));
});

describe("timing", () => {
  it("turns a window into WAAPI delay and duration in ms", () => {
    expect(timing(ARRIVAL.wipe)).toEqual({ delay: 150, duration: 600 });
    expect(timing(ARRIVAL.hud)).toEqual({ delay: 1200, duration: 600 });
  });
});
