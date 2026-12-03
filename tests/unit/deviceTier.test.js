import { TIER_LIMITS, tierFromSignals, tierOverride, medianOf } from "@/lib/deviceTier";

const capable = { memoryGb: 8, cores: 8, reduced: false, webgl: true };

describe("tierFromSignals", () => {
  test("reduced motion gets no 3D", () => {
    expect(tierFromSignals({ reduced: true, webgl: true })).toBe("none");
  });

  test("no WebGL gets no 3D", () => {
    expect(tierFromSignals({ reduced: false, webgl: false })).toBe("none");
  });

  test("little memory is lite", () => {
    expect(tierFromSignals({ memoryGb: 2, cores: 8, reduced: false, webgl: true })).toBe("lite");
  });

  test("few cores is lite", () => {
    expect(tierFromSignals({ memoryGb: 8, cores: 2, reduced: false, webgl: true })).toBe("lite");
  });

  test("slow frames are lite", () => {
    expect(tierFromSignals({ ...capable, frameMs: 40 })).toBe("lite");
  });

  test("missing memory and cores with fast frames is full", () => {
    expect(tierFromSignals({ frameMs: 12, reduced: false, webgl: true })).toBe("full");
  });

  test("the limits themselves pass", () => {
    const { minMemoryGb, minCores, maxFrameMs } = TIER_LIMITS;
    expect(tierFromSignals({ memoryGb: minMemoryGb, cores: minCores, frameMs: maxFrameMs, reduced: false, webgl: true })).toBe("full");
  });
});

describe("tierOverride", () => {
  test("reads ?tier=", () => {
    expect(tierOverride("?tier=lite")).toBe("lite");
    expect(tierOverride("?a=1&tier=full")).toBe("full");
  });

  test("no or unknown value is null", () => {
    expect(tierOverride("")).toBe(null);
    expect(tierOverride("?tier=ultra")).toBe(null);
  });
});

describe("medianOf", () => {
  test("odd and even counts", () => {
    expect(medianOf([30, 10, 20])).toBe(20);
    expect(medianOf([16, 17, 40, 15])).toBe(16.5);
  });
});
