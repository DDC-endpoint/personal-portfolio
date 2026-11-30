"use client";
import { STEPS } from "@/lib/services";
import WipeLines from "../WipeLines";

// How it works' pinned step (Damian): the latest lit step's title in large
// serif type, wiping in over the last one (Brief → Design → …), and a
// "02 / 04" count. The sibling of the Timeline's YearCounter, without the
// odometer. It sits under the § label in the sticky label column, md and up
// only: phones get no strip here (Damian; that stays the Timeline's).
// Decorative: the list itself carries every title.
// Hidden without JS. Reduced motion: the title switches instantly.
// Serif text wipes (WipeLines), it never decodes; a new title remounts it.

export default function StepCounter({ index }) {
  const title = STEPS[Math.max(0, index)].title;

  return (
    <div data-step-counter aria-hidden data-nosnippet="" className="hidden js:md:block mt-10">
      <WipeLines
        key={title}
        as="div"
        data-step-title=""
        className={`font-display text-5xl xl:text-7xl leading-none tracking-tight text-ink transition-opacity duration-500 ${
          index < 0 ? "opacity-25" : ""
        }`}
      >
        {title}
      </WipeLines>
      <div data-step-count className="mt-3 font-mono text-[11px] uppercase tracking-[0.18em] text-ink-faint">
        {`${String(index + 1).padStart(2, "0")} / ${String(STEPS.length).padStart(2, "0")}`}
      </div>
    </div>
  );
}
