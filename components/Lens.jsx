"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Reveal from "./Reveal";
import WipeLines from "./WipeLines";
import LensTile from "./lens/LensTile";
import Viewer from "./lens/Viewer";
import LensCollage, { LIST_LABEL, TILE_W } from "./lens/LensCollage";
import NoteBody from "./lens/NoteBody";
import { useLayoutTier, useTier } from "./three/TierProvider";
import { DecodeLabel } from "./Scramble";
import { FRAMES, LENS_INTRO } from "@/lib/lens";
import { useReducedMotion } from "@/lib/useReducedMotion";

// § 07 Lens (revisions R7): the photos as a horizontal strip.
//
// Modes (data-lens-mode on #lens):
//   static   the server HTML, and until the device tier is known: a plain
//            row of the ten tiles that scrolls sideways within itself (the
//            page never does), each developing from a halftone print as the
//            row scrolls up into view. What no-JS visitors and crawlers get.
//   still    reduced motion, or no WebGL (tier "none"): the same row, the
//            photos in colour, nothing moving.
//   curve    desktop (md and up) on a device that started on the "full" tier
//            (#lens[data-collage]): the section pins for COLLAGE.pinVhPerStep
//            svh per frame-to-frame step (a tall track with a sticky frame;
//            Lenis stays the scroll, nothing is hijacked) and the scroll
//            slides the photos sideways along a shallow 3D curve, from the
//            first one centred to the last (lib/collage.js): nearest and
//            largest in the middle, receding toward either edge. The 3D
//            scene (lens/CollageScene.jsx) draws them; until it does, or if
//            the stage is lost later, the frames' buttons show the photos
//            themselves, flat, at the same places, moved by the same scroll.
//   flat     phones, or a device that started "lite": the same pinned strip,
//            flat: the row of tiles slid sideways by the scroll.
// A tier dropped after the first decision (the frame probe, a lost context)
// keeps the layout, so the page never re-flows under a reader (as Selected
// Work's arc; TierProvider → useLayoutTier, and LayoutAnchor keeps the
// visitor's place when it first applies). Crossing md (a resize) swaps the
// curve and the flat strip at the same point of the pin.
//
// On the strips:
// - One button per frame ([data-frame="<n>"], with the frame's photo window
//   as [data-photo], so the Viewer opens from and closes into it), in the
//   strip's order, so Tab follows it; keyboard focus slides the strip to
//   the focused frame. On the curve the buttons sit over the frames'
//   projections, transparent while the scene is live (they take the click,
//   the tap, the hover, for the scene's outline, and the focus).
// - Captions ([data-caption="<n>"]) are DOM text under each frame: in the
//   tile's mat on the DOM strips; on the curve, at the frame's projection,
//   under its bottom-left corner, shown for the frames near the middle.
// - The note card (count, range, Instagram) follows the strip, in the page.

const WIDE = "(min-width: 768px)";

// The viewport's width class, read on the client (null in the server HTML
// and while hydrating; a client-side page change reads it at once, so Back to
// Home renders the strip in its first commit, as Selected Work does).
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

  const mode =
    reduced || tier === "none"
      ? "still"
      : tier === "pending" || wide === null || layoutTier === null
        ? "static"
        : wide && layoutTier === "full"
          ? "curve"
          : "flat";
  const pinned = mode === "curve" || mode === "flat";

  const openAt = (i) => {
    const photo = document.querySelector(`#lens [data-frame="${FRAMES[i].n}"] [data-photo]`);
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
  // unmounted and lifted the inert lock off <main>, without scrolling or
  // sliding the strip to it: the page stays where the visitor left it
  // (Damian, Phase 5 gate), from any point of the strip. The next Tab slides
  // the strip on from there.
  useEffect(() => {
    if (open !== null || returnTo.current === null) return;
    const el = document.querySelector(`#lens [data-frame="${FRAMES[returnTo.current].n}"]`);
    restoring.current = true;
    el?.focus({ preventScroll: true });
    restoring.current = false;
    returnTo.current = null;
  }, [open]);

  return (
    <section
      ref={sectionRef}
      id="lens"
      data-lens-mode={mode}
      data-collage={mode === "curve" ? "" : undefined}
      className="relative border-t border-rule pt-32 pb-32 md:pt-44 md:pb-44"
    >
      <div className="grid grid-cols-12 gap-6 px-6 md:px-10">
        <div className="col-span-12 md:col-span-3">
          <DecodeLabel className="section-label">§ 07 — Lens</DecodeLabel>
        </div>
        <div className="col-span-12 md:col-span-9 md:col-start-4">
          <WipeLines as="h2" className="font-display text-5xl md:text-7xl leading-[0.95] tracking-tight text-ink">
            Off-duty, <span className="italic text-electric">through glass</span>.
          </WipeLines>
          <Reveal delay={0.1}>
            <p className="mt-6 max-w-xl text-base md:text-lg text-ink-soft">{LENS_INTRO}</p>
          </Reveal>
        </div>
      </div>

      {pinned ? (
        <LensCollage curve={mode === "curve"} sectionRef={sectionRef} onOpen={openAt} restoring={restoring} />
      ) : (
        <LensRow onOpen={openAt} />
      )}

      <div className={`px-6 md:px-10 ${pinned ? "mt-4" : "mt-10 md:mt-14"}`}>
        <div data-lens-note className="ml-auto flex w-full max-w-[22rem] flex-col justify-between gap-6 border border-rule p-5">
          <NoteBody />
        </div>
      </div>

      {open !== null && <Viewer index={open} originRect={origin} onClose={close} onStep={step} />}
    </section>
  );
}

// The plain row: the server HTML, reduced motion and no WebGL. It scrolls
// sideways within itself; the page never does.
function LensRow({ onOpen }) {
  return (
    <ul
      data-lens-strip=""
      aria-label={LIST_LABEL}
      className="mt-16 flex snap-x snap-mandatory items-start gap-4 overflow-x-auto px-6 pb-4 md:mt-24 md:gap-6 md:px-10"
    >
      {FRAMES.map((f, i) => (
        <li key={f.n} className={`flex-none snap-center ${TILE_W}`}>
          <LensTile frame={f} index={i} onOpen={onOpen} axis="y" />
        </li>
      ))}
    </ul>
  );
}
