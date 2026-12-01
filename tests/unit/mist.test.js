import { describe, it, expect } from "vitest";
import { MIST, mistWanted, liveStamps, mistSuppressed } from "../../lib/mist.js";
import { TRAIL } from "../../lib/trail.js";

describe("mist", () => {
  it("is half the hero mist's strength", () => {
    expect(MIST.alpha).toBeCloseTo(TRAIL.mistAlpha / 2, 10);
  });

  it("is wanted only with a fine pointer, motion and colours", () => {
    expect(mistWanted({ finePointer: true, reducedMotion: false, forcedColors: false })).toBe(true);
    expect(mistWanted({ finePointer: false, reducedMotion: false, forcedColors: false })).toBe(false);
    expect(mistWanted({ finePointer: true, reducedMotion: true, forcedColors: false })).toBe(false);
    expect(mistWanted({ finePointer: true, reducedMotion: false, forcedColors: true })).toBe(false);
  });

  it("keeps only stamps younger than the trail's life", () => {
    const stamps = [{ t: 0 }, { t: 400 }, { t: 900 }];
    expect(liveStamps(stamps, 1000)).toEqual([{ t: 900 }]);
    expect(liveStamps(stamps, 450)).toEqual([{ t: 0 }, { t: 400 }, { t: 900 }]); // none is half a second old yet
    expect(liveStamps(stamps, 2000)).toEqual([]);
    expect(liveStamps([], 5)).toEqual([]);
  });

  it("steps aside only for a drawing hero on screen", () => {
    expect(mistSuppressed({ heroOnScreen: true, heroHas3D: true })).toBe(true);
    expect(mistSuppressed({ heroOnScreen: true, heroHas3D: false })).toBe(false);
    expect(mistSuppressed({ heroOnScreen: false, heroHas3D: true })).toBe(false);
  });
});
