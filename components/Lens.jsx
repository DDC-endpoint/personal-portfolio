"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Reveal from "./Reveal";
import SplitLines from "./SplitLines";
import LensTile from "./lens/LensTile";
import Viewer from "./lens/Viewer";
import LensCollage from "./lens/LensCollage";
import NoteBody from "./lens/NoteBody";
import { useLayoutTier, useTier } from "./three/TierProvider";
import { DecodeLabel } from "./Scramble";
import { FRAMES, LENS_NOTE, LENS_INTRO } from "@/lib/lens";
import { useReducedMotion } from "@/lib/useReducedMotion";

// § 07 Lens (docs/v5/design.md § 6.6): the drifting collage.
//
// Modes (data-lens-mode on #lens):
//   static   the server HTML, and until the device tier is known: the grid
//            (below). What no-JS visitors and crawlers get.
//   grid     reduced motion, no WebGL (tier "none"), or a device that started
//            "lite": the same grid. The compact mixed-size grid (Damian,
//            2026-10-26): six columns of 3:4 tiles, two 2×2 heroes and the note
//            tile, each tile developing from a halftone print as it scrolls in.
//   collage  a device that started on the "full" tier (#lens[data-collage]):
//            the section pins for COLLAGE.pinVhPerFrame svh per frame (a tall
//            track with a sticky frame; Lenis stays the scroll, nothing is
//            hijacked) and the scroll flies the camera forward through the
//            photos, planes at different depths (lib/collage.js). Desktop
//            shows all ten; phones the six PHONE_PICKS, spread vertically.
//            The 3D scene (lens/CollageScene.jsx) draws them; until it does,
//            or if the stage is lost later, the frames' buttons show the
//            photos themselves, flat, at the same places, moved by the same
//            scroll. A tier dropped after the first decision (the frame
//            probe, a lost context) keeps this layout, so the page never
//            re-flows under a reader (as Selected Work's arc; TierProvider →
//            useLayoutTier, and LayoutAnchor keeps the visitor's place when
//            it first applies).
//
// In the collage:
// - One button per frame ([data-frame="<n>"], with the frame's photo window
//   as [data-photo], so the Viewer opens from and closes into it) placed
//   over its frame's projection. While the scene is live they're transparent
//   but stay where the frames are: they take the click, the tap, the hover
//   (the scene traces the outline) and keyboard focus. Tab reaches every
//   frame; a focused frame that's off screen or far off is flown to.
// - Captions ([data-caption="<n>"]) are DOM labels at each frame's
//   projection, under its bottom-left corner, fading in as it nears.
// - The note card (count, range, Instagram) closes the stretch: it rises in
//   the middle once the camera is past the last photo.

const WIDE = "(min-width: 768px)";

// The viewport's width class, read on the client (null in the server HTML
// and while hydrating; a client-side page change reads it at once, so Back to
// Home renders the collage in its first commit, as Selected Work does).
const subscribeWide = (fn) => {
  const mq = window.matchMedia(WIDE);
  mq.addEventListener("change", fn);
  return () => mq.removeEventListener("change", fn);
};
const wideNow = () => window.matchMedia(WIDE).matches;
const wideServer = () => null;

export default function Lens() {
  const sectionRef = useRef(null);
  const tier = useTier();
  const reduced = useReducedMotion();
  const wide = useSyncExternalStore(subscribeWide, wideNow, wideServer);
  // The tier the layout follows: the first "full" or "lite" decided.
  const layoutTier = useLayoutTier();
  const [open, setOpen] = useState(null);
  const [origin, setOrigin] = useState(null);
  const returnTo = useRef(null);
  const restoring = useRef(false);
  const nearestRef = useRef(null);


  const mode =
    reduced || tier === "none" ? "grid" : tier === "pending" || wide === null || layoutTier === null ? "static" : layoutTier === "full" ? "collage" : "grid";

  const openAt = (i) => {
    const photo = document.querySelector(`[data-frame="${FRAMES[i].n}"] [data-photo]`);
    setOrigin(photo?.getBoundingClientRect() ?? null);
    returnTo.current = null;
    setOpen(i);
  };
  const step = (d) => setOpen((i) => (i + d + FRAMES.length) % FRAMES.length);
  const close = (i) => {
    returnTo.current = i;
    setOpen(null);
  };

  // Focus goes back to the frame the viewer closed on, once the viewer has
  // unmounted and lifted the inert lock off <main>, without scrolling to it:
  // the page stays where the visitor left it (Damian, Phase 5 gate). The
  // phone collage shows six of the ten, and the camera has passed some: a
  // frame that isn't on screen sends focus to the nearest one that is (never
  // to a parked, invisible one).
  useEffect(() => {
    if (open !== null || returnTo.current === null) return;
    const exact = document.querySelector(`#lens [data-frame="${FRAMES[returnTo.current].n}"]`);
    const collage = nearestRef.current;
    const el = exact && (!collage || exact.querySelector("[data-photo]")) ? exact : (collage?.() ?? exact ?? document.querySelector("#lens [data-frame]"));
    restoring.current = true;
    el?.focus({ preventScroll: true });
    restoring.current = false;
    returnTo.current = null;
  }, [open]);

  return (
    <section
      ref={sectionRef}
      id="lens"
      data-chapter="ivory"
      data-lens-mode={mode}
      data-collage={mode === "collage" ? "" : undefined}
      className={`relative border-t border-rule pt-32 md:pt-44 ${mode === "collage" ? "" : "pb-32 md:pb-44"}`}
    >
      <div className="grid grid-cols-12 gap-6 px-6 md:px-10">
        <div className="col-span-12 md:col-span-3">
          <DecodeLabel className="section-label">§ 07 — Lens</DecodeLabel>
        </div>
        <div className="col-span-12 md:col-span-9 md:col-start-4">
          <SplitLines as="h2" className="font-display text-5xl md:text-7xl leading-[0.95] tracking-tight text-ink">
            Off-duty, <span className="italic text-electric">through glass</span>.
          </SplitLines>
          <Reveal delay={0.1}>
            <p className="mt-6 max-w-xl text-base md:text-lg text-ink-soft">{LENS_INTRO}</p>
          </Reveal>
        </div>
      </div>

      {mode === "collage" ? (
        <LensCollage mobile={!wide} sectionRef={sectionRef} onOpen={openAt} restoring={restoring} nearestRef={nearestRef} />
      ) : (
        <LensGrid onOpen={openAt} />
      )}

      {open !== null && <Viewer index={open} originRect={origin} onClose={close} onStep={step} />}
    </section>
  );
}

// The grid: the server HTML, and every visitor without the collage.
function LensGrid({ onOpen }) {
  const { col, row } = LENS_NOTE.area;
  return (
    <div className="@container mt-16 px-6 md:mt-24 md:px-10">
      <div
        data-lens-grid
        className="grid grid-cols-2 gap-2.5 md:grid-cols-6 md:gap-4 md:auto-rows-[calc((100cqw_-_80px)/6*4/3)]"
      >
        {FRAMES.map((f, i) => (
          <LensTile key={f.n} frame={f} index={i} onOpen={onOpen} />
        ))}
        <div
          data-lens-note
          style={{ "--col": `${col[0]} / ${col[1]}`, "--row": `${row[0]} / ${row[1]}` }}
          className="col-span-2 flex flex-col justify-between gap-6 border border-rule p-5 md:[grid-column:var(--col)] md:[grid-row:var(--row)]"
        >
          <NoteBody />
        </div>
      </div>
    </div>
  );
}
