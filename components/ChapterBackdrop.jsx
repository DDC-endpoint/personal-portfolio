"use client";
import { useEffect, useRef } from "react";
import { backdropRgb, chapterAt } from "@/lib/chapters";

// The chapter backdrop (docs/v5/design.md § 5.2): a fixed layer under the
// page that eases between ivory and navy (600 ms, globals.css) as each
// data-chapter="navy" element crosses the middle of the viewport, and names
// the chapter on <html> as data-chapter-now, which switches the whole page's
// tokens with it (globals.css): tagged or not, everything but the curtain and
// data-chapter-fixed elements. For the 600 ms after a change it also sets
// data-chapter-switching, which eases the page's text and rules alongside.
// While it runs, the body stops painting its own ivory, so this layer shows.
//
// Driven by the window's scroll event: Lenis moves the native scroll position,
// so this follows it, and it works as well with no Lenis (reduced motion). A
// scroll timeline wouldn't fit: the colour eases over time once a boundary is
// crossed, it isn't scrubbed by the scroll. Per frame it reads only scrollY;
// the sections' bounds are measured on mount and again when the page or the
// viewport changes size.
//
// A jump isn't a scroll: when the scroll position moves by more than a screen
// and a half between two updates (a client-side back navigation restoring its
// scroll after this mounted, a link to a far anchor with no smooth scroll),
// the colour lands at once instead of easing across the chapters it skipped.
// Smooth scrolling moves in small steps, so it still eases.
//
// A navy card or the menu uses data-chapter-fixed="navy" instead, so it
// never turns the page navy and never follows the scroll.
const CHAPTERS = "[data-chapter]";
const EASE_MS = 600;

export default function ChapterBackdrop() {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    const root = document.documentElement;
    let sections = [];
    let half = window.innerHeight / 2;
    let chapter = null;
    let dark = null;
    let frame = 0;
    let live = false; // easing: not for the first colour, nor reduced motion
    let switching = 0;
    let lastY = window.scrollY;

    const measure = () => {
      const y = window.scrollY;
      half = window.innerHeight / 2;
      sections = [...document.querySelectorAll(CHAPTERS)].map((s) => {
        const r = s.getBoundingClientRect();
        return { top: r.top + y, bottom: r.bottom + y, chapter: s.dataset.chapter };
      });
    };

    const update = () => {
      const next = chapterAt(sections, window.scrollY + half);
      const isDark = root.classList.contains("dark");
      const jumped = Math.abs(window.scrollY - lastY) > window.innerHeight * 1.5;
      lastY = window.scrollY;
      if (next === chapter && isDark === dark) return;
      if (live && jumped && next !== chapter) {
        // Land at once: no transition for this change (re-armed next frame).
        delete el.dataset.live;
        chapter = next;
        dark = isDark;
        root.dataset.chapterNow = next;
        el.style.backgroundColor = `rgb(${backdropRgb(next, isDark).join(", ")})`;
        void el.offsetHeight;
        requestAnimationFrame(() => {
          if (live) el.dataset.live = "";
        });
        return;
      }
      if (live && next !== chapter) {
        root.dataset.chapterSwitching = "";
        clearTimeout(switching);
        switching = setTimeout(() => delete root.dataset.chapterSwitching, EASE_MS);
      }
      chapter = next;
      dark = isDark;
      root.dataset.chapterNow = next;
      el.style.backgroundColor = `rgb(${backdropRgb(next, isDark).join(", ")})`;
    };
    const apply = () => {
      frame = 0;
      update();
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(apply);
    };
    const remeasure = () => {
      measure();
      schedule();
    };

    measure();
    update();

    // Ease only from here on, and never under reduced motion: the first
    // colour lands at once. (A reload's restored scroll position is already
    // in place when this runs, so a page reloaded mid-chapter starts on it.)
    let liveFrame = 0;
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      liveFrame = requestAnimationFrame(() => {
        liveFrame = requestAnimationFrame(() => {
          live = true;
          el.dataset.live = "";
        });
      });
    }

    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", remeasure);
    // The page's height changes as fonts and images arrive.
    const resize = new ResizeObserver(remeasure);
    resize.observe(document.body);
    // The theme toggle flips html.dark inside a View Transition: the backdrop
    // follows in the same task (a mutation observer's callback is a
    // microtask), so the new snapshot already has the other navy, never ivory.
    const theme = new MutationObserver(update);
    theme.observe(root, { attributes: true, attributeFilter: ["class"] });

    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(liveFrame);
      clearTimeout(switching);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", remeasure);
      resize.disconnect();
      theme.disconnect();
      delete root.dataset.chapterNow;
      delete root.dataset.chapterSwitching;
    };
  }, []);

  return <div ref={ref} className="chapter-backdrop" aria-hidden="true" />;
}
