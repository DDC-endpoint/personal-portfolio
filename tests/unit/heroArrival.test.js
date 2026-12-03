import { describe, it, expect } from "vitest";
import { ARRIVAL, FADE_S, RISE_EASE, arrivalAt, cubicBezier, ease, lineWindow, riseEase, riseFrom, timing } from "../../lib/heroArrival.js";
import { EASE } from "../../lib/motion.js";

const KEYS = ["brackets", "rise", "name", "draw", "hud"];

describe("ARRIVAL", () => {
  it("holds the five windows, in seconds", () => {
    expect(ARRIVAL).toEqual({ brackets: [0, 0.3], rise: [0, 1], name: [0.4, 1.4], draw: [1, 1.6], hud: [1.2, 1.8] });
  });
  // Revisions 2026-12-01 § 3 → Arrival: the photo rises into place over about
  // a second, then the wireframe draws on.
  it("rises the photo over 1 s from the reveal, and draws the headset once it has landed", () => {
    expect(ARRIVAL.rise).toEqual([0, 1]);
    expect(ARRIVAL.draw[0]).toBe(ARRIVAL.rise[1]);
  });
  it("has no block wipe any more", () => expect(ARRIVAL).not.toHaveProperty("wipe"));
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

  it("is mid-rise at 0.45 s", () => {
    const { rise } = arrivalAt(0.45);
    expect(rise).toBeGreaterThan(0);
    expect(rise).toBeLessThan(1);
  });

  it("hasn't started the draw until the rise has landed", () => {
    expect(arrivalAt(0.99).draw).toBe(0);
    expect(arrivalAt(1).rise).toBe(1);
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

  it("eases out: past halfway at the window's middle", () => expect(arrivalAt(0.5).rise).toBeGreaterThan(0.5));
  it("plays the rise on its own curve", () => expect(arrivalAt(0.5).rise).toBe(riseEase(0.5)));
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

describe("the rise", () => {
  // A soft ease-out: it settles (past halfway at half time) but, unlike the
  // site's expo-like EASE, doesn't spend itself in the first frames.
  it("is a softer ease-out than the site's", () => {
    expect(RISE_EASE).toEqual([0.25, 1, 0.5, 1]);
    for (const x of [0.1, 0.25, 0.5]) {
      expect(riseEase(x), `x=${x}`).toBeGreaterThan(x);
      expect(riseEase(x), `x=${x}`).toBeLessThan(ease(x));
    }
  });
  it("starts the photo with its top on the screen's bottom edge", () => {
    // The stage's top, 104 px down a 900 px screen (desktop), 144 px down an
    // 844 px phone: the photo starts that far below its place.
    expect(riseFrom(104, 900)).toBe(796);
    expect(riseFrom(144, 844)).toBe(700);
    expect(104 + riseFrom(104, 900)).toBe(900);
  });
  it("never starts above its place (a stage already below the screen)", () => expect(riseFrom(950, 900)).toBe(0));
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
    expect(timing(ARRIVAL.rise)).toEqual({ delay: 0, duration: 1000 });
    expect(timing(ARRIVAL.hud)).toEqual({ delay: 1200, duration: 600 });
  });
});
