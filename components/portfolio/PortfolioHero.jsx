"use client";
import EagerReveal from "../EagerReveal";
import WipeLines from "../WipeLines";
import { countFor } from "@/lib/projects";
import { visibleFilters } from "@/lib/portfolio";

// /portfolio's compact hero (~45vh): "Work (08)" written by the cursor wipe
// (the count follows the filter), one lede line, then the filter chips (from
// visibleFilters(): a filter with nothing in it has no chip) and the Grid |
// List switch. Both control groups are aria-pressed buttons in a labelled
// group, hidden without JS (every card shows then). The filter and the view
// aren't kept in the URL: a visit always starts on All, Grid.

const pad = (n) => String(n).padStart(2, "0");
const MONO = "font-mono text-[11px] uppercase tracking-[0.18em]";
const PRESSED = "aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-ivory";

export default function PortfolioHero({ count, filter, onFilter, view, onView }) {
  return (
    <section className="grid min-h-[45vh] content-end gap-[22px] px-6 pb-[4vh] pt-[16vh] md:px-10 md:pb-[5vh] md:pt-[19vh]">
      <WipeLines as="h1" className="pb-[0.06em] font-display text-[clamp(64px,10vw,8.5rem)] leading-[0.9] tracking-[-0.03em] text-ink">
        Work <span data-work-count className="text-electric">({pad(count)})</span>
      </WipeLines>
      {/* The LCP element: painted from the first frame, never re-hidden
          (EagerReveal's replay={false}, as Home's lede). */}
      <EagerReveal as="p" replay={false} className="max-w-[46ch] text-[17px] leading-relaxed text-ink-soft">
        Client sites, concepts and my own tools, newest first.
      </EagerReveal>
      <EagerReveal delay={0.55} y={8} duration={0.8} className="hidden flex-wrap items-center justify-between gap-4 pt-2 js:flex">
        <div role="group" aria-label="Filter the work" className="flex flex-wrap gap-1.5">
          {visibleFilters().map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filter === f.id}
              onClick={() => onFilter(f.id)}
              data-hover
              className={`${MONO} inline-flex items-baseline gap-[7px] border border-rule px-3 py-2 text-ink transition-colors duration-200 hover:border-ink-faint ${PRESSED}`}
            >
              {f.label}
              <sup className="text-[9px] opacity-60">{countFor(f.id)}</sup>
            </button>
          ))}
        </div>
        <div role="group" aria-label="View" className="inline-flex border border-rule">
          {["grid", "list"].map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => onView(v)}
              data-hover
              className={`${MONO} px-3 py-2 capitalize text-ink transition-colors duration-200 ${PRESSED}`}
            >
              {v === "grid" ? "Grid" : "List"}
            </button>
          ))}
        </div>
      </EagerReveal>
    </section>
  );
}
