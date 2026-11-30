// /portfolio's motion, as pure functions (docs/v3/plan-phase-6.md → Task 5;
// the timings are Damian's from docs/v3/spike/portfolio-page.html).

import { FILTERS, PROJECTS, countFor, inFilter } from "./projects";

// The row-by-row entrance: a row's cards land 110 ms apart, capped at three.
export const ENTRANCE = { staggerMs: 110, maxColumns: 3, typeAfterMs: 380 };
export const delayFor = (column) => Math.min(column, ENTRANCE.maxColumns) * ENTRANCE.staggerMs;

export const filterProjects = (filter) => PROJECTS.filter((p) => inFilter(p, filter));

// The chips worth showing: any filter with nothing in it hides (V5: "In
// progress", while nothing is).
export const visibleFilters = () => FILTERS.filter((f) => countFor(f.id) > 0);

// The offset grid (docs/v5/design.md § 8): the left column stays, the right one
// rises 0.18 of the viewport's height over the grid's scroll, px. `0 - x` keeps
// a zero a plain 0 (not -0).
export const columnShift = (progress, column, vh) => (column === 1 ? 0 - progress * 0.18 * vh : 0);
