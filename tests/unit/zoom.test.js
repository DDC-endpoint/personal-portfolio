import { afterEach } from "vitest";
import { ARC_KEY, ZOOM_EASE, ZOOM_MS, coverBox, cubicBezier, easeZoom, findZoomEdge, flightFrames, forgetArc, mix, placeAt, recallArc, rememberArc } from "@/lib/zoom";
import { intercept } from "@/lib/pageTransition";

// A sessionStorage stand-in (vitest runs in node: there is none).
function stubStorage() {
  const data = new Map();
  globalThis.sessionStorage = {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
  };
  return data;
}

afterEach(() => {
  delete globalThis.sessionStorage;
});

// Applies "translate(Xpx, Ypx) scale(A, B)" (transform-origin 0 0) to a point.
function apply(transform, [px, py]) {
  const m = /translate\((-?[\d.e-]+)px, (-?[\d.e-]+)px\) scale\((-?[\d.e-]+), (-?[\d.e-]+)\)/.exec(transform);
  const [tx, ty, a, b] = m.slice(1).map(Number);
  return [tx + a * px, ty + b * py];
}
// Where the shot (inner box laid out at `inner`) is drawn on screen, through
// both transforms: { x, y, w, h }.
function drawn(k, inner) {
  const [x0, y0] = apply(k.outer, apply(k.inner, [0, 0]));
  const [x1, y1] = apply(k.outer, apply(k.inner, [inner.w, inner.h]));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
// The outer (clipping) box on screen.
function box(k, base) {
  const [x0, y0] = apply(k.outer, [0, 0]);
  const [x1, y1] = apply(k.outer, [base.w, base.h]);
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
const close = (a, b, d = 0.01) => {
  for (const k of ["x", "y", "w", "h"]) expect(Math.abs(a[k] - b[k])).toBeLessThan(d);
};

describe("the zoom's flight", () => {
  const card = { x: 120, y: 340, w: 400, h: 500 }; // a 4:5 card
  const hero = { x: 300, y: 260, w: 1000, h: 625 }; // the 16:10 hero
  const r = 1440 / 900;

  test("the view transition's timing: 0.7 s on cubic-bezier(0.22, 1, 0.36, 1)", () => {
    expect(ZOOM_MS).toBe(700);
    expect(ZOOM_EASE).toEqual([0.22, 1, 0.36, 1]);
  });
  test("the ease matches CSS's cubic-bezier at its ends and is monotonic", () => {
    expect(easeZoom(0)).toBe(0);
    expect(easeZoom(1)).toBe(1);
    let last = 0;
    for (let t = 0.01; t < 1; t += 0.01) {
      const v = easeZoom(t);
      expect(v).toBeGreaterThanOrEqual(last);
      last = v;
    }
    // An ease-out: well past halfway at the half.
    expect(easeZoom(0.5)).toBeGreaterThan(0.85);
    // linear is the identity
    const lin = cubicBezier(0, 0, 1, 1);
    expect(lin(0.3)).toBeCloseTo(0.3, 5);
  });
  test("the shot covers the box, cropped from the top and centred across (object-fit: cover; object-position: top)", () => {
    const base = hero;
    const inner = coverBox(base, r);
    const k = placeAt(card, base, inner);
    close(box(k, base), card);
    const d = drawn(k, inner);
    // As tall as the 4:5 card, wider than it, centred, from its top.
    expect(d.h).toBeCloseTo(card.h, 3);
    expect(d.w).toBeCloseTo(card.h * r, 3);
    expect(d.y).toBeCloseTo(card.y, 3);
    expect(d.x + d.w / 2).toBeCloseTo(card.x + card.w / 2, 3);
  });
  test("its frames start on the card and land on the hero exactly", () => {
    const base = hero;
    const inner = coverBox(base, r);
    const k = flightFrames(card, hero, base, inner);
    expect(k.outer[0].offset).toBe(0);
    expect(k.outer.at(-1).offset).toBe(1);
    expect(k.inner).toHaveLength(k.outer.length);
    close(box({ outer: k.outer[0].transform }, base), card);
    close(box({ outer: k.outer.at(-1).transform }, base), hero);
    // At the end both boxes are at rest: the overlay is the hero's own box.
    expect(k.outer.at(-1).transform).toBe(`translate(300px, 260px) scale(1, 1)`);
    expect(k.inner.at(-1).transform).toBe(`translate(0px, 0px) scale(1, 1)`);
    close(drawn({ outer: k.outer.at(-1).transform, inner: k.inner.at(-1).transform }, inner), hero);
  });
  test("in between, the box is the eased mix of the two rectangles", () => {
    const base = hero;
    const inner = coverBox(base, r);
    const k = flightFrames(card, hero, base, inner);
    const i = Math.round(k.outer.length / 3);
    const t = k.outer[i].offset;
    close(box({ outer: k.outer[i].transform }, base), mix(card, hero, easeZoom(t)), 0.05);
  });
  test("transforms only: every keyframe carries an offset and a transform, nothing else", () => {
    const k = flightFrames(hero, card, hero, coverBox(hero, r));
    for (const f of [...k.outer, ...k.inner]) expect(Object.keys(f).sort()).toEqual(["offset", "transform"]);
  });
  test("back out, it lands on the card", () => {
    const base = hero;
    const inner = coverBox(base, r);
    const k = flightFrames(hero, card, base, inner);
    close(box({ outer: k.outer.at(-1).transform }, base), card);
  });
});

describe("rememberArc / recallArc", () => {
  test("recall returns the slug remembered, under ddc:arc", () => {
    const data = stubStorage();
    rememberArc("aloys-travels");
    expect(data.get("ddc:arc")).toBe("aloys-travels");
    expect(ARC_KEY).toBe("ddc:arc");
    expect(recallArc()).toBe("aloys-travels");
  });
  test("nothing remembered: null", () => {
    stubStorage();
    expect(recallArc()).toBeNull();
  });
  test("forgetArc clears it", () => {
    stubStorage();
    rememberArc("aloys-travels");
    forgetArc();
    expect(recallArc()).toBeNull();
  });
  test("a sessionStorage that throws: recall is null, remember and forget don't throw", () => {
    globalThis.sessionStorage = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
      removeItem: () => {
        throw new Error("denied");
      },
    };
    expect(() => rememberArc("aloys-travels")).not.toThrow();
    expect(recallArc()).toBeNull();
    expect(() => forgetArc()).not.toThrow();
  });
  test("no sessionStorage at all: null", () => {
    expect(recallArc()).toBeNull();
  });
});

describe("findZoomEdge", () => {
  const edges = [
    { from: "/portfolio", to: "/work/aloys-travels", slug: "aloys-travels" },
    { from: "/work/aloys-travels", to: "/work/the-dawn-hotel", slug: "the-dawn-hotel" },
  ];
  test("Back across a zoom finds it", () => {
    expect(findZoomEdge(edges, "/work/aloys-travels", "/portfolio")).toBe(edges[0]);
  });
  test("Forward across it finds it too", () => {
    expect(findZoomEdge(edges, "/portfolio", "/work/aloys-travels")).toBe(edges[0]);
  });
  test("the latest edge between two pages wins", () => {
    const again = { from: "/portfolio", to: "/work/aloys-travels", slug: "aloys-travels", n: 2 };
    expect(findZoomEdge([...edges, again], "/work/aloys-travels", "/portfolio")).toBe(again);
  });
  test("a step no zoom made: null", () => {
    expect(findZoomEdge(edges, "/services", "/portfolio")).toBeNull();
    expect(findZoomEdge([], "/work/aloys-travels", "/portfolio")).toBeNull();
  });
  describe("by history entry", () => {
    const keyed = [{ from: "/portfolio", to: "/work/aloys-travels", slug: "aloys-travels", fromKey: "k1", toKey: "k2" }];
    test("the step between the zoom's own entries finds it, either way", () => {
      expect(findZoomEdge(keyed, "/work/aloys-travels", "/portfolio", { a: "k2", b: "k1" })).toBe(keyed[0]);
      expect(findZoomEdge(keyed, "/portfolio", "/work/aloys-travels", { a: "k1", b: "k2" })).toBe(keyed[0]);
    });
    test("the same two URLs on other entries (a curtain step) is not the zoom", () => {
      expect(findZoomEdge(keyed, "/work/aloys-travels", "/portfolio", { a: "k3", b: "k1" })).toBeNull();
      expect(findZoomEdge(keyed, "/portfolio", "/work/aloys-travels", { a: "k4", b: "k5" })).toBeNull();
    });
    test("without keys on the step or the edge, the URL pair decides", () => {
      expect(findZoomEdge(keyed, "/work/aloys-travels", "/portfolio")).toBe(keyed[0]);
      expect(findZoomEdge(edges, "/work/aloys-travels", "/portfolio", { a: "k9", b: "k8" })).toBe(edges[0]);
    });
  });
});

describe("intercept passes over zoom links", () => {
  const here = { origin: "https://damiandc.com", pathname: "/portfolio" };
  const left = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, defaultPrevented: false };
  test("a link with data-zoom: null, so the curtain doesn't play", () => {
    const href = "https://damiandc.com/work/aloys-travels";
    const anchor = { href, origin: here.origin, target: "", download: false, raw: "/work/aloys-travels", zoom: true };
    expect(intercept(left, anchor, here)).toBeNull();
    expect(intercept(left, { ...anchor, zoom: false }, here)).toEqual({ kind: "transition", path: "/work/aloys-travels", hash: "" });
  });
});

describe("the landing a zoom leaves for ZoomLanding", () => {
  test("it is taken once, by the page it is for", async () => {
    const { setLanding, takeLanding } = await import("@/components/transition/zoomState");
    setLanding({ path: "/portfolio", top: 640 });
    expect(takeLanding("/services")).toBeNull();
    expect(takeLanding("/portfolio")).toEqual({ path: "/portfolio", top: 640 });
    expect(takeLanding("/portfolio")).toBeNull();
  });
  test("a superseded one is cleared, so a later curtain visit to that path isn't scrolled", async () => {
    const { clearLanding, setLanding, takeLanding } = await import("@/components/transition/zoomState");
    setLanding({ path: "/portfolio", top: 640 });
    clearLanding();
    expect(takeLanding("/portfolio")).toBeNull();
  });
});
