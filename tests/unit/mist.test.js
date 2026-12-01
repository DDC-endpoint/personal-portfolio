import { describe, it, expect } from "vitest";
import { MIST, mistWanted, liveStamps, mistSuppressed } from "../../lib/mist.js";
import { TRAIL } from "../../lib/trail.js";

describe("mist", () => {
  it("stays a faint wash, well under the hero mist's own alpha", () => {
    // Measured basis in lib/mist.js: the 2D peak is about half the hero's.
    expect(MIST.alpha).toBeGreaterThan(0);
    expect(MIST.alpha).toBeLessThan(TRAIL.mistAlpha);
    expect(MIST.alpha / TRAIL.mistAlpha).toBeGreaterThan(0.4);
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

  it("steps aside only where the 3D trail draws: over a drawn stage, headset not drawn away", () => {
    expect(mistSuppressed({ overDrawnStage: {}, headsetLayerOpacity: "" })).toBe(true);
    expect(mistSuppressed({ overDrawnStage: {}, headsetLayerOpacity: "0.4" })).toBe(true);
    expect(mistSuppressed({ overDrawnStage: {}, headsetLayerOpacity: "0" })).toBe(false); // the exit drew it away
    expect(mistSuppressed({ overDrawnStage: null, headsetLayerOpacity: "" })).toBe(false); // off the stage
    expect(mistSuppressed({ overDrawnStage: undefined, headsetLayerOpacity: undefined })).toBe(false);
  });
});
