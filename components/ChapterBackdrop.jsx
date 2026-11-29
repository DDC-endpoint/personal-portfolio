"use client";
import { useEffect, useRef } from "react";
import { backdropRgb, chapterAt } from "@/lib/chapters";

// The chapter backdrop (docs/v5/design.md § 5.2): a fixed layer under the
// page that eases between ivory and navy (600 ms, globals.css) as each chapter
// <section> crosses the middle of the viewport, and names the chapter on
// <html> as data-chapter-now, which switches the sections' text tokens with
// it (globals.css). While it runs, the body stops painting its own ivory, so
// this layer shows.
//
// Driven by the window's scroll event: Lenis moves the native scroll position,
// so this follows it, and it works as well with no Lenis (reduced motion). A
// scroll timeline wouldn't fit: the colour eases over time once a boundary is
// crossed, it isn't scrubbed by the scroll. Per frame it reads only scrollY;
// the sections' bounds are measured on mount and again when the page or the
// viewport changes size.
//
// Only <section>s count, so a navy card or the menu (data-chapter="navy"
// styling on a div) never turns the page navy.
const SECTIONS = "section[data-chapter]";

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

    const measure = () => {
      const y = window.scrollY;
      half = window.innerHeight / 2;
      sections = [...document.querySelectorAll(SECTIONS)].map((s) => {
        const r = s.getBoundingClientRect();
        return { top: r.top + y, bottom: r.bottom + y, chapter: s.dataset.chapter };
      });
    };

    const update = () => {
      const next = chapterAt(sections, window.scrollY + half);
      const isDark = root.classList.contains("dark");
      if (next === chapter && isDark === dark) return;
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
    // colour lands at once.
    let live = 0;
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      live = requestAnimationFrame(() => {
        live = requestAnimationFrame(() => {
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
      cancelAnimationFrame(live);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", remeasure);
      resize.disconnect();
      theme.disconnect();
      delete root.dataset.chapterNow;
    };
  }, []);

  return <div ref={ref} className="chapter-backdrop" aria-hidden="true" />;
}
