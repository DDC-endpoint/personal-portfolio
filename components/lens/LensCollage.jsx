"use client";
import { lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import NoteBody from "./NoteBody";
import SceneView from "../three/SceneView";
import { FRAMES } from "@/lib/lens";
import { COLLAGE, cameraZ, collageLayout, focusMix, progressForFrame, projectFrame } from "@/lib/collage";
import { getLenis, onLenis } from "@/lib/lenis";

// The collage's scene is 3D code: its chunk loads once the stage is ready
// (SceneView renders it then), well before the section is near.
const CollageScene = lazy(() => import("./CollageScene"));

// COPY DRAFT — Damian approves (the scene's and the frames' list's names, read by screen readers)
const SCENE_LABEL = "Photographs drifting at different depths";
const LIST_LABEL = "Lens photographs";

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
// Captions show once their frame is this near, fully from CAPTION_FULL.
const CAPTION_FROM = 6;
const CAPTION_FULL = 4.2;
// A caption is gone by the time another frame is within this many px of it.
const CAPTION_CLEAR = 12;
// The flat frames (before the scene draws, or after it's lost) fade with depth.
const FLAT_FADE = 0.4;

// The pinned collage. `restoring` is true while the Lens hands focus back
// after the Viewer: that focus never moves the page.
export default function LensCollage({ mobile, sectionRef, onOpen, restoring, nearestRef }) {
  const layout = useMemo(() => collageLayout(FRAMES, { mobile }), [mobile]);
  const trackRef = useRef(null);
  const frameRef = useRef(null);
  const listRef = useRef(null);
  const capsRef = useRef(null);
  const noteRef = useRef(null);
  const capSizes = useRef([]);
  const progressRef = useRef(0);
  // The track's geometry and the progress last read (the scroll effect's).
  const lastRef = useRef({ key: "", p: null });
  // Shared with the scene (CollageScene.jsx's header says who writes what).
  const collage = useRef({ camZ: 0, hover: null, focus: null, invalidate: null, photoFailed: null });
  const [live, setLive] = useState(false);
  // Frames (by number) whose photo the scene couldn't load: they show their DOM photo.
  const [failed, setFailed] = useState([]);
  useEffect(() => {
    const c = collage.current;
    c.photoFailed = (n) => setFailed((f) => (f.includes(n) ? f : [...f, n]));
    return () => {
      c.photoFailed = null;
    };
  }, []);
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
      const rects = layout.map((fr) => projectFrame(fr, camZ, view));
      layout.forEach((fr, i) => {
        const r = rects[i];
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
          // The caption sits under its frame's bottom-left corner and goes
          // with it (design § 6.6: at the photo's projected position); it is
          // never clamped away from it, onto another photo. It fades as the
          // frame leaves the screen (gone below half its width visible), when
          // the screen would cut the text, and where its box meets another
          // frame: a nearer one draws over it, and on a farther one it can't
          // be read.
          const cw = capSizes.current[i]?.w ?? 0;
          const ch = capSizes.current[i]?.h ?? 0;
          const x = Math.max(r.left, 12);
          const y = r.top + r.height + 10;
          const shown = (Math.min(view.width, r.left + r.width) - Math.max(0, r.left)) / r.width;
          const capShown = cw > 0 ? (Math.min(view.width, x + cw) - x) / cw : 1;
          let k = smoothstep(CAPTION_FROM, CAPTION_FULL, r.distance) * smoothstep(0.5, 0.75, shown) * smoothstep(0.7, 1, capShown);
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

  // The captions' sizes, for keeping them clear of nearer frames: read on mount and
  // resize only, never in the scroll's writes.
  const measure = useCallback(() => {
    const caps = capsRef.current?.children;
    if (caps) capSizes.current = [...caps].map((c) => ({ w: c.offsetWidth, h: c.offsetHeight }));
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

  // The frame button nearest the camera among those on screen: where focus
  // goes when the Viewer closes on one that isn't (the Lens reads it).
  useEffect(() => {
    nearestRef.current = () => {
      const view = { width: frameRef.current?.clientWidth ?? 0, height: frameRef.current?.clientHeight ?? 0 };
      const camZ = cameraZ(progressRef.current, layout);
      let best = -1;
      let bestD = Infinity;
      layout.forEach((fr, i) => {
        const r = projectFrame(fr, camZ, view);
        if (r.visible && r.distance > 0 && r.distance < bestD) {
          best = i;
          bestD = r.distance;
        }
      });
      return best < 0 ? null : (listRef.current?.children[best]?.firstElementChild ?? null);
    };
    return () => {
      nearestRef.current = null;
    };
  }, [layout, nearestRef]);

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
    // The 3D outline is the keyboard ring: a click, or focus handed back
    // after the Viewer, leaves it off.
    const ring = btn.matches(":focus-visible");
    collage.current.focus = ring ? i : null;
    collage.current.invalidate?.();
    if (restoring.current || !ring) return;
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
                    <CollageFrame frame={frame} index={index} order={i} live={live && !failed.includes(fr.n)} onOpen={onOpen} onHover={setHover} />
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
      data-flat={live ? undefined : ""}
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
