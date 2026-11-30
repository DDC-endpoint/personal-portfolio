import { describe, it, expect } from "vitest";
import { ARC, arcPose, deckPose, mixPose, rotationForProgress, centreIndex, bendFor } from "../../lib/arc.js";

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
    expect(arcPose(3, 2).rotY).toBeCloseTo((ARC.stepDeg * Math.PI) / 180);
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
});

describe("deckPose", () => {
  it("stacks cards near the centre with a small offset per index", () => {
    const a = deckPose(0, 6);
    const b = deckPose(1, 6);
    expect(Math.abs(a.x)).toBeLessThan(0.5);
    expect(b.y).not.toBe(a.y);
    expect(b.z).not.toBe(a.z);
    expect(Math.abs(b.y - a.y)).toBeLessThan(0.1);
  });
});

describe("mixPose", () => {
  const a = arcPose(1, 2);
  const b = arcPose(3, 2);
  it("is a at t 0", () => {
    expect(mixPose(a, b, 0)).toEqual(a);
  });
  it("is b at t 1", () => {
    expect(mixPose(a, b, 1)).toEqual(b);
  });
  it("interpolates the midpoint of every field", () => {
    const m = mixPose(a, b, 0.5);
    expect(m.x).toBeCloseTo((a.x + b.x) / 2);
    expect(m.scale).toBeCloseTo((a.scale + b.scale) / 2);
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
});
