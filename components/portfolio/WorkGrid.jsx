"use client";
import { useEffect, useState } from "react";
import WorkCard from "./WorkCard";
import WorkList from "./WorkList";
import { filterProjects } from "@/lib/portfolio";

// /portfolio's work, newest first. Grid: three columns from lg, two from md,
// one on phones; every card keeps the 8:5 shape of Home's Selected Work cards
// (WorkCard). The cards keep their DOM order, so the no-JS page and a screen
// reader read newest first. List: WorkList (numbered rows, pointer preview).
// A filter or view change remounts the grid, so its cards rise again.

const VIEW = {
  grid: "grid grid-cols-1 items-start gap-6 md:grid-cols-2 md:gap-x-5 md:gap-y-8 lg:grid-cols-3",
};

export default function WorkGrid({ filter, view, reduced }) {
  const [ready, setReady] = useState(false);
  const projects = filterProjects(filter);

  useEffect(() => setReady(true), []);

  if (view === "list") {
    return (
      <section aria-label="All work" className="px-6 pb-[8vh] pt-[4vh] md:px-10">
        <WorkList projects={projects} reduced={reduced} ready={ready} filter={filter} />
      </section>
    );
  }

  return (
    <section aria-label="All work" className="px-6 pb-[8vh] pt-[4vh] md:px-10">
      <ul key={`${view}-${filter}`} data-work data-view={view} data-ready={String(ready)} className={VIEW.grid}>
        {projects.map((p, i) => (
          <li key={p.slug} className="min-w-0">
            <WorkCard project={p} index={i} />
          </li>
        ))}
      </ul>
    </section>
  );
}
