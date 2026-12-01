import { describe, it, expect } from "vitest";
import { SIGNATURE } from "../../lib/signature.js";

// The designed "DDC" signature (revisions round 2 § 2): one quick monoline pen
// line, a tall first D whose stem drops below the baseline with a hooked curl
// into its top, a compressed fast "DC", and a long straight rising underline
// through the first D's foot, drawn last.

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
const points = (stroke) => segments(stroke.d).flatMap((s) => Array.from({ length: 17 }, (_, i) => bez(s, i / 16)));
const box = (pts) => ({
  x0: Math.min(...pts.map((p) => p[0])),
  x1: Math.max(...pts.map((p) => p[0])),
  y0: Math.min(...pts.map((p) => p[1])),
  y1: Math.max(...pts.map((p) => p[1])),
});
const strokes = SIGNATURE.strokes;
const underline = strokes.at(-1);
const letters = strokes.slice(0, -1);
const of = (part) => letters.filter((s) => s.part === part).flatMap(points);
const first = box(of("D1"));
const word = box(letters.flatMap(points));
const [u0, u1] = [segments(underline.d)[0][0], segments(underline.d).at(-1)[3]];
// The underline's height (page y) at x.
const lineY = (x) => u0[1] + ((u1[1] - u0[1]) * (x - u0[0])) / (u1[0] - u0[0]);

describe("the DDC signature", () => {
  it("is strokes with a path and a positive length, in a viewBox", () => {
    expect(SIGNATURE.viewBox).toHaveLength(4);
    expect(strokes.length).toBeGreaterThanOrEqual(3);
    for (const s of strokes) {
      expect(s.d).toMatch(/^M/);
      expect(s.len).toBeGreaterThan(0);
    }
  });

  it("writes D, D, C in pen order, each as an unbroken pen line, then the underline", () => {
    expect(strokes.map((s) => s.part).filter((p, i, a) => p !== a[i - 1])).toEqual(["D1", "D2", "C", "underline"]);
    // Each letter stroke starts where the last one ended: the pen lifts only
    // after the tall D, and "DC" runs on as one line.
    for (let i = 1; i < letters.length; i++) {
      // The one deliberate pen lift: joining D1 to D2 would cross the tall D's bowl.
      if (letters[i].part === "D2" && letters[i - 1].part === "D1") continue;
      const end = segments(letters[i - 1].d).at(-1)[3];
      const start = segments(letters[i].d)[0][0];
      expect(Math.hypot(end[0] - start[0], end[1] - start[1])).toBeLessThan(1);
    }
    // The letters move left to right.
    const mid = (part) => { const b = box(of(part)); return (b.x0 + b.x1) / 2; };
    expect(mid("D1")).toBeLessThan(mid("D2"));
    expect(mid("D2")).toBeLessThan(mid("C"));
  });

  it("draws the underline last, as its longest stroke", () => {
    expect(underline.part).toBe("underline");
    for (const s of letters) expect(underline.len).toBeGreaterThanOrEqual(1.1 * s.len);
  });

  it("has a straight underline, rising gently left to right", () => {
    const segs = segments(underline.d);
    // Every control point on the chord: straight.
    const cross = (p) => Math.abs((u1[0] - u0[0]) * (p[1] - u0[1]) - (u1[1] - u0[1]) * (p[0] - u0[0])) / Math.hypot(u1[0] - u0[0], u1[1] - u0[1]);
    for (const s of segs) for (const p of s) expect(cross(p)).toBeLessThan(1);
    expect(u1[0]).toBeGreaterThan(u0[0]);
    expect(u1[1]).toBeLessThan(u0[1]); // y down: rising
    const deg = (Math.atan2(u0[1] - u1[1], u1[0] - u0[0]) * 180) / Math.PI;
    expect(deg).toBeGreaterThan(2);
    expect(deg).toBeLessThan(12);
  });

  it("starts the underline low at the left and runs it well past the word's end", () => {
    expect(u0[0]).toBeLessThanOrEqual(word.x0);
    expect(u0[1]).toBeGreaterThanOrEqual(SIGNATURE.baseline);
    expect(u1[0] - word.x1).toBeGreaterThan(0.2 * (word.x1 - word.x0));
  });

  it("has a tall first D whose stem drops below the baseline, its foot on the underline", () => {
    const h = first.y1 - first.y0;
    for (const p of ["D2", "C"]) {
      const b = box(of(p));
      expect(b.y1 - b.y0).toBeLessThan(0.7 * h);
    }
    expect(first.y1 - SIGNATURE.baseline).toBeGreaterThan(0.1 * h);
    // The foot (the D's lowest point) sits on the underline's line.
    const foot = of("D1").find((p) => p[1] === first.y1);
    expect(Math.abs(foot[1] - lineY(foot[0]))).toBeLessThan(SIGNATURE.stroke);
    // The rest of the word sits above the underline.
    for (const p of [...of("D2"), ...of("C")]) expect(p[1]).toBeLessThan(lineY(p[0]));
  });

  it("starts the first D with a hooked curl that rises into its top, with the stem's top right of its foot", () => {
    const pts = points(letters[0]);
    const top = pts.reduce((a, p) => (p[1] < a[1] ? p : a));
    // The pen starts below its top and climbs into it before the stem falls.
    expect(pts[0][1] - top[1]).toBeGreaterThan(0.03 * (first.y1 - first.y0));
    // The stem's top is right of its foot.
    const foot = of("D1").find((p) => p[1] === first.y1);
    expect(top[0]).toBeGreaterThan(foot[0]);
  });

  it("runs D C compressed: narrower together than the first D is tall", () => {
    const rest = box([...of("D2"), ...of("C")]);
    expect(rest.x1 - rest.x0).toBeLessThan(first.y1 - first.y0);
  });
});
