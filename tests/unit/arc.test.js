import { describe, it, expect } from "vitest";
import { ARC, ARC_VIEW, DECK_ARC, BEND_GAIN, DWELL, arcPose, rotationForProgress, centreIndex, bendFor, dwell, progressForRotation } from "../../lib/arc.js";
import { CARD } from "../../components/work/arcMaterial.js";

describe("arcPose", () => {
  it("puts the card at the rotation at the front centre, facing the camera", () => {
    const p = arcPose(2, 2);
    expect(p.x).toBeCloseTo(0);
    expect(p.rotY).toBeCloseTo(0);
    expect(p.scale).toBe(1.35);
    expect(p.z).toBeCloseTo(ARC.radius);
  });
  it("puts cards after the centre to the right, and before it to the left", () => {
    expect(arcPose(3, 2).x).toBeGreaterThan(0);
    expect(arcPose(1, 2).x).toBeLessThan(0);
  });
  it("sits the side cards further back than the centre card", () => {
    const centre = arcPose(2, 2);
    expect(arcPose(1, 2).z).toBeLessThan(centre.z);
    expect(arcPose(3, 2).z).toBeLessThan(centre.z);
  });
  it("is symmetric about the centre", () => {
    const left = arcPose(1, 2);
    const right = arcPose(3, 2);
    expect(left.x).toBeCloseTo(-right.x);
    expect(left.z).toBeCloseTo(right.z);
    expect(left.rotY).toBeCloseTo(-right.rotY);
  });
  it("turns each card to face outward from the circle", () => {
    // The normal of a card facing outward is (sin rotY, 0, cos rotY) and must
    // point the same way as the card's position (x, z) from the circle's centre.
    for (const [index, rotation] of [[1, 2], [3, 2], [4, 2], [0, 2.4], [6, 2]]) {
      const p = arcPose(index, rotation);
      expect(Math.sign(Math.sin(p.rotY))).toBe(Math.sign(p.x));
      expect(Math.cos(p.rotY)).toBeGreaterThan(0);
    }
  });
  it("shrinks a card to sideScale one step away and no further", () => {
    expect(arcPose(3, 2).scale).toBeCloseTo(ARC.sideScale);
    expect(arcPose(5, 2).scale).toBeCloseTo(ARC.sideScale);
    expect(arcPose(2.5, 2).scale).toBeCloseTo((ARC.centreScale + ARC.sideScale) / 2);
  });
  it("keeps rotZ at 0", () => {
    expect(arcPose(4, 2).rotZ).toBe(0);
  });
  it("lies on a circle of the configured radius in the XZ plane", () => {
    for (let i = 0; i < 6; i++) {
      const p = arcPose(i, 2.3);
      expect(Math.hypot(p.x, p.z)).toBeCloseTo(ARC.radius);
      expect(p.y).toBe(0);
    }
  });
  it("uses a custom radius from partial opts, and keeps the other defaults", () => {
    const p = arcPose(3, 2, { radius: 4 });
    expect(Math.hypot(p.x, p.z)).toBeCloseTo(4);
    expect(p.scale).toBeCloseTo(ARC.sideScale);
  });
  it("puts cards more than 90 degrees round behind the origin (z < 0)", () => {
    expect(arcPose(2 + 90 / ARC.stepDeg + 0.5, 2).z).toBeLessThan(0);
  });
});

describe("the arc's defaults", () => {
  it("turn the side cards visibly away, a step round and further", () => {
    expect(Math.abs(arcPose(3, 2).rotY)).toBeCloseTo((ARC.stepDeg * Math.PI) / 180);
    expect(Math.abs(arcPose(3, 2).rotY)).toBeGreaterThan(0.15);
  });
  it("show the centre card and its two neighbours either side in front of the circle", () => {
    for (const d of [-2, -1, 0, 1, 2]) expect(arcPose(2 + d, 2).z).toBeGreaterThan(0);
  });
});

