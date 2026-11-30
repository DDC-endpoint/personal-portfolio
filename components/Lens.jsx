"use client";
import { lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Reveal from "./Reveal";
import SplitLines from "./SplitLines";
import LensTile from "./lens/LensTile";
import Viewer from "./lens/Viewer";
import SceneView from "./three/SceneView";
import { useTier } from "./three/TierProvider";
import { DecodeLabel } from "./Scramble";
import { FRAMES, LENS_NOTE, LENS_INTRO } from "@/lib/lens";
import { COLLAGE, cameraZ, collageLayout, focusMix, progressForFrame, projectFrame } from "@/lib/collage";
import { getLenis, onLenis } from "@/lib/lenis";
import { useReducedMotion } from "@/lib/useReducedMotion";

// The collage's scene is 3D code: its chunk loads once the stage is ready
// (SceneView renders it then), well before the section is near.
const CollageScene = lazy(() => import("./lens/CollageScene"));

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
//            re-flows under a reader (as Selected Work's arc).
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
// COPY DRAFT — Damian approves (the scene's and the frames' list's names, read by screen readers)
const SCENE_LABEL = "Photographs drifting at different depths";
const LIST_LABEL = "Lens photographs";

export default function Lens() {
  const sectionRef = useRef(null);
  const tier = useTier();
  const reduced = useReducedMotion();
  const [wide, setWide] = useState(null);
  // The tier the layout follows: the first "full" or "lite" decided.
  const [layoutTier, setLayoutTier] = useState(null);
  const [open, setOpen] = useState(null);
  const [origin, setOrigin] = useState(null);
  const returnTo = useRef(null);
  const restoring = useRef(false);

  useLayoutEffect(() => {
    const mq = window.matchMedia(WIDE);
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  useLayoutEffect(() => {
    if (layoutTier === null && (tier === "full" || tier === "lite")) setLayoutTier(tier);
  }, [tier, layoutTier]);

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
  // phone collage shows six of the ten: a frame it doesn't show leaves focus
  // on the first frame it does.
  useEffect(() => {
    if (open !== null || returnTo.current === null) return;
    const el =
      document.querySelector(`#lens [data-frame="${FRAMES[returnTo.current].n}"]`) ?? document.querySelector("#lens [data-frame]");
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
        <LensCollage mobile={!wide} sectionRef={sectionRef} onOpen={openAt} restoring={restoring} />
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

// The note's words and link, in the grid's tile and the collage's card.
function NoteBody({ onLinkFocus }) {
  return (
    <>
      <div className="font-display text-4xl leading-none text-ink">
        {LENS_NOTE.count} <span className="italic text-electric">frames</span>
      </div>
      <div>
        <p className="font-mono text-[9px] uppercase leading-[1.6] tracking-[0.14em] text-ink-faint">
          {LENS_NOTE.range}
          <br />
          {LENS_NOTE.note}
        </p>
        <a
          href={LENS_NOTE.href}
          target="_blank"
          rel="noopener noreferrer"
          data-hover
          onFocus={onLinkFocus}
          className="group mt-2 inline-flex items-center gap-2 font-display text-2xl italic text-ink"
        >
          <span className="link-line">{LENS_NOTE.handle}</span>
          <span className="font-sans text-sm not-italic transition-transform duration-500 group-hover:translate-x-1">↗</span>
        </a>
      </div>
    </>
  );
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
// Captions show once their frame is this near, fully from CAPTION_FULL.
const CAPTION_FROM = 6;
const CAPTION_FULL = 4.2;
// The flat frames (before the scene draws, or after it's lost) fade with depth.
const FLAT_FADE = 0.4;

// The pinned collage. `restoring` is true while the Lens hands focus back
// after the Viewer: that focus never moves the page.
function LensCollage({ mobile, sectionRef, onOpen, restoring }) {
  const layout = useMemo(() => collageLayout(FRAMES, { mobile }), [mobile]);
  const trackRef = useRef(null);
  const frameRef = useRef(null);
  const listRef = useRef(null);
  const capsRef = useRef(null);
  const noteRef = useRef(null);
  const capWidths = useRef([]);
  const progressRef = useRef(0);
  // The track's geometry and the progress last read (the scroll effect's).
  const lastRef = useRef({ key: "", p: null });
  // Shared with the scene (CollageScene.jsx's header says who writes what).
  const collage = useRef({ camZ: 0, hover: null, focus: null, invalidate: null });
  const [live, setLive] = useState(false);
  const pin = `${layout.length * COLLAGE.pinVhPerFrame}svh`;

  // Every frame's button and caption, and the note card, for `progress`.
  const place = useCallback(
    (progress) => {
      const f = frameRef.current;
      const buttons = listRef.current?.children;
      const caps = capsRef.current?.children;
      if (!f || !buttons || !caps) return;
      progressRef.current = progress;
      const camZ = cameraZ(progress, layout);
      collage.current.camZ = camZ;
      const view = { width: f.clientWidth, height: f.clientHeight };
      layout.forEach((fr, i) => {
        const r = projectFrame(fr, camZ, view);
        const li = buttons[i];
        const btn = li?.firstElementChild;
        const photo = btn?.firstElementChild;
        const cap = caps[i];
        if (!btn || !photo || !cap) return;
        if (r.visible) {
          btn.style.transform = `translate3d(${r.left.toFixed(1)}px, ${r.top.toFixed(1)}px, 0)`;
          btn.style.width = `${r.width.toFixed(1)}px`;
          btn.style.height = `${r.height.toFixed(1)}px`;
          btn.style.opacity = String(1 - FLAT_FADE * focusMix(r.distance));
          btn.style.pointerEvents = "";
          photo.setAttribute("data-photo", "");
          const cw = capWidths.current[i] ?? 0;
          const x = clamp(r.left, 12, Math.max(12, view.width - cw - 12));
          cap.style.transform = `translate3d(${x.toFixed(1)}px, ${(r.top + r.height + 10).toFixed(1)}px, 0)`;
          cap.style.opacity = String(smoothstep(CAPTION_FROM, CAPTION_FULL, r.distance));
        } else {
          // Parked in the frame's corner: still focusable (focus flies the
          // camera back to it), but out of the pointer's way, and without a
          // photo window, so the Viewer fades rather than closing into it.
          btn.style.transform = "translate3d(0, 0, 0)";
          btn.style.width = "1px";
          btn.style.height = "1px";
          btn.style.opacity = "0";
          btn.style.pointerEvents = "none";
          photo.removeAttribute("data-photo");
          cap.style.opacity = "0";
        }
      });
      const note = noteRef.current;
      if (note) {
        const k = smoothstep(COLLAGE.travelEnd - 0.04, COLLAGE.travelEnd + 0.08, progress);
        note.style.opacity = String(k);
        note.style.transform = `translate3d(-50%, calc(-50% + ${((1 - k) * 28).toFixed(1)}px), 0)`;
        note.style.pointerEvents = k > 0.5 ? "" : "none";
      }
      collage.current.invalidate?.();
    },
    [layout]
  );

  // The captions' widths, for keeping them on screen: read on mount and
  // resize only, never in the scroll's writes.
  const measure = useCallback(() => {
    const caps = capsRef.current?.children;
    if (caps) capWidths.current = [...caps].map((c) => c.offsetWidth);
  }, []);

  // The scene going live hides the flat photos; the scene going (a lost
  // stage) shows them again.
  useEffect(() => {
    const el = frameRef.current;
    const read = () => setLive(Boolean(el.querySelector('[data-scene="live"]')));
    read();
    const mo = new MutationObserver(read);
    mo.observe(el, { subtree: true, attributes: true, attributeFilter: ["data-scene"] });
    return () => mo.disconnect();
  }, []);

  // The pinned track's progress flies the camera: on Lenis's scroll event
  // when the page has Lenis (it reports native scrolls too; the Stage redraws
  // on the same event), else a passive native listener; and again on a
  // resize, which moves the track and resizes the frame.
  //
  // The progress is the collage's own state, not the scroll's: when the
  // track's geometry changes mid-pin (a resize or an orientation change
  // changes its svh height), the same scrollY would map to another point in
  // the flight, so the page is scrolled instantly back to where the last
  // progress belongs (as Selected Work's arc does). That memory outlives the
  // layout: crossing to the phone collage keeps the place in the stretch.
  useEffect(() => {
    const last = lastRef.current;
    const EPS = 1e-3;
    const read = (resized = false) => {
      const t = trackRef.current;
      const f = frameRef.current;
      if (!t || !f) return;
      let r = t.getBoundingClientRect();
      const fh = f.offsetHeight;
      let span = r.height - fh;
      const key = `${Math.round(r.top + window.scrollY)}|${Math.round(r.height)}|${fh}|${f.clientWidth}`;
      const changed = last.key !== "" && key !== last.key;
      const restore = changed && last.p !== null && last.p > EPS && last.p < 1 - EPS && span > 0;
      // Recorded before the restore: the scroll it fires (Lenis's immediate
      // scrollTo is synchronous) re-enters read() and must see it as seen.
      last.key = key;
      if (restore) {
        const y = Math.round(r.top + window.scrollY + last.p * span);
        const lenis = getLenis();
        if (lenis) {
          // Its own measure of the page may not have caught up with the
          // resize yet, and it clamps to it.
          lenis.resize();
          lenis.scrollTo(y, { immediate: true });
        } else window.scrollTo({ top: y, behavior: "instant" });
        r = t.getBoundingClientRect();
        span = r.height - fh;
      }
      const p = clamp(span > 0 ? -r.top / span : 0, 0, 1);
      if (p === last.p && !changed && !resized) return; // far from #lens, nothing moves
      last.p = p;
      place(p);
    };
    const onScroll = () => read();
    const onResize = () => {
      measure();
      read(true);
    };
    let off = null;
    const follow = (lenis) => {
      off?.();
      if (lenis) off = lenis.on("scroll", onScroll);
      else {
        window.addEventListener("scroll", onScroll, { passive: true });
        off = () => window.removeEventListener("scroll", onScroll);
      }
    };
    follow(getLenis());
    const offLenis = onLenis(follow);
    // The track and the frame resizing, and the page's height changing (the
    // sections above re-flowing after a resize move the track).
    const ro = new ResizeObserver(onResize);
    ro.observe(trackRef.current);
    ro.observe(frameRef.current);
    ro.observe(document.body);
    window.addEventListener("resize", onResize);
    measure();
    read(true);
    return () => {
      off?.();
      offLenis();
      ro.disconnect();
      window.removeEventListener("resize", onResize);
    };
  }, [place, measure]);

  // Scrolls the page so the flight is at `progress`.
  const flyTo = useCallback((progress) => {
    const t = trackRef.current;
    const f = frameRef.current;
    if (!t || !f) return;
    const top = t.getBoundingClientRect().top + window.scrollY;
    const y = Math.round(top + progress * (t.offsetHeight - f.offsetHeight));
    const lenis = getLenis();
    if (lenis) lenis.scrollTo(y, { duration: 0.9 });
    else window.scrollTo({ top: y, behavior: "instant" });
  }, []);

  // Keyboard focus outlines the frame in 3D, and flies to it if it's off
  // screen or still far off. Handing focus back after the Viewer never moves
  // the page.
  const onFocus = (e) => {
    const btn = e.target.closest?.("[data-collage-index]");
    if (!btn) return;
    const i = Number(btn.dataset.collageIndex);
    collage.current.focus = i;
    collage.current.invalidate?.();
    if (restoring.current || !btn.matches(":focus-visible")) return;
    const r = projectFrame(layout[i], cameraZ(progressRef.current, layout), {
      width: frameRef.current.clientWidth,
      height: frameRef.current.clientHeight,
    });
    if (r.visible && r.distance <= COLLAGE.viewDistance + 1.5) return;
    flyTo(progressForFrame(layout[i], layout));
  };
  const onBlur = (e) => {
    if (listRef.current?.contains(e.relatedTarget)) return;
    collage.current.focus = null;
    collage.current.invalidate?.();
  };
  const onNoteFocus = (e) => {
    if (!restoring.current && e.currentTarget.matches(":focus-visible") && progressRef.current < COLLAGE.travelEnd + 0.08) flyTo(1);
  };
  const setHover = (i) => {
    collage.current.hover = i;
    collage.current.invalidate?.();
  };

  return (
    <div ref={trackRef} data-lens-track="" style={{ "--lens-pin": pin }} className="relative mt-16 h-[calc(100svh+var(--lens-pin))] md:mt-24">
      <div ref={frameRef} data-lens-frame="" className="sticky top-0 z-[35] h-svh overflow-clip">
        <SceneView
          className="h-full w-full"
          label={SCENE_LABEL}
          fallback={
            <ul
              ref={listRef}
              data-collage-frames=""
              aria-label={LIST_LABEL}
              onFocus={onFocus}
              onBlur={onBlur}
              className="absolute inset-0 z-[1] pointer-events-none"
            >
              {layout.map((fr, i) => {
                const frame = FRAMES.find((f) => f.n === fr.n);
                const index = FRAMES.indexOf(frame);
                return (
                  <li key={fr.n} style={{ zIndex: layout.length - i }} className="absolute left-0 top-0">
                    <CollageFrame frame={frame} index={index} order={i} live={live} onOpen={onOpen} onHover={setHover} />
                  </li>
                );
              })}
            </ul>
          }
        >
          <CollageScene collage={collage} layout={layout} frames={FRAMES} boxRef={frameRef} sectionRef={sectionRef} mobile={mobile} />
        </SceneView>

        <div ref={capsRef} aria-hidden="true" className="pointer-events-none absolute inset-0 z-[2]">
          {layout.map((fr) => {
            const f = FRAMES.find((x) => x.n === fr.n);
            return (
              <p
                key={fr.n}
                data-caption={fr.n}
                style={{ opacity: 0 }}
                className="absolute left-0 top-0 max-w-[calc(100%-24px)] font-mono text-[10px] uppercase leading-[1.5] tracking-[0.14em] text-ink-soft"
              >
                {f.caption} · {f.month}
              </p>
            );
          })}
        </div>

        <div
          ref={noteRef}
          data-lens-note=""
          style={{ opacity: 0, transform: "translate3d(-50%, -50%, 0)" }}
          className="absolute left-1/2 top-1/2 z-[3] flex w-[min(22rem,calc(100%-48px))] flex-col justify-between gap-8 border border-rule bg-ivory p-6"
        >
          <NoteBody onLinkFocus={onNoteFocus} />
        </div>
      </div>
    </div>
  );
}

// One frame's button: placed over its frame by LensCollage (style written
// per scroll). While the scene is live it's transparent; otherwise it shows
// the photo, flat, in the grid tiles' mat and hairline.
function CollageFrame({ frame, index, order, live, onOpen, onHover }) {
  const { n, caption, month, src } = frame;
  const matX = `${COLLAGE.mat * 100}%`;
  const matY = `${(COLLAGE.mat * 100) / COLLAGE.aspect}%`;
  return (
    <button
      type="button"
      data-frame={n}
      data-collage-index={order}
      aria-label={`Frame ${n}: ${caption}, ${month}. Open viewer`}
      onClick={() => onOpen(index)}
      onPointerEnter={(e) => e.pointerType !== "touch" && onHover(order)}
      onPointerLeave={() => onHover(null)}
      style={{ width: 1, height: 1, opacity: 0 }}
      className={`pointer-events-auto absolute left-0 top-0 block cursor-pointer will-change-transform ${
        live ? "" : "border border-rule bg-ivory hover:outline-[1.5px] hover:outline-electric"
      }`}
    >
      <span data-photo="" className="absolute overflow-hidden" style={{ inset: `${matY} ${matX}` }}>
        {!live && <Image src={src} alt="" fill sizes="(min-width: 768px) 30vw, 70vw" draggable={false} className="object-cover" />}
      </span>
    </button>
  );
}
