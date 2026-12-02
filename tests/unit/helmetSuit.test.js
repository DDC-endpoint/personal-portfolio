import { describe, it, expect } from "vitest";
import { SUIT, SUIT_WINDOWS, easeOutBack, ignite, local, stepSuit, suitAt } from "../../lib/helmetSuit.js";

// The helmet easter egg's suit-up timeline (docs/v5/helmet.md).
describe("helmet suit-up", () => {
  it("runs about 1.2 s on, in order: headset off, crown, sides, faceplate, then the eyes", () => {
    expect(SUIT.onS).toBeCloseTo(1.2, 5);
    const w = SUIT_WINDOWS;
    expect(w.headset[0]).toBe(0);
    expect(w.crown[0]).toBeLessThan(w.sides[0]);
    expect(w.sides[0]).toBeLessThan(w.face[0]);
    expect(w.face[1]).toBeLessThanOrEqual(w.eyes[1]);
    expect(w.eyes[0]).toBeGreaterThanOrEqual(w.face[0]);
    expect(Math.max(...Object.values(w).map(([, b]) => b))).toBeCloseTo(SUIT.onS, 5);
  });

  it("p = 0 is the headset alone, exactly at rest; p = 1 the helmet alone, exactly seated", () => {
    const off = suitAt(0);
    expect(off.headset).toEqual({ drop: 0, fade: 1, gone: false });
    for (const k of ["crown", "chin", "sides", "face"]) expect(off[k]).toEqual({ k: 0, seat: 0, fade: 0 });
    expect(off.eyes).toBe(0);
    const on = suitAt(1);
    expect(on.headset.fade).toBe(0);
    expect(on.headset.gone).toBe(true);
    for (const k of ["crown", "chin", "sides", "face"]) expect(on[k]).toEqual({ k: 1, seat: 1, fade: 1 });
    expect(on.eyes).toBe(1);
  });

  it("the crown starts after the headset has begun to go, and the eyes light last", () => {
    const early = suitAt(0.15 / SUIT.onS);
    expect(early.headset.fade).toBeLessThan(1);
    expect(early.crown.k).toBe(0);
    const late = suitAt(0.95 / SUIT.onS);
    expect(late.face.k).toBeGreaterThan(0);
    expect(late.eyes).toBe(0);
  });

  it("windows' progress is linear and clamped", () => {
    expect(local(0, [0.2, 0.6])).toBe(0);
    expect(local(0.4 / SUIT.onS, [0.2, 0.6])).toBeCloseTo(0.5, 6);
    expect(local(1, [0.2, 0.6])).toBe(1);
  });

  it("the seat overshoots a little, then settles at 1", () => {
    const peak = Math.max(...Array.from({ length: 101 }, (_, i) => easeOutBack(i / 100, 0.9)));
    expect(peak).toBeGreaterThan(1);
    expect(peak).toBeLessThan(1.08);
    expect(easeOutBack(1, 0.9)).toBeCloseTo(1, 10);
    expect(easeOutBack(0, 0.9)).toBeCloseTo(0, 10);
  });

  it("the eyes flicker, dip, then come on", () => {
    expect(ignite(0)).toBe(0);
    expect(ignite(0.17)).toBeGreaterThan(0.7);
    expect(ignite(0.31)).toBeLessThan(0.3);
    expect(ignite(1)).toBe(1);
  });

  it("steps on to 1 in about onS (plus the speed's ramp), then rests", () => {
    const s = { p: 0, v: 0 };
    let t = 0;
    while (stepSuit(s, 1, 1 / 60)) t += 1 / 60;
    expect(s.p).toBe(1);
    expect(s.v).toBe(0);
    expect(t).toBeGreaterThan(SUIT.onS);
    expect(t).toBeLessThan(SUIT.onS + 0.2);
    expect(stepSuit(s, 1, 1 / 60)).toBe(false);
  });

  it("off runs back in about offS", () => {
    const s = { p: 1, v: 0 };
    let t = 0;
    while (stepSuit(s, 0, 1 / 60)) t += 1 / 60;
    expect(s.p).toBe(0);
    expect(t).toBeGreaterThan(SUIT.offS);
    expect(t).toBeLessThan(SUIT.offS + 0.2);
  });

  it("a press mid-way turns round smoothly from where it is (no jump in p)", () => {
    const s = { p: 0, v: 0 };
    for (let i = 0; i < 36; i++) stepSuit(s, 1, 1 / 60);
    const mid = s.p;
    expect(mid).toBeGreaterThan(0.3);
    expect(mid).toBeLessThan(0.7);
    let prev = s.p, maxJump = 0, peak = s.p;
    while (stepSuit(s, 0, 1 / 60)) {
      maxJump = Math.max(maxJump, Math.abs(s.p - prev));
      peak = Math.max(peak, s.p);
      prev = s.p;
    }
    expect(s.p).toBe(0);
    // It carries on a touch, then comes back; never faster than full speed.
    expect(peak - mid).toBeLessThan(0.05);
    expect(maxJump).toBeLessThanOrEqual(1 / SUIT.offS / 60 + 1e-9);
  });

  it("a long frame (a hidden tab) never jumps more than 50 ms of motion", () => {
    const s = { p: 0, v: 1 / SUIT.onS };
    stepSuit(s, 1, 5);
    expect(s.p).toBeLessThanOrEqual(0.05 / SUIT.onS + 1e-9);
  });
});