describe("rotationForProgress", () => {
  it("maps 0..1 to 0..count-1", () => {
    expect(rotationForProgress(0, 6)).toBe(0);
    expect(rotationForProgress(1, 6)).toBe(5);
    expect(rotationForProgress(0.5, 5)).toBeCloseTo(2);
  });
  it("clamps p", () => {
    expect(rotationForProgress(-1, 6)).toBe(0);
    expect(rotationForProgress(3, 6)).toBe(5);
  });
  it("returns 0 for NaN input", () => {
    expect(rotationForProgress(NaN, 6)).toBe(0);
    expect(rotationForProgress(0.5, NaN)).toBe(0);
    expect(rotationForProgress(Infinity, 6)).toBe(0);
  });
  it("returns 0 for a count of 0 or 1", () => {
    expect(rotationForProgress(1, 0)).toBe(0);
    expect(rotationForProgress(1, 1)).toBe(0);
  });
});

describe("centreIndex", () => {
  it("rounds the rotation to the nearest card", () => {
    expect(centreIndex(2.6, 6)).toBe(3);
    expect(centreIndex(2.4, 6)).toBe(2);
  });
  it("clamps to the shelf", () => {
    expect(centreIndex(-1, 6)).toBe(0);
    expect(centreIndex(9, 6)).toBe(5);
  });
  it("returns 0 for NaN input", () => {
    expect(centreIndex(NaN, 6)).toBe(0);
    expect(centreIndex(2, NaN)).toBe(0);
  });
  it("returns 0 for a count of 0 or 1", () => {
    expect(centreIndex(3, 0)).toBe(0);
    expect(centreIndex(3, 1)).toBe(0);
  });
});

describe("bendFor", () => {
  it("is proportional to velocity for small velocities", () => {
    expect(bendFor(1)).toBeGreaterThan(0);
    expect(bendFor(-1)).toBeCloseTo(-bendFor(1));
    expect(bendFor(2)).toBeCloseTo(2 * bendFor(1));
  });
  it("clamps to ±maxBend", () => {
    expect(bendFor(1e4)).toBe(0.35);
    expect(bendFor(-1e4)).toBe(-0.35);
    expect(bendFor(0)).toBe(0);
  });
  it("saturates at maxBend from a velocity of maxBend / BEND_GAIN", () => {
    expect(bendFor(ARC.maxBend / BEND_GAIN)).toBe(ARC.maxBend);
    expect(bendFor(ARC.maxBend / BEND_GAIN + 1)).toBe(ARC.maxBend);
    expect(bendFor(ARC.maxBend / BEND_GAIN / 2)).toBeCloseTo(ARC.maxBend / 2);
  });
  it("uses a custom maxBend from partial opts", () => {
    expect(bendFor(1e4, { maxBend: 0.2 })).toBe(0.2);
    expect(bendFor(-1e4, { maxBend: 0.2 })).toBe(-0.2);
  });
  it("returns 0 for NaN or infinite velocity", () => {
    expect(bendFor(NaN)).toBe(0);
    expect(bendFor(Infinity)).toBe(0);
  });
});

