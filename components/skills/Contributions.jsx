"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import snapshot from "@/lib/contributions.json";
import {
  RISE_MS, CAL, layout, level, dayISO, longDate, shortDate, rangeLabel, monthLabels, stats,
  weekDelay, risenTotal, plural,
} from "@/lib/contribCalendar";

// § 03's GitHub contribution calendar, a card under the terminal (Damian's
// pick, from his reference; it replaced a 3D skyline on 2026-11-29): the
// last year of contributions as GitHub's grid, a cell a day, with the total
// as the headline and the streaks, the best day and a legend below. The data
// is a snapshot in lib/contributions.json (`npm run contributions` refreshes
// it); the numbers are lib/contribCalendar.js.
//
// Each week is a column element that carries the transition (53 of them, not
// 371 cells: per-cell transitions cost ~10 fps at 4x CPU throttle), so a
// column's cells grow and fade together.
//
// When the grid is 40% in view the week columns fade and grow in, left to
// right, and the total counts up with them (data-shown flips once; the rest
// is CSS). On hover-capable screens a tooltip names the day under the
// pointer and its count. Today's cell is outlined. Below md the grid keeps a
// legible cell size and scrolls sideways, starting at the latest weeks.
//
// The hidden start state only applies under js:motion-safe: with
// data-shown="false", so no-JS visitors and reduced motion get the finished
// card from the server HTML. Every number is real text in it.

const DATA = layout(snapshot);
const STATS = stats(snapshot);
const MONTHS = monthLabels(snapshot.start, DATA.weeks);
const LEVELS = DATA.days.map((d) => level(d.count, DATA.max));
const WEEKS = Array.from({ length: DATA.weeks }, (_, w) => DATA.days.filter((d) => d.week === w));
const TODAY = DATA.days.length - 1;
const COLS = { gridTemplateColumns: `repeat(${DATA.weeks}, minmax(0, 1fr))` };
const fmt = (n) => n.toLocaleString("en-US");
const TIP_PAD = 8; // px the tooltip keeps from the card's edges
const TIP_GAP = 8; // px between the tooltip and its day

// Empty days in the hairline colour, then electric in four steps, the busiest
// pushed toward the ink (navy on ivory, brighter on navy).
const FILL = [
  "bg-rule/80",
  "bg-electric/25",
  "bg-electric/45",
  "bg-electric/75",
  "bg-[color-mix(in_srgb,rgb(var(--c-electric))_78%,rgb(var(--c-ink)))]",
];

function Stat({ label, value }) {
  return (
    // Values sit on one baseline even when a label wraps on a phone.
    <div className="flex h-full flex-col justify-between">
      <dt className="section-label">{label}</dt>
      <dd className="mt-2 font-display text-2xl leading-none tracking-tight text-ink md:text-3xl">{value}</dd>
    </div>
  );
}

