"use client";
import { useEffect, useRef, useState } from "react";
import Reveal from "./Reveal";
import WipeLines from "./WipeLines";
import LensTile from "./lens/LensTile";
import Viewer from "./lens/Viewer";
import Viewfinder from "./lens/Viewfinder";
import NoteBody from "./lens/NoteBody";
import { useLayoutTier, useTier } from "./three/TierProvider";
import { DecodeLabel } from "./Scramble";
import { FRAMES, LENS_INTRO } from "@/lib/lens";
import { useReducedMotion } from "@/lib/useReducedMotion";

// § 07 Lens (revisions round 2, Q5): the photos through a camera viewfinder.
//
// Modes (data-lens-mode on #lens):
//   static      the server HTML, and until the device tier is known: a plain
//               strip of the ten tiles with their captions, which scrolls
//               sideways within itself (the page never does), each developing
//               from a halftone print as the strip scrolls up into view. What
//               no-JS visitors and crawlers get.
//   still       reduced motion, or a device with no WebGL (tier "none"): the
//               same strip, the photos in colour, nothing moving.
//   viewfinder  every device that started on the "full" or "lite" tier, phones
//               included (lens/Viewfinder.jsx): one photo at a time in a
//               viewfinder HUD, the section pinned while each scroll step
//               clicks the shutter on to the next frame. On phones (below md)
//               there's no pin: a "Next frame →" pill, or a tap on the photo,
//               clicks it instead, and the footer follows the section. DOM
//               only: the Lens has no 3D scene (3D stays in the hero and the arc).
// The layout follows the first tier decided (TierProvider → useLayoutTier), so
// a later drop (the frame probe, a lost context) never re-flows the page under
// a reader, and LayoutAnchor keeps the visitor's place when it first applies.
//
// The Viewer opens from a frame's button ([data-frame="<n>"], its photo window
// [data-photo]; not the phone viewfinder's, which steps the frames instead)
// and hands focus back to it, or to the viewfinder when the
// visitor stepped the Viewer on to a frame the viewfinder isn't showing.
// The note card (count, range, Instagram) follows, centred.

// COPY DRAFT — Damian approves (the strip's name, read by screen readers)
const LIST_LABEL = "Lens photographs";

// A tile's width in the static strip: about a quarter of a desktop screen, two
// thirds of a phone's, and never so tall that it and its caption overflow it.
const TILE_W = "w-[min(64vw,calc(58svh*0.75))] md:w-[min(26vw,calc(58svh*0.75))]";

export default function Lens() {
  const tier = useTier();
  const reduced = useReducedMotion();
  // The tier the layout follows: the first "full" or "lite" decided.
  const layoutTier = useLayoutTier();
  const [open, setOpen] = useState(null);
  const [origin, setOrigin] = useState(null);
  const returnTo = useRef(null);
  const restoring = useRef(false);

  const mode = reduced || tier === "none" ? "still" : tier === "pending" || layoutTier === null ? "static" : "viewfinder";
  const pinned = mode === "viewfinder";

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

  // Focus goes back to the frame the viewer closed on (the viewfinder's
  // button, whichever frame it shows, when that frame isn't on the page),
  // once the viewer has unmounted and lifted the inert lock off <main>,
  // without scrolling to it: the page stays where the visitor left it
  // (Damian, Phase 5 gate).
  useEffect(() => {
    if (open !== null || returnTo.current === null) return;
    const el =
      document.querySelector(`#lens [data-frame="${FRAMES[returnTo.current].n}"]`) ?? document.querySelector("#lens [data-viewfinder] [data-frame]");
    restoring.current = true;
    el?.focus({ preventScroll: true });
    restoring.current = false;
    returnTo.current = null;
  }, [open]);

  return (
    <section
      id="lens"
      data-lens-mode={mode}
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

      {pinned ? <Viewfinder onOpen={openAt} restoring={restoring} /> : <LensRow onOpen={openAt} />}

      {/* The note card: centred, a bit bigger than R11's (spec § 6). */}
      <div className={`px-6 md:px-10 ${pinned ? "mt-6 md:mt-10" : "mt-10 md:mt-14"}`}>
        <div data-lens-note className="mx-auto flex w-full max-w-[28rem] flex-col items-center gap-6 border border-rule p-7 text-center md:p-9">
          <NoteBody />
        </div>
      </div>

      {open !== null && <Viewer index={open} originRect={origin} onClose={close} onStep={step} />}
    </section>
  );
}

// The static strip: the server HTML, reduced motion and no WebGL. It scrolls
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
          <LensTile frame={f} index={i} onOpen={onOpen} />
        </li>
      ))}
    </ul>
  );
}
