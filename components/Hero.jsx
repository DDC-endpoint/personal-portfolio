"use client";
import { lazy, useEffect, useRef, useState } from "react";
import Hud from "./hero/Hud";
import { useHeadsetStill } from "./hero/useHeadsetStill";
import { useHeroArrival } from "./hero/useHeroArrival";
import { useHeroExit } from "./hero/useHeroExit";
import SceneView from "./three/SceneView";
import { asset } from "@/lib/assets";
import { sceneFlags } from "@/lib/headsetFit";
import { FADE_S } from "@/lib/heroArrival";
import { HERO_PHOTO } from "@/lib/heroPhoto";
import { CARD_CROP } from "@/lib/heroExit";
import Signature, { SIGN_BOX } from "./hero/Signature";

// The headset's scene is 3D code: its chunk loads only once the stage is
// ready (SceneView renders it then). React.lazy, not next/dynamic, so it
// suspends into SceneView's own boundary and the still stays until it draws.
const HeadsetScene = lazy(() => import("./hero/HeadsetScene"));
const HEADSET_LABEL = "A wireframe gaming headset with a visor, drawn over the photo";
// About's square card's window on the 4:5 stage (lib/heroExit.js → CARD_CROP).
const SQUARE = { top: `${CARD_CROP.top * 100}%`, bottom: `${CARD_CROP.bottom * 100}%` };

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
// exit (components/hero/useHeroExit.js): #top[data-hero], [data-hero-stage]
// (the headset's SceneView mounts inside it), [data-hero-exit] (the layer
// the exit carries to About's card) with [data-hero-square] and
// [data-hero-sign], [data-hero-photo], [data-hero-name], [data-hud] with
// [data-hud-xp], and the window event "ddc:hero-drawn"
// (components/hero/useHeroArrival.js).
//
// The headset (plan Task 13) is a SceneView over the stage: the Stage canvas
// draws components/hero/HeadsetScene.jsx there on the "full" tier; every
// other case (no JS, reduced motion, no WebGL, a weak device) gets the still,
// public/hero/headset-still.webp (scripts/render-headset-still.mjs). The
// still rides in [data-hero-rise] with the photo, so it arrives with it; on
// the full tier it waits hidden for the live headset instead, and fades in
// only if the scene is late or gone (components/hero/useHeadsetStill.js →
// the stage's data-headset-still). In development, ?still=1 hides the photo
// and the HUD for that script's capture (lib/headsetFit.js → sceneFlags).
//
// The photo: head and shoulders, cut at the chest (scripts/process-hoodie.mjs
// → FRAME). Preloaded at high priority (app/(site)/page.jsx), in the server
// HTML with its srcset, never hidden by opacity. It paints under the
// curtain, under the page-coloured cover; the arrival (components/hero/
// useHeroArrival.js) takes the cover away and raises [data-hero-rise] (the
// glow, the photo and the headset) from below the screen's bottom edge into
// place. The stage itself never moves, so its box is the photo's rest box.
export default function Hero() {
  const ref = useRef(null);
  const stageRef = useRef(null);
  const [still, setStill] = useState(false);
  const headsetStill = useHeadsetStill(stageRef);
  // The scroll exit (components/hero/useHeroExit.js) feeds the headset its
  // drawn share through this ref (1 at rest).
  const exit = useRef({ draw: 1 });
  useHeroArrival(ref);
  useHeroExit(ref, exit);
  useEffect(() => setStill(sceneFlags(window.location.search, process.env.NODE_ENV !== "production").still), []);

  return (
    <section
      id="top"
      ref={ref}
      data-hero=""
      data-still={still ? "" : undefined}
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
        ref={stageRef}
        data-hero-stage=""
        data-headset-still={headsetStill ?? undefined}
        className="group/stage relative z-10 order-1 mx-auto h-(--stage-h) w-(--stage-w) lg:absolute lg:bottom-0 lg:left-[calc(50%-var(--stage-w)/2)] lg:mx-0"
      >
        {/* The travelling layer (components/hero/useHeroExit.js): on the
            way down to About it carries the photo onto About's square card,
            clipped to the square, with the card's surface fading in behind
            it and the signature drawing over it. At rest it is the stage. */}
        <div data-hero-exit="" className="absolute inset-0">
          <div data-hero-card="" aria-hidden="true" className="absolute inset-x-0 bg-mist" style={SQUARE} />
          {/* What the arrival raises from below the screen, as one: the
              glow, the photo and the headset. */}
          <div data-hero-rise="" className="absolute inset-0">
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
            {/* The headset: live 3D, or the still (lines only, so the dark
                theme lifts it to its own ink-faint). The exit fades it out
                before the photo moves. */}
            <div data-hero-headset="" className="absolute inset-0">
              <SceneView
                className="h-full w-full"
                label={HEADSET_LABEL}
                fallback={
                  <img
                    src={asset("/hero/headset-still.webp")}
                    width={1000}
                    height={1250}
                    alt={HEADSET_LABEL}
                    // Low, so the photo (same box, preloaded high) paints first
                    // and stays the LCP element.
                    fetchPriority="low"
                    decoding="async"
                    draggable={false}
                    style={{ transition: `opacity ${FADE_S}s linear` }}
                    className="pointer-events-none absolute inset-0 h-full w-full select-none object-contain dark:brightness-150 js:group-data-[headset-still=wait]/stage:opacity-0"
                  />
                }
              >
                <HeadsetScene stageRef={stageRef} exit={exit} />
              </SceneView>
            </div>
          </div>
          {/* The card's square window on the stage, and the signature on it
              (undrawn until the exit draws it: globals.css). */}
          <div data-hero-square="" aria-hidden="true" className="pointer-events-none absolute inset-x-0" style={SQUARE}>
            <Signature data-hero-sign="" className={SIGN_BOX} />
          </div>
        </div>
        {/* The cover: page-coloured, over the photo until the arrival starts
            (globals.css → hero-hold-cover), so the photo paints in place (the
            LCP element) before it rises. Off at rest and in the server HTML. */}
        <div aria-hidden="true" data-hero-clip="" className="pointer-events-none absolute inset-0 overflow-hidden">
          <div data-hero-cover="" className="absolute inset-0 bg-ivory" />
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
