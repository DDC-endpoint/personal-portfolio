import { afterEach } from "vitest";
import { ARC_KEY, ZOOM_TYPE, findZoomEdge, forgetArc, recallArc, rememberArc, zoomName } from "@/lib/zoom";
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

describe("zoomName", () => {
  test("is project- and the slug", () => {
    expect(zoomName("aloys-travels")).toBe("project-aloys-travels");
  });
  test("the navigation's transition type is zoom", () => {
    expect(ZOOM_TYPE).toBe("zoom");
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

describe("the landing a zoom Back leaves for ZoomLanding", () => {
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
