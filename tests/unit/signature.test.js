import { describe, it, expect } from "vitest";
import { SIGNATURE } from "../../lib/signature.js";

// Damian's own signature as smooth pen strokes: the D's stem, the D with its
// long tail, "di" in one line, the i's dot, then the doubled-back underline,
// drawn last. The paths must draw steadily: smooth joins, no jitter.

// "M x y C x y x y x y ..." → its cubic segments, as [[x, y] × 4].
function segments(d) {
  const n = d.match(/-?\d+(\.\d+)?/g).map(Number);
  const segs = [];
  let at = [n[0], n[1]];
  for (let i = 2; i + 5 < n.length + 1; i += 6) {
    const s = [at, [n[i], n[i + 1]], [n[i + 2], n[i + 3]], [n[i + 4], n[i + 5]]];
    segs.push(s);
    at = s[3];
  }
  return segs;
}
const bez = ([a, b, c, d], t) => {
  const u = 1 - t;
  return [0, 1].map((k) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]);
};
const strokes = SIGNATURE.strokes;
const angle = ([x, y]) => Math.atan2(y, x);
const turn = (a, b) => {
  const d = Math.abs(a - b) % (2 * Math.PI);
  return ((d > Math.PI ? 2 * Math.PI - d : d) * 180) / Math.PI;
};

describe("the signature", () => {
  it("is strokes with a path and a positive length, in a viewBox", () => {
    expect(SIGNATURE.viewBox).toHaveLength(4);
    for (const s of strokes) {
      expect(s.d).toMatch(/^M[^M]*$/);
      expect(s.len).toBeGreaterThan(0);
    }
  });

  it("draws stem, D, di, the dot, then the underline last", () => {
    expect(strokes.map((s) => s.part)).toEqual(["stem", "D", "di", "dot", "underline"]);
  });

  it("stays inside its viewBox", () => {
    const [x0, y0, w, h] = SIGNATURE.viewBox;
    for (const s of strokes)
      for (const seg of segments(s.d))
        for (let i = 0; i <= 16; i++) {
          const [x, y] = bez(seg, i / 16);
          expect(x).toBeGreaterThanOrEqual(x0);
          expect(x).toBeLessThanOrEqual(x0 + w);
          expect(y).toBeGreaterThanOrEqual(y0);
          expect(y).toBeLessThanOrEqual(y0 + h);
        }
  });

  it("joins its curves smoothly (no kinks), except the one cusp where the pen turns back at the i's top", () => {
    let cusps = 0;
    for (const s of strokes) {
      const segs = segments(s.d);
      for (let i = 1; i < segs.length; i++) {
        const a = segs[i - 1], b = segs[i];
        const into = angle([a[3][0] - a[2][0], a[3][1] - a[2][1]]);
        const out = angle([b[1][0] - b[0][0], b[1][1] - b[0][1]]);
        if (turn(into, out) > 15) cusps++;
      }
    }
    expect(cusps).toBe(1);
  });

  it("is a few long curves, not a jittery trace", () => {
    for (const s of strokes) {
      const segs = segments(s.d);
      const mean = s.len / segs.length;
      if (s.part !== "dot") expect(mean).toBeGreaterThan(60);
    }
  });
});
