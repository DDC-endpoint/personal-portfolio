"use client";
import { useEffect, useRef, useState } from "react";
import { delayFor } from "@/lib/portfolio";
import { shotsFor } from "@/lib/caseStudies";
import { onReveal } from "@/lib/motion";

// One /portfolio card (docs/v5/design.md § 8). Grid: a tall full-bleed shot
// (the case study's hero) under a navy veil with the title, categories and a
// "+" corner; the whole card is one link to /work/<slug>, and its shot carries
// data-zoom="<slug>" for the page transition (Task 25). It rises through a
// mask wipe (a clip on [data-face], never glyph noise) as its row enters, never
// before the curtain clears, staggered by its column in the row (`column`, set
// by the grid). List: a numbered hairline row (number, title, categories, year).
//
// The server HTML has the whole card, so no-JS visitors and crawlers get the
// text, the link and the image; the wipe's start state is hidden only under
// the js: variant (app/(site)/globals.css).

const MONO = "font-mono text-[11px] uppercase tracking-[0.18em]";

export default function WorkCard({ project: p, index, view, column }) {
  const rootRef = useRef(null);
  const [landed, setLanded] = useState(false);
  const href = `/work/${p.slug}`;
  const label = `${p.title}, ${p.year}`;

  // The entrance: once, as the card enters the viewport.
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return setLanded(true);
    let off = () => {};
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        off = onReveal(() => {
          el.style.setProperty("--in-delay", `${delayFor(window.matchMedia("(min-width: 768px)").matches ? column : 0)}ms`);
          setLanded(true);
        });
      },
      { rootMargin: "0px 0px -10% 0px" }
    );
    io.observe(el);
    return () => {
      io.disconnect();
      off();
    };
  }, [column]);

  if (view === "list") {
    return (
      <div ref={rootRef} data-work-card="" data-slug={p.slug} data-in="" className="group relative border-b border-rule">
        <a
          href={href}
          aria-label={label}
          data-hover
          className="grid grid-cols-[34px_minmax(0,1fr)_auto] items-baseline gap-x-3 py-4 outline-offset-4 focus-visible:outline-2 focus-visible:outline-electric md:grid-cols-[56px_minmax(0,1fr)_280px_70px] md:gap-x-6"
        >
          <span className={`${MONO} text-electric`}>{p.n}</span>
          <h3 className="font-display text-[clamp(28px,3vw,44px)] leading-none text-ink transition-colors duration-300 group-hover:text-electric">{p.title}</h3>
          <span data-tags className={`hidden truncate ${MONO} text-ink-faint md:block`}>
            {p.tags[0]}
          </span>
          <span className={`${MONO} justify-self-end text-ink-faint`}>{p.year}</span>
        </a>
      </div>
    );
  }

  return (
    <div ref={rootRef} data-work-card="" data-slug={p.slug} data-in={landed ? "" : undefined} className="group relative">
      <a
        href={href}
        aria-label={label}
        data-hover
        className="relative block outline-offset-4 focus-visible:outline-2 focus-visible:outline-electric"
      >
        <div data-face="" className="relative aspect-[4/5] overflow-hidden bg-[#06142A]">
          <img
            data-zoom={p.slug}
            src={shotsFor(p.slug).hero}
            alt={`${p.title} website, home page`}
            width={1440}
            height={900}
            loading={index < 2 ? "eager" : "lazy"}
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover object-top"
          />
          <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-[#06142A]/90 via-[#06142A]/15 to-transparent" />
          <span
            data-plus=""
            aria-hidden="true"
            className="absolute right-4 top-4 grid h-9 w-9 place-items-center border border-[#F6F6F1]/70 bg-[#06142A]/40 font-mono backdrop-blur-sm text-lg leading-none text-[#F6F6F1]"
          >
            +
          </span>
          <div className="absolute inset-x-0 bottom-0 grid gap-2 p-5 md:p-6">
            <h3 className="font-display text-[clamp(30px,3vw,46px)] leading-[0.95] text-[#F6F6F1]">{p.title}</h3>
            <p data-tags className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#F6F6F1]/80">
              {p.tags.slice(0, 2).join(" · ")}
              {p.tags.length ? " · " : ""}
              {p.year}
            </p>
          </div>
        </div>
      </a>
    </div>
  );
}
