"use client";
import { useRef } from "react";
import Hud from "./hero/Hud";
import { useHeroArrival } from "./hero/useHeroArrival";
import { HERO_PHOTO } from "@/lib/heroPhoto";

// The V5 hero (docs/v5/design.md § 6.1): the hoodie photo, the giant name and
// a light game HUD, and nothing else (the anti-goal is clutter).
//
// Layout (globals.css → "The hero" holds the tokens):
//   - phones and tablets (below lg): the HUD's top row, the 4:5 stage (a
//     little over half the screen), the name on two lines under it, then
//     the lede and the XP bar;
//   - desktop (lg and up): the stage is bottom-anchored and centred, and the name spans
//     the width on one row behind the shoulders, so the photo overlaps it.
//
// Hooks for the headset (plan Task 13), the trail (Task 14) and the scroll
// handoff (Task 15): #top[data-hero], [data-hero-stage] (the headset's
// SceneView mounts inside it), [data-hero-photo], [data-hero-name],
// [data-hud] with [data-hud-xp], and the window event "ddc:hero-drawn"
// (components/hero/useHeroArrival.js).
//
// The photo is the LCP element: preloaded at high priority (app/(site)/
// page.jsx), in the server HTML with its srcset, and never hidden. It paints
// under the curtain; the arrival's block wipe only takes away the ivory cover
// laid over it.
export default function Hero() {
  const ref = useRef(null);
  useHeroArrival(ref);

  return (
    <section
      id="top"
      ref={ref}
      data-hero=""
      className="relative flex flex-col overflow-hidden pt-(--stage-top) pb-(--hero-pb) lg:block lg:h-svh lg:min-h-[560px] lg:p-0"
    >
      {/* The giant name. Each line rises as one unit from behind its own
          line mask; the masks overhang a little so the italic is never cut.
          The masks are block spans: an h1 holds phrasing content only. */}
      <h1
        data-hero-name=""
        className="relative order-2 mt-3 px-6 font-display text-(length:--name-stack) leading-[0.84] tracking-tightest uppercase text-ink lg:absolute lg:inset-x-0 lg:top-(--name-top) lg:m-0 lg:flex lg:items-end lg:justify-between lg:px-10 lg:text-(length:--name-size)"
      >
        <span className="-mx-[0.08em] block overflow-hidden px-[0.08em] pb-[0.04em]">
          <span data-hero-line="" className="inline-block">
            Damian
          </span>
        </span>{" "}
        <span className="-mx-[0.08em] block overflow-hidden px-[0.08em] pb-[0.04em]">
          <span data-hero-line="" className="inline-block whitespace-nowrap">
            <span className="font-display italic text-electric">De</span> Cruz.
          </span>
        </span>
      </h1>

      {/* The 4:5 stage, in front of the name. */}
      <div
        data-hero-stage=""
        className="relative z-10 order-1 mx-auto h-(--stage-h) w-(--stage-w) lg:absolute lg:bottom-0 lg:left-[calc(50%-var(--stage-w)/2)] lg:mx-0"
      >
        {/* Dark theme only: a faint electric glow behind the shoulders, so
            the navy hoodie doesn't sink into the navy page. */}
        <div aria-hidden="true" className="hero-glow absolute inset-0 hidden dark:block" />
        <img
          data-hero-photo=""
          src={HERO_PHOTO.src}
          srcSet={HERO_PHOTO.srcSet}
          sizes={HERO_PHOTO.sizes}
          width={HERO_PHOTO.width}
          height={HERO_PHOTO.height}
          fetchPriority="high"
          alt="Damian De Cruz in a navy hoodie"
          draggable={false}
          className="hero-photo absolute inset-0 h-full w-full select-none object-contain object-bottom"
        />
        {/* The arrival's wipe: an ivory cover over the photo, taken away to
            the right as an electric block rides its edge. Both transforms;
            both off in the server HTML (globals.css). */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <div data-hero-cover="" className="absolute inset-0 bg-ivory" />
          <div data-hero-block="" className="absolute inset-0">
            <span data-hero-bar="" className="absolute inset-y-0 left-0 w-[6%] -translate-x-1/2 bg-electric" />
          </div>
        </div>
      </div>

      <Hud
        lede={
          // COPY DRAFT — Damian approves
          <p data-hero-lede="" className="whitespace-nowrap font-sans text-[13px] leading-snug normal-case tracking-normal text-ink-soft lg:text-right xl:text-[15px]">
            Creative technologist · Colombo
          </p>
        }
      />
    </section>
  );
}
