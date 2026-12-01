"use client";
import { useEffect, useRef, useState } from "react";
import { delayFor } from "@/lib/portfolio";
import { shotsFor } from "@/lib/caseStudies";
import { isLive } from "@/lib/projects";
import UpcomingBuild from "./UpcomingBuild";
import { onReveal } from "@/lib/motion";
import ZoomLink, { ZoomCopy, ZoomShot } from "@/components/transition/ZoomLink";
import { useArmed } from "@/components/transition/zoomState";

// One /portfolio card (docs/v5/design.md § 8). Grid: a full-bleed 8:5 shot (the shape of Home's arc cards)
// (the case study's hero) under a navy veil with the title, categories and a
// "+" corner; the whole card is one link to /work/<slug>, a ZoomLink (Task 25:
// its shot zooms into the case study's hero, and Back shrinks it home; the
// card it comes back to is in place at once, not rising). It rises through a
// mask wipe (a clip on [data-face], never glyph noise) as its row enters, never
// before the curtain clears, staggered by its column in the row. List mode lives in WorkList.jsx.
//
// An upcoming project (lib/projects.js → upcoming) has no case study: its
// card is the same face with UpcomingBuild's build loop for the shot, under
// the same title, and no link, no zoom and no "+".
//
// The server HTML has the whole card, so no-JS visitors and crawlers get the
// text, the link and the image; the wipe's start state is hidden only under
// the js: variant (app/(site)/globals.css).

// The grid's columns now (3 from lg, 2 from md, 1 on phones; WorkGrid): a
// card's stagger step is its place in its row.
const columnsNow = () => (window.matchMedia("(min-width: 1024px)").matches ? 3 : window.matchMedia("(min-width: 768px)").matches ? 2 : 1);

const MONO = "font-mono text-[11px] uppercase tracking-[0.18em]";

export default function WorkCard({ project: p, index }) {
  const rootRef = useRef(null);
  const armed = useArmed();
  const [landed, setLanded] = useState(() => armed === p.slug);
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
          el.style.setProperty("--in-delay", `${delayFor(index % columnsNow())}ms`);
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
  }, [index]);

  if (!isLive(p)) {
    return (
      <div ref={rootRef} data-work-card="" data-slug={p.slug} data-upcoming="" data-in={landed ? "" : undefined} className="group relative">
        <div data-face="" className="relative aspect-[8/5] overflow-hidden bg-[#06142A]">
          {/* The loop above the caption, in the navy tokens of the face. */}
          <div className="tokens-dark absolute inset-x-0 top-0 h-3/5">
            <UpcomingBuild year={p.year} />
          </div>
          <Caption p={p} />
        </div>
      </div>
    );
  }

  return (
    <div ref={rootRef} data-work-card="" data-slug={p.slug} data-in={landed ? "" : undefined} className="group relative">
      <ZoomLink
        slug={p.slug}
        href={href}
        aria-label={label}
        data-hover
        className="relative block outline-offset-4 focus-visible:outline-2 focus-visible:outline-electric"
      >
        <div data-face="" className="relative aspect-[8/5] overflow-hidden bg-[#06142A]">
          <ZoomShot slug={p.slug}>
            <img
              src={shotsFor(p.slug).hero}
              alt={`${p.title} website, home page`}
              width={1440}
              height={900}
              loading={index < 2 ? "eager" : "lazy"}
              decoding="async"
              className="absolute inset-0 h-full w-full object-cover object-top"
            />
          </ZoomShot>
          <ZoomCopy slug={p.slug} className="absolute inset-0">
            <Caption p={p} />
          </ZoomCopy>
          <span
            data-plus=""
            aria-hidden="true"
            className="absolute right-3 top-3 grid h-8 w-8 place-items-center border border-[#F6F6F1]/70 bg-[#06142A]/40 font-mono backdrop-blur-sm text-lg leading-none text-[#F6F6F1]"
          >
            +
          </span>
        </div>
      </ZoomLink>
    </div>
  );
}

// The card's title and tags over the bottom of its face, under a navy veil.
function Caption({ p }) {
  return (
    <>
      <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-[#06142A]/90 via-[#06142A]/15 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 grid gap-2 p-4 md:p-5">
        <h3 className="font-display text-[clamp(24px,2.1vw,34px)] leading-[0.95] text-[#F6F6F1]">{p.title}</h3>
        <p data-tags className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#F6F6F1]/80">
          {p.tags.slice(0, 2).join(" · ")}
          {p.tags.length ? " · " : ""}
          {p.year}
        </p>
      </div>
    </>
  );
}
