"use client";
import { useId } from "react";
import BrowserFrame from "../projects/BrowserFrame";
import Enter from "../case/Enter";
import VisitLive from "../case/VisitLive";
import TiltFrame from "./TiltFrame";
import ZoomLink, { ZoomShot } from "../transition/ZoomLink";
import { shotsFor } from "@/lib/caseStudies";
import { SIZES } from "@/lib/shots";
import Shot from "../Shot";

// One /services "Recent work" row (Damian's pick of three mock-ups,
// spike/recent-work-mock.html → A): the project's browser frame holding its
// screenshot, beside its big italic number, title, tag, year, blurb and the
// VisitLive pill. Rows swap sides down the list; phones stack the frame over
// the text.
// V5 (docs/v5/design.md § 10, Task 26): the screenshot is a plain image (no
// skeleton, no decode), uncovered by a mask wipe as it enters, and it is a
// ZoomLink to the project's case study /work/<slug>: only the image carries
// the view-transition name (ZoomShot), as on /portfolio's cards. The text link
// still visits the live site. The screenshot's link is a duplicate of it, so
// it is hidden from keyboards and screen readers, and the text link is the
// keyboard's stop. The frame tilts toward the cursor and lifts (TiltFrame;
// still with reduced motion and on touch). The text side always shows. Reduced motion and no JS: the screenshot shows outright.

export default function WorkRow({ project: p, index, linkNote }) {
  const blurbId = useId();
  const flip = index % 2 === 1;

  return (
    <article
      data-card={index}
      className="group/row grid grid-cols-1 items-center gap-y-8 border-t border-rule py-14 first:border-t-0 first:pt-0 md:grid-cols-12 md:gap-x-14 md:py-12"
    >
      <ZoomLink
        slug={p.slug}
        href={`/work/${p.slug}`}
        tabIndex={-1}
        aria-hidden="true"
        data-row-frame
        className={`block md:col-span-6 ${flip ? "md:order-2 md:col-start-7" : ""}`}
      >
        <TiltFrame end={flip}>
        <BrowserFrame domain={p.domain}>
          <Enter kind="mask" zoom={p.slug} className="absolute inset-0">
            {/* The <picture> (the image's box) is the zoom's shared element. */}
            <ZoomShot slug={p.slug}>
              <Shot
                src={shotsFor(p.slug).hero}
                sizes={SIZES.row}
                pictureClassName="block h-full w-full"
                alt={`${p.title} website, home page`}
                width={1440}
                height={900}
                loading="lazy" data-near=""
                decoding="async"
                className="h-full w-full object-cover object-top"
              />
            </ZoomShot>
          </Enter>
        </BrowserFrame>
        </TiltFrame>
      </ZoomLink>

      <div className={`md:col-span-5 ${flip ? "md:col-start-1 md:row-start-1" : "md:col-start-8"}`}>
        <div data-row-n className="font-display text-6xl md:text-7xl italic leading-none text-electric">
          {p.n}
        </div>
        <h3 data-row-title className="mt-3 font-display text-4xl md:text-5xl leading-[1.05] tracking-tight text-ink">
          {p.title}
        </h3>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          {p.tags.map((t) => (
            <span key={t} className="rounded-full border border-rule px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.16em] text-ink-soft">
              {t}
            </span>
          ))}
          <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink-faint">{p.year}</span>
        </div>
        <p id={blurbId} data-row-blurb className="mt-4 max-w-md text-base md:text-lg leading-relaxed text-ink-soft">
          {p.blurb}
        </p>
        <VisitLive
          href={p.href}
          newTab={!p.self}
          label={p.self ? "See the portfolio" : "Visit live"}
          arrow={p.self ? "→" : "↗"}
          srText={` ${p.title}, ${p.year} ${linkNote ?? (p.self ? "(back to top)" : "(opens in a new tab)")}`}
          data-row-link
          aria-describedby={blurbId}
          className="mt-6"
        />
      </div>
    </article>
  );
}