export default function Contributions() {
  const gridRef = useRef(null);
  const scrollRef = useRef(null);
  const totalRef = useRef(null);
  const figRef = useRef(null);
  const [shown, setShown] = useState(false);
  const tipRef = useRef(null);
  const bubbleRef = useRef(null);
  const [tip, setTip] = useState(null); // { i, x, top, bottom }: the hovered day's cell, card px
  const [tipOpen, setTipOpen] = useState(false);

  useEffect(() => {
    const grid = gridRef.current;
    const scroller = scrollRef.current;
    // Phones: start at the latest weeks.
    scroller.scrollLeft = scroller.scrollWidth;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(true);
      return;
    }
    // Before the reveal the counter reads 0 (the server HTML has the total).
    totalRef.current.textContent = "0";
    let raf = 0;
    let timer = 0;
    const finish = () => {
      cancelAnimationFrame(raf);
      totalRef.current.textContent = fmt(STATS.total);
    };
    const start = () => {
      setShown(true);
      const t0 = performance.now();
      const tick = (now) => {
        const t = now - t0;
        if (t >= RISE_MS) return finish();
        totalRef.current.textContent = fmt(risenTotal(DATA.days, DATA.weeks, t));
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      // rAF stalls in a hidden tab; this ends the count regardless.
      timer = setTimeout(finish, RISE_MS + 500);
    };
    // "40% in view", or 40% of the screen for a grid taller than it.
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        if (e.intersectionRatio >= 0.4 || e.intersectionRect.height >= window.innerHeight * 0.4) {
          io.disconnect();
          start();
        }
      },
      { threshold: [0, 0.2, 0.4, 0.6, 0.8, 1] }
    );
    io.observe(grid);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, []);

  // Hover (mouse only): one delegated listener; positions are read only when
  // the hovered day changes, relative to the card, so the sideways-scrolling
  // grid can't clip the tooltip.
  const onOver = (e) => {
    if (e.pointerType !== "mouse") return;
    const i = e.target.dataset?.day;
    if (i === undefined) return;
    const cell = e.target.getBoundingClientRect();
    const card = figRef.current.getBoundingClientRect();
    setTip({ i: Number(i), x: cell.left + cell.width / 2 - card.left, top: cell.top - card.top, bottom: cell.bottom - card.top });
    setTipOpen(true);
  };

  // Place the tooltip before it paints: centred over the day, but slid
  // sideways to stay TIP_PAD inside the card at the first and last weeks, and
  // flipped under the day if there's no room above. It keeps its last place
  // while it fades out.
  useLayoutEffect(() => {
    if (!tip) return;
    const w = bubbleRef.current.offsetWidth;
    const h = bubbleRef.current.offsetHeight;
    const cardW = figRef.current.clientWidth;
    const x = Math.min(Math.max(tip.x - w / 2, TIP_PAD), cardW - TIP_PAD - w);
    const above = tip.top - TIP_GAP - h;
    const y = above >= TIP_PAD ? above : tip.bottom + TIP_GAP;
    tipRef.current.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }, [tip]);

  const tipDay = tip && DATA.days[tip.i];

  return (
    <figure
      ref={figRef}
      data-contrib
      data-shown={shown ? "true" : "false"}
      className="group/cal relative mt-16 rounded-2xl border border-rule bg-paper p-5 md:mt-24 md:p-8"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <figcaption className="section-label">Last 12 months</figcaption>
        <span className="section-label">{rangeLabel(snapshot.start, DATA.days.length)}</span>
      </div>

      <p className="mt-3 font-display text-4xl leading-[1.05] tracking-tight text-ink sm:text-5xl md:text-7xl">
        <span ref={totalRef} data-contrib-total aria-hidden="true">{fmt(STATS.total)}</span>
        <span className="sr-only">{fmt(STATS.total)}</span>{" "}
        <a
          href={`https://github.com/${snapshot.user}`}
          target="_blank"
          rel="noopener noreferrer"
          className="italic text-electric"
          aria-label={`contributions on GitHub (@${snapshot.user}, opens in a new tab)`}
        >
          contributions
        </a>
        .
      </p>

      {/* The grid, decorative: the numbers above and below carry it. */}
      <div ref={scrollRef} data-contrib-scroll className="-mx-5 mt-6 overflow-x-auto pb-2 md:mx-0 md:mt-8 md:overflow-visible md:pb-0" aria-hidden="true">
        {/* The padding is inside the scrolled box, so the last week (and
            today's outline) clears the card's edge. */}
        <div className="min-w-[660px] px-5 md:min-w-0 md:px-0">
          <div className="mb-2 grid gap-[3px] font-mono text-[10px] uppercase tracking-[0.14em] text-ink-soft" style={COLS}>
            {MONTHS.map((m) => (
              <span key={m.week} style={{ gridColumn: `${m.week + 1} / span 3` }}>
                {m.label}
              </span>
            ))}
          </div>
          <div
            ref={gridRef}
            data-contrib-grid
            onPointerOver={onOver}
            onPointerLeave={() => setTipOpen(false)}
            className="grid gap-x-[3px] md:gap-x-1"
            style={COLS}
          >
            {WEEKS.map((days, w) => (
              <div
                key={w}
                data-week={w}
                style={{
                  gridColumn: w + 1,
                  transitionDuration: `${CAL.DUR}ms`,
                  transitionDelay: `${weekDelay(w, DATA.weeks)}ms`,
                }}
                className="grid grid-rows-[repeat(7,auto)] content-start gap-[3px] transition-[opacity,scale] ease-[cubic-bezier(0.33,1,0.68,1)] md:gap-1 js:motion-safe:group-data-[shown=false]/cal:scale-50 js:motion-safe:group-data-[shown=false]/cal:opacity-0"
              >
                {days.map((d) => (
                  <span
                    key={d.i}
                    data-day={d.i}
                    data-level={LEVELS[d.i]}
                    data-today={d.i === TODAY ? "" : undefined}
                    style={{ gridRow: d.dow + 1 }}
                    className={`aspect-square w-full min-w-0 rounded-[3px] can-hover:hover:outline can-hover:hover:outline-2 can-hover:hover:outline-offset-1 can-hover:hover:outline-ink ${FILL[LEVELS[d.i]]} ${
                      d.i === TODAY ? "outline outline-2 outline-offset-1 outline-electric" : ""
                    }`}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div
        ref={tipRef}
        data-contrib-tip
        aria-hidden="true"
        className={`pointer-events-none absolute left-0 top-0 z-10 transition-opacity duration-150 ${tipOpen ? "opacity-100" : "opacity-0"}`}
      >
        <div ref={bubbleRef} className="whitespace-nowrap rounded bg-ink px-2.5 py-1.5 font-mono text-[11px] text-ivory shadow-lg">
          {tipDay && (
            <>
              <span className="font-bold">{plural(tipDay.count, "contribution", "contributions")}</span> ·{" "}
              {longDate(dayISO(snapshot.start, tipDay.i))}
            </>
          )}
        </div>
      </div>

      <div className="mt-8 flex flex-wrap items-end justify-between gap-6 border-t border-rule pt-6">
        <dl className="grid grid-cols-3 gap-x-6 gap-y-4 md:gap-x-16">
          <Stat label="Longest streak" value={plural(STATS.longest, "day", "days")} />
          <Stat label="Current streak" value={plural(STATS.current, "day", "days")} />
          <Stat label="Best day" value={`${fmt(STATS.best.count)} · ${shortDate(STATS.best.date)}`} />
        </dl>
        <div className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.14em] text-ink-soft" aria-hidden="true">
          <span className="mr-2">Less</span>
          {FILL.map((f) => (
            <span key={f} className={`h-3 w-3 rounded-[3px] ${f}`} />
          ))}
          <span className="ml-2">More</span>
        </div>
      </div>
    </figure>
  );
}

