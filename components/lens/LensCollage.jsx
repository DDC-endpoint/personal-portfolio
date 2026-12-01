"use client";
import { lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import LensTile from "./LensTile";
import SceneView from "../three/SceneView";
import { FRAMES } from "@/lib/lens";
import { COLLAGE, curveLayout, focusMix, progressForFrame, projectFrame, stripOffset } from "@/lib/collage";
import { getLenis, onLenis } from "@/lib/lenis";

// The strip's scene is 3D code: its chunk loads once the stage is ready
// (SceneView renders it then), well before the section is near.
const CollageScene = lazy(() => import("./CollageScene"));

// COPY DRAFT — Damian approves (the scene's and the frames' list's names, read by screen readers)
const SCENE_LABEL = "Photographs in a row along a shallow curve";
export const LIST_LABEL = "Lens photographs";

// A tile's width in the DOM strips (the pinned flat one here and the plain
// row in components/Lens.jsx): about a quarter of a desktop screen, two
// thirds of a phone's, and never so tall that it and its caption overflow
// the pinned frame.
export const TILE_W = "w-[min(64vw,calc(58svh*0.75))] md:w-[min(26vw,calc(58svh*0.75))]";

const COUNT = FRAMES.length;
const PIN = `${(COUNT - 1) * COLLAGE.pinVhPerStep}svh`;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
// On the curve, a caption shows fully while its frame is within CAPTION_FULL
// of the centre (along the strip: the centre frame and its neighbours) and is
// gone by CAPTION_FROM.
const CAPTION_FULL = 1.3;
const CAPTION_FROM = 2.2;
// A caption is gone by the time another frame is within this many px of it.
const CAPTION_CLEAR = 12;
// The flat frames (before the scene draws, or after it's lost) fade toward the edges.
const FLAT_FADE = 0.4;
// Keyboard focus slides the strip to a frame further than this from the centre.
const FOCUS_SLACK = 0.25 * COLLAGE.pitch;

// The pinned strip (revisions R7): a tall track with a sticky frame, the
// scroll through it sliding the photos sideways, from the first one centred
// to the last (lib/collage.js → stripOffset). `curve` (desktop on the "full"
// tier): the 3D scene draws them on a shallow curve, with the frames' buttons
// and captions as DOM over it. Otherwise (phones, "lite"): the same idea
// flat, a row of DOM tiles slid by the scroll. `restoring` is true while the
// Lens hands focus back after the Viewer: that focus never moves the page.
export default function LensCollage({ curve, sectionRef, onOpen, restoring }) {
  const layout = useMemo(() => curveLayout(FRAMES, 0), []);
  const trackRef = useRef(null);
  const frameRef = useRef(null);
  const listRef = useRef(null);
  const capsRef = useRef(null);
  const capSizes = useRef([]);
  // Read on mount and resize only: the frame's size, and the flat row's
  // first tile centre and pitch, in px.
  const view = useRef({ width: 0, height: 0 });
  const rowGeo = useRef({ first: 0, pitch: 0 });
  const progressRef = useRef(0);
  // The track's geometry and the progress last read (the scroll effect's).
  const lastRef = useRef({ key: "", p: null });
  // Shared with the scene (CollageScene.jsx's header says who writes what).
  const collage = useRef({ offset: 0, hover: null, focus: null, invalidate: null, photoFailed: null });
  const [live, setLive] = useState(false);
  // The flat strip's photos load once the track is within two screens.
  const [near, setNear] = useState(false);
  // Frames (by number) whose photo the scene couldn't load: they show their DOM photo.
  const [failed, setFailed] = useState([]);
  useEffect(() => {
    const c = collage.current;
    c.photoFailed = (n) => setFailed((f) => (f.includes(n) ? f : [...f, n]));
    return () => {
      c.photoFailed = null;
    };
  }, []);

  // The curve: every frame's button and caption at its projection.
  const placeCurve = useCallback(
    (offset) => {
      const buttons = listRef.current?.children;
      const caps = capsRef.current?.children;
      if (!buttons || !caps) return;
      collage.current.offset = offset;
      const box = view.current;
      const frames = curveLayout(FRAMES, offset);
      const rects = frames.map((fr) => projectFrame(fr, box));
      frames.forEach((fr, i) => {
        const r = rects[i];
        const btn = buttons[i]?.firstElementChild;
        const photo = btn?.firstElementChild;
        const cap = caps[i];
        if (!btn || !photo || !cap) return;
        if (r.visible) {
          btn.style.transform = `translate3d(${r.left.toFixed(1)}px, ${r.top.toFixed(1)}px, 0)`;
          btn.style.width = `${r.width.toFixed(1)}px`;
          btn.style.height = `${r.height.toFixed(1)}px`;
          // A frame turning away from the camera fades out (r.fade); past
          // half faded it no longer takes the pointer.
          btn.style.opacity = String(r.fade * (1 - FLAT_FADE * focusMix(fr.s)));
          btn.style.pointerEvents = r.fade > 0.5 ? "" : "none";
          photo.setAttribute("data-photo", "");
          // The caption sits under its frame's bottom-left corner and goes
          // with it; it's never clamped away from it, onto another photo. It
          // fades as its frame moves out from the centre, as the frame
          // leaves the screen (gone below half its width visible), when the
          // screen would cut the text, and where its box meets another frame.
          const cw = capSizes.current[i]?.w ?? 0;
          const ch = capSizes.current[i]?.h ?? 0;
          const x = Math.max(r.left, 12);
          const y = r.top + r.height + 10;
          const shown = (Math.min(box.width, r.left + r.width) - Math.max(0, r.left)) / r.width;
          const capShown = cw > 0 ? (Math.min(box.width, x + cw) - x) / cw : 1;
          let k = r.fade * smoothstep(CAPTION_FROM, CAPTION_FULL, Math.abs(fr.s)) * smoothstep(0.5, 0.75, shown) * smoothstep(0.7, 1, capShown);
          for (let j = 0; j < rects.length && k > 0; j++) {
            const n = rects[j];
            if (j === i || !n.visible) continue;
            const ox = Math.min(x + cw, n.left + n.width) - Math.max(x, n.left);
            const oy = Math.min(y + ch, n.top + n.height) - Math.max(y, n.top);
            // < 0 is a gap (on the axis it is smaller on): gone as the gap closes to CAPTION_CLEAR.
            k *= 1 - smoothstep(-CAPTION_CLEAR, 0, Math.min(ox, oy));
          }
          cap.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
          cap.style.opacity = String(k);
        } else {
          // Parked in the frame's corner: still focusable (focus slides the
          // strip to it), but out of the pointer's way, and without a photo
          // window, so the Viewer fades rather than closing into it.
          btn.style.transform = "translate3d(0, 0, 0)";
          btn.style.width = "1px";
          btn.style.height = "1px";
          btn.style.opacity = "0";
          btn.style.pointerEvents = "none";
          photo.removeAttribute("data-photo");
          cap.style.opacity = "0";
        }
      });
      collage.current.invalidate?.();
    },
    []
  );

  // Flat: the row slid so the frame at the progress is in the middle.
  const placeFlat = useCallback((progress) => {
    const ul = listRef.current;
    if (!ul) return;
    const { first, pitch } = rowGeo.current;
    const x = view.current.width / 2 - (first + progress * (COUNT - 1) * pitch);
    ul.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0)`;
  }, []);

  const place = useCallback(
    (progress) => {
      progressRef.current = progress;
      if (curve) placeCurve(stripOffset(progress, COUNT));
      else placeFlat(progress);
    },
    [curve, placeCurve, placeFlat]
  );

  // Sizes read on mount and resize only, never in the scroll's writes: the
  // captions' (for keeping them clear of other frames) and the flat row's.
  const measure = useCallback(() => {
    const f = frameRef.current;
    if (f) view.current = { width: f.clientWidth, height: f.clientHeight };
    if (curve) {
      const caps = capsRef.current?.children;
      if (caps) capSizes.current = [...caps].map((c) => ({ w: c.offsetWidth, h: c.offsetHeight }));
      return;
    }
    const ul = listRef.current;
    const items = ul?.children;
    if (!items || items.length < 2) return;
    // Fractional: whole-px offsets would add up to px of drift along the row.
    const u = ul.getBoundingClientRect();
    const a = items[0].getBoundingClientRect();
    const b = items[1].getBoundingClientRect();
    rowGeo.current = { first: a.left - u.left + a.width / 2, pitch: b.left - a.left };
  }, [curve]);

  // The scene going live hides the flat photos; the scene going (a lost
  // stage) shows them again.
  useEffect(() => {
    if (!curve) return;
    const el = frameRef.current;
    const read = () => setLive(Boolean(el.querySelector('[data-scene="live"]')));
    read();
    const mo = new MutationObserver(read);
    mo.observe(el, { subtree: true, attributes: true, attributeFilter: ["data-scene"] });
    return () => mo.disconnect();
  }, [curve]);

  useEffect(() => {
    if (curve || near) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: "200% 0px 200% 0px" });
    io.observe(trackRef.current);
    return () => io.disconnect();
  }, [curve, near]);

  // The pinned track's progress slides the strip: on Lenis's scroll event
  // when the page has Lenis (it reports native scrolls too; the Stage redraws
  // on the same event), else a passive native listener; and again on a
  // resize, which moves the track and resizes the frame.
  //
  // The progress is the strip's own state, not the scroll's: when the track's
  // geometry changes mid-pin (a resize or an orientation change changes its
  // svh height), the same scrollY would map to another point of the strip, so
  // the page is scrolled instantly back to where the last progress belongs
  // (as Selected Work's arc does). That memory outlives the layout: crossing
  // between the curve and the flat strip keeps the place.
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
    // The captions' sizes change once the web fonts are in.
    let gone = false;
    document.fonts?.ready.then(() => {
      if (gone) return;
      measure();
      read(true);
    });
    return () => {
      gone = true;
      off?.();
      offLenis();
      ro.disconnect();
      window.removeEventListener("resize", onResize);
    };
  }, [place, measure]);

  // Scrolls the page so the strip is at `progress`.
  const slideTo = useCallback((progress) => {
    const t = trackRef.current;
    const f = frameRef.current;
    if (!t || !f) return;
    const top = t.getBoundingClientRect().top + window.scrollY;
    const y = Math.round(top + progress * (t.offsetHeight - f.offsetHeight));
    const lenis = getLenis();
    if (lenis) lenis.scrollTo(y, { duration: 0.9 });
    else window.scrollTo({ top: y, behavior: "instant" });
  }, []);

  // Keyboard focus outlines the frame (in 3D on the curve, the tile's own
  // trace when flat) and slides the strip to bring it to the middle. A click,
  // or focus handed back after the Viewer, never moves the page.
  const onFocus = (e) => {
    const btn = e.target.closest?.("[data-frame]");
    if (!btn) return;
    const i = FRAMES.findIndex((f) => f.n === btn.dataset.frame);
    if (i < 0) return;
    const ring = btn.matches(":focus-visible");
    if (curve) {
      collage.current.focus = ring ? i : null;
      collage.current.invalidate?.();
    }
    if (restoring.current || !ring) return;
    const at = i * COLLAGE.pitch - stripOffset(progressRef.current, COUNT);
    if (Math.abs(at) > FOCUS_SLACK) slideTo(progressForFrame(i, COUNT));
  };
  const onBlur = (e) => {
    if (!curve || listRef.current?.contains(e.relatedTarget)) return;
    collage.current.focus = null;
    collage.current.invalidate?.();
  };
  const setHover = (i) => {
    collage.current.hover = i;
    collage.current.invalidate?.();
  };

  return (
    <div ref={trackRef} data-lens-track="" style={{ "--lens-pin": PIN }} className="relative mt-16 h-[calc(100svh+var(--lens-pin))] md:mt-24">
      <div ref={frameRef} data-lens-frame="" className="sticky top-0 z-[35] h-svh overflow-clip">
        {curve ? (
          <>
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
                  className="pointer-events-none absolute inset-0 z-[1]"
                >
                  {layout.map((fr, i) => (
                    <li key={fr.n} className="absolute left-0 top-0">
                      <CurveFrame frame={FRAMES[i]} index={i} live={live && !failed.includes(fr.n)} onOpen={onOpen} onHover={setHover} />
                    </li>
                  ))}
                </ul>
              }
            >
              <CollageScene collage={collage} layout={layout} frames={FRAMES} boxRef={frameRef} sectionRef={sectionRef} />
            </SceneView>

            <div ref={capsRef} aria-hidden="true" className="pointer-events-none absolute inset-0 z-[2]">
              {FRAMES.map((f) => (
                <p
                  key={f.n}
                  data-caption={f.n}
                  style={{ opacity: 0 }}
                  className="absolute left-0 top-0 max-w-[min(15rem,calc(100%-24px))] font-mono text-[10px] uppercase leading-[1.5] tracking-[0.14em] text-ink-soft"
                >
                  <span className="block text-ink-faint">{`Frame ${f.n} · ${f.month}`}</span>
                  {f.caption}
                </p>
              ))}
            </div>
          </>
        ) : (
          <ul
            ref={listRef}
            data-lens-strip=""
            aria-label={LIST_LABEL}
            onFocus={onFocus}
            className="absolute left-0 top-1/2 flex -translate-y-1/2 items-start gap-4 will-change-transform md:gap-6"
          >
            {FRAMES.map((f, i) => (
              <li key={f.n} className={`flex-none ${TILE_W}`}>
                <LensTile frame={f} index={i} onOpen={onOpen} axis="x" eager={near} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

// One frame's button on the curve: placed over its frame by LensCollage
// (style written per scroll). While the scene is live it's transparent;
// otherwise it shows the photo, flat, in the tiles' mat and hairline.
function CurveFrame({ frame, index, live, onOpen, onHover }) {
  const { n, caption, month, src } = frame;
  const matX = `${COLLAGE.mat * 100}%`;
  const matY = `${(COLLAGE.mat * 100) / COLLAGE.aspect}%`;
  return (
    <button
      type="button"
      data-frame={n}
      data-flat={live ? undefined : ""}
      aria-label={`Frame ${n}: ${caption}, ${month}. Open viewer`}
      onClick={() => onOpen(index)}
      onPointerEnter={(e) => e.pointerType !== "touch" && onHover(index)}
      onPointerLeave={() => onHover(null)}
      style={{ width: 1, height: 1, opacity: 0 }}
      className={`pointer-events-auto absolute left-0 top-0 block cursor-pointer will-change-transform ${
        live ? "" : "border border-rule bg-ivory hover:outline-[1.5px] hover:outline-electric"
      }`}
    >
      <span data-photo="" className="absolute overflow-hidden" style={{ inset: `${matY} ${matX}` }}>
        {!live && <Image src={src} alt="" fill sizes="(min-width: 768px) 26vw, 70vw" draggable={false} className="object-cover" />}
      </span>
    </button>
  );
}
