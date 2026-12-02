"use client";
import { useEffect, useRef, useState } from "react";
import { delayFor } from "@/lib/portfolio";
import { shotsFor } from "@/lib/caseStudies";
import { isLive } from "@/lib/projects";
import UpcomingBuild from "./UpcomingBuild";
import { onReveal } from "@/lib/motion";
import { whenInView } from "@/lib/inView";
import ZoomLink, { ZoomCopy, ZoomShot } from "@/components/transition/ZoomLink";
import { useArmed } from "@/components/transition/zoomState";
import Shot from "@/components/Shot";
import { SIZES } from "@/lib/shots";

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
//
// "In view" is lib/inView.js's whenInView, not a bare IntersectionObserver.
// Until 2026-12-02 each card had its own observer and read only the first
// entry of each callback. Arriving by the nav from a scrolled page, the grid
// mounts at the old scroll (its top row above the screen: out) and the
// curtain then lands it at the top (in); on a busy main thread both entries
// came in one callback, [out, in], the card read "out", and no later change
// ever reached it: the top row stayed clipped for good under a visible
// heading (the pre-hydration failsafe is off by then). whenInView checks the
// geometry on mount, scroll and resize as well, and reads the latest entry.
//
// Hover and keyboard focus (as Home's arc cards, components/work/ArcScene.jsx
// and arcMaterial.js): the shot zooms a little (as More projects' do) and an
// electric outline traces round the card, clockwise from its top-left corner,
// a small gap outside its edge (Trace).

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

  // The entrance: once, as the card enters the viewport (the bottom tenth of
  // the screen doesn't count).
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return setLanded(true);
    let off = () => {};
    const stop = whenInView(el, 0.1, () => {
      off = onReveal(() => {
        el.style.setProperty("--in-delay", `${delayFor(index % columnsNow())}ms`);
        setLanded(true);
      });
    });
    return () => {
      stop();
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
    <div ref={rootRef} data-work-card="" data-slug={p.slug} data-lcp={index < 3 ? "" : undefined} data-in={landed ? "" : undefined} className="group relative [container-type:inline-size]">
      <ZoomLink
        slug={p.slug}
        href={href}
        aria-label={label}
        data-hover
        className="relative block focus-visible:outline-transparent!"
      >
        <div data-face="" className="relative aspect-[8/5] overflow-hidden bg-[#06142A]">
          {/* The zoom's shared element is the <picture> (Shot), so it takes the
              image's box and its hover zoom; the <img> fills it. The first row
              (three on desktop) loads at once, the first card first: it's the
              page's LCP. data-lcp on the first three (the first row on
              desktop; already eager everywhere): their start clip is lifted
              under the curtain (globals.css, "curtain-covers"). Not card 1
              alone: the row's cards differ in width by a sub-pixel, so the
              LCP is whichever is widest (aloys, by 83 px², at 1350 wide). */}
          <ZoomShot slug={p.slug}>
            <Shot
              src={shotsFor(p.slug).hero}
              sizes={SIZES.card}
              pictureClassName="absolute inset-0 block transition-transform duration-700 ease-out group-hover:scale-[1.02] group-has-[a:focus-visible]:scale-[1.02]"
              alt={`${p.title} website, home page`}
              width={1440}
              height={900}
              loading={index < 3 ? "eager" : "lazy"}
              data-near={index < 3 ? undefined : ""}
              fetchPriority={index === 0 ? "high" : undefined}
              decoding="async"
              className="h-full w-full object-cover object-top"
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
      <Trace />
    </div>
  );
}

// The outline (Home's arc: arcMaterial.js → OUTLINE, gap 0.032 and width
// 0.014 on a 2-unit card, i.e. 1.6% and 0.7% of the card's width). The card
// is a size container, so cqw is a hundredth of its width: the stroke's
// centre line sits 1.6 + 0.35 = 1.95cqw outside the face, rounded by that
// much (the offset of the face's square corner). pathLength 1: a dash offset
// of 1 is untraced, 0 traced; a rect's path starts just after its top-left
// corner and runs clockwise. In over 0.45 s eased out, back out over 0.25 s
// (TRACE_IN_S, TRACE_OUT_S; the arc eases its progress out, so the way back
// eases in). Reduced motion: at once. Outside the face, so its overflow and
// the wipe's clip never cut it. It is the link's focus ring too (the site's
// ring, globals.css :focus-visible, turns transparent on it, so forced
// colours still draw that one).
const TRACE_SVG = "pointer-events-none absolute -left-[1.95cqw] -top-[1.95cqw] h-[calc(100%+3.9cqw)] w-[calc(100%+3.9cqw)] overflow-visible";
const TRACE_RECT = [
  "fill-none stroke-electric [stroke-width:0.7cqw] [rx:1.95cqw] [stroke-dasharray:1] [stroke-dashoffset:1]",
  "transition-[stroke-dashoffset] duration-[250ms] ease-[cubic-bezier(0.32,0,0.67,0)]",
  "group-hover:[stroke-dashoffset:0] group-hover:duration-[450ms] group-hover:ease-[cubic-bezier(0.33,1,0.68,1)]",
  "group-has-[a:focus-visible]:[stroke-dashoffset:0] group-has-[a:focus-visible]:duration-[450ms] group-has-[a:focus-visible]:ease-[cubic-bezier(0.33,1,0.68,1)]",
  "motion-reduce:transition-none",
].join(" ");

function Trace() {
  return (
    <svg data-trace="" aria-hidden="true" focusable="false" className={TRACE_SVG}>
      <rect x="0" y="0" width="100%" height="100%" pathLength="1" className={TRACE_RECT} />
    </svg>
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
