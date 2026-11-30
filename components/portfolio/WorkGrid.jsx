"use client";
import { useEffect, useRef, useState } from "react";
import WorkCard from "./WorkCard";
import WorkList from "./WorkList";
import { columnShift, filterProjects } from "@/lib/portfolio";
import { getLenis, onLenis } from "@/lib/lenis";

// /portfolio's work, newest first. Grid: an offset two-column grid from md
// (the cards keep their DOM order, so the no-JS page and a screen reader read
// newest first; the right column, every second card, sits 18vh lower and
// rises by columnShift as the grid scrolls past, so the columns move at
// different speeds). Phones: one column, no shift. List: WorkList (numbered rows, pointer preview).
// A filter or view change remounts the grid, so its cards rise again.
//
// The shift is written straight to the right column's transforms from Lenis's
// scroll event (the native one when the page has no Lenis), never React
// state. Reduced motion: no shift, and the right column keeps its static
// offset.

const VIEW = {
  grid: "grid grid-cols-1 items-start gap-[7vh] md:grid-cols-2 md:gap-x-[2.6vw] md:gap-y-[9vh]",
};

export default function WorkGrid({ filter, view, reduced }) {
  const gridRef = useRef(null);
  const [ready, setReady] = useState(false);
  const projects = filterProjects(filter);

  useEffect(() => setReady(true), []);

  useEffect(() => {
    const grid = gridRef.current;
    if (!grid || view !== "grid" || reduced) return;
    const wide = window.matchMedia("(min-width: 768px)");
    const right = () => [...grid.querySelectorAll('[data-col="1"]')];
    const write = () => {
      const vh = window.innerHeight;
      let y = 0;
      if (wide.matches) {
        const r = grid.getBoundingClientRect();
        const progress = Math.min(1, Math.max(0, (vh - r.top) / (r.height + vh)));
        y = columnShift(progress, 1, vh);
      }
      const t = y ? `translate3d(0, ${y.toFixed(1)}px, 0)` : "";
      for (const el of right()) el.style.transform = t;
    };
    let off = null;
    const follow = (lenis) => {
      off?.();
      if (lenis) off = lenis.on("scroll", write);
      else {
        window.addEventListener("scroll", write, { passive: true });
        off = () => window.removeEventListener("scroll", write);
      }
    };
    follow(getLenis());
    const offLenis = onLenis(follow);
    window.addEventListener("resize", write);
    write();
    return () => {
      off?.();
      offLenis();
      window.removeEventListener("resize", write);
      for (const el of right()) el.style.transform = "";
    };
  }, [view, filter, reduced]);

  if (view === "list") {
    return (
      <section aria-label="All work" className="px-6 pb-[8vh] pt-[4vh] md:px-10">
        <WorkList projects={projects} reduced={reduced} ready={ready} filter={filter} />
      </section>
    );
  }

  return (
    <section aria-label="All work" className="px-6 pb-[8vh] pt-[4vh] md:px-10">
      <ul key={`${view}-${filter}`} ref={gridRef} data-work data-view={view} data-ready={String(ready)} className={VIEW.grid}>
        {projects.map((p, i) => {
          const column = i % 2;
          return (
            <li
              key={p.slug}
              data-col={column}
              className={`min-w-0 ${column === 1 ? "md:mt-[18vh] md:will-change-transform" : ""}`}
            >
              <WorkCard project={p} index={i} column={column} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
