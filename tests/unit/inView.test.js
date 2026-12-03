import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// lib/inView.js → whenInView, with a stub window and IntersectionObserver.
// The /portfolio cards' empty grid (2026-12-02): an observer callback can
// carry several entries for one block, oldest first.

let observers;
let listeners;
let frames;

beforeEach(() => {
  observers = [];
  listeners = {};
  frames = [];
  vi.stubGlobal("innerHeight", 900);
  vi.stubGlobal("innerWidth", 1440);
  vi.stubGlobal("window", {
    addEventListener: (type, fn) => ((listeners[type] ??= new Set()).add(fn)),
    removeEventListener: (type, fn) => listeners[type]?.delete(fn),
  });
  vi.stubGlobal("requestAnimationFrame", (fn) => frames.push(fn));
  vi.stubGlobal("cancelAnimationFrame", () => {});
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(cb, opts) {
        this.cb = cb;
        this.opts = opts;
        this.on = true;
        observers.push(this);
      }
      observe() {}
      disconnect() {
        this.on = false;
      }
    },
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

// A block whose box can be moved.
const block = (top, height = 300) => {
  const el = { top, height };
  el.getBoundingClientRect = () => ({ top: el.top, bottom: el.top + el.height, left: 40, right: 500, width: 460, height: el.height });
  return el;
};
const runFrames = () => {
  const run = frames;
  frames = [];
  for (const fn of run) fn(performance.now());
};

describe("whenInView", () => {
  it("fires at once for a block already in view", async () => {
    const { whenInView } = await import("../../lib/inView.js");
    const fn = vi.fn();
    whenInView(block(500), 0.1, fn);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("reads the latest entry of a batched callback: [out, in] fires", async () => {
    const { whenInView } = await import("../../lib/inView.js");
    const fn = vi.fn();
    const el = block(-1200); // mounted at the old page's scroll, above the screen
    whenInView(el, 0.1, fn);
    expect(fn).not.toHaveBeenCalled();
    el.top = 500; // the curtain lands the page at the top
    observers[0].cb([{ target: el, isIntersecting: false }, { target: el, isIntersecting: true }]);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(observers[0].on).toBe(false);
  });

  it("[in, out] waits: the block has left again", async () => {
    const { whenInView } = await import("../../lib/inView.js");
    const fn = vi.fn();
    const el = block(1200);
    whenInView(el, 0.1, fn);
    observers[0].cb([{ target: el, isIntersecting: true }, { target: el, isIntersecting: false }]);
    expect(fn).not.toHaveBeenCalled();
  });

  it("a scroll that brings the block into view fires, with no observer callback", async () => {
    const { whenInView } = await import("../../lib/inView.js");
    const fn = vi.fn();
    const el = block(-1200);
    whenInView(el, 0.1, fn);
    el.top = 500;
    for (const f of listeners.scroll) f();
    runFrames();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("the bottom share of the screen doesn't count", async () => {
    const { whenInView } = await import("../../lib/inView.js");
    const fn = vi.fn();
    whenInView(block(850), 0.1, fn); // top under 90% of 900
    expect(fn).not.toHaveBeenCalled();
    expect(observers[0].opts.rootMargin).toBe("0px 0px -10% 0px");
  });
});