describe("dwell", () => {
  it("keeps whole and half cards where they are", () => {
    for (const r of [0, 0.5, 1, 2.5, 5]) expect(dwell(r)).toBeCloseTo(r, 10);
  });
  it("lingers near a whole card: a quarter card on is less than a quarter shown", () => {
    expect(dwell(1.25)).toBeLessThan(1.25);
    expect(dwell(1.75)).toBeGreaterThan(1.75);
  });
  it("is monotonic, so it never turns the shelf backwards", () => {
    let prev = dwell(0);
    for (let r = 0.01; r <= 5; r += 0.01) {
      const v = dwell(r);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
  });
  it("leaves the centre card as it was", () => {
    for (let r = 0; r <= 5; r += 0.05) expect(centreIndex(dwell(r), 6)).toBe(centreIndex(r, 6));
  });
  it("has slope 1 - strength at a whole card", () => {
    const h = 1e-5;
    expect((dwell(2 + h) - dwell(2 - h)) / (2 * h)).toBeCloseTo(1 - DWELL, 4);
  });
  it("is the identity at strength 0, and finite for bad input", () => {
    expect(dwell(1.3, 0)).toBeCloseTo(1.3);
    expect(dwell(NaN)).toBe(0);
    expect(Number.isFinite(dwell(1.3, NaN))).toBe(true);
  });
});

describe("progressForRotation", () => {
  it("is the inverse of the pinned scroll's mapping", () => {
    for (const p of [0, 0.1, 0.4, 0.5, 0.77, 1]) {
      const rot = dwell(rotationForProgress(p, 6));
      expect(progressForRotation(rot, 6)).toBeCloseTo(p, 6);
    }
  });
  it("maps whole cards to i / (count - 1)", () => {
    for (let i = 0; i < 6; i++) expect(progressForRotation(i, 6)).toBeCloseTo(i / 5, 6);
  });
  it("clamps, and is finite for bad input", () => {
    expect(progressForRotation(-3, 6)).toBeCloseTo(0, 9);
    expect(progressForRotation(99, 6)).toBeCloseTo(1, 6);
    expect(progressForRotation(NaN, 6)).toBeCloseTo(0, 9);
    expect(progressForRotation(2, 1)).toBe(0);
  });
});

describe("the card shape and spacing (revisions R6)", () => {
  it("the card is 16:10 landscape", () => {
    expect(CARD.w / CARD.h).toBeCloseTo(1.6, 2);
  });
  it("the neighbours clear the centre card, so about three cards read on the arc", () => {
    const gap = arcPose(1, 0).x - arcPose(0, 0).x;
    const halves = ((ARC.centreScale + ARC.sideScale) * CARD.w) / 2;
    expect(gap).toBeGreaterThan(halves);
  });
});

// Q4: the centre card at 85% of the pre-R6 width, neighbours shoulder to
// shoulder. Projects each card's corners through the ArcScene camera (a box
// of the given aspect, the camera framing ARC_VIEW) and measures the spans.
function spans(aspect, W = 1000) {
  const tan = Math.tan(((ARC_VIEW.fov / 2) * Math.PI) / 180);
  const H = W / aspect;
  const dist = (CARD.w * ARC.centreScale) / ARC_VIEW.width / (2 * tan * aspect);
  const cam = [0, ARC_VIEW.lift * dist, ARC.radius + dist];
  const norm = (v) => v.map((a) => a / Math.hypot(...v));
  const f = norm([-cam[0], -cam[1], -dist]);
  const r = norm([-f[2], 0, f[0]]);
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const px = (p) => {
    const d = p.map((a, i) => a - cam[i]);
    const z = d[0] * f[0] + d[1] * f[1] + d[2] * f[2];
    return W / 2 + ((d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) / z / (tan * aspect)) * (W / 2);
  };
  return [-2, -1, 0, 1, 2].map((i) => {
    const p = arcPose(i, 0);
    const xs = [];
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const lx = (sx * CARD.w * p.scale) / 2;
      const ly = (sy * CARD.h * p.scale) / 2;
      xs.push(px([p.x + lx * Math.cos(p.rotY), ly, p.z - lx * Math.sin(p.rotY)]));
    }
    return [Math.min(...xs), Math.max(...xs)];
  });
}
describe("Q4 tuning", () => {
  for (const aspect of [1.6, 16 / 9]) {
    it(`centre card is 85% of the pre-R6 width, neighbours gap 0-6% of it (aspect ${aspect.toFixed(2)})`, () => {
      const s = spans(aspect);
      const w = s[2][1] - s[2][0];
      // pre-R6 centre card: 515.7 / 1440 of the width
      expect(w / ((515.7 / 1440) * 1000) / 0.85).toBeGreaterThan(0.97);
      expect(w / ((515.7 / 1440) * 1000) / 0.85).toBeLessThan(1.03);
      for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 4]]) {
        const gap = s[b][0] - s[a][1];
        expect(gap).toBeGreaterThan(0);
        expect(gap).toBeLessThan(0.06 * w);
      }
    });
  }
  it("the phone deck keeps the pre-Q4 neighbour scale", () => {
    expect(DECK_ARC).toEqual({ radius: 6, stepDeg: 20, sideScale: 1.15 });
  });
});
