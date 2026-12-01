"use client";
import Image from "next/image";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useDevelop } from "./useDevelop";
import { FRAMES } from "@/lib/lens";
import { VIEWFINDER, counterLabel, frameAt, pinSvh, progressForFrame } from "@/lib/viewfinder";
import { getLenis, onLenis } from "@/lib/lenis";

// § 07 Lens as a camera viewfinder (revisions round 2, Q5; replaces R7's
// strip on a curve). DOM only: no 3D scene, so it's the same on every tier
// that moves, and clearly not Selected Work's arc.
//
// A tall track with a sticky frame (the pin; Lenis stays the scroll, nothing
// is hijacked). The scroll through it is split into one share per frame
// (lib/viewfinder.js → frameAt); stepping into the next share clicks the
// shutter: the blades close, the next photo goes in behind them, they open,
// and the photo develops from its halftone print on a clock (useDevelop,
// driven). A blink still running when the scroll moves on finishes first,
// then catches up with where the scroll is. A frame that changes off the
// screen (a reload or a link landing mid-pin) goes in without a blink, and
// develops once the viewfinder is in view.
//
// What's on the page:
// - [data-viewfinder] (data-shown "NN", data-blink while the blades are
//   moving, data-focus="locked" once the photo has developed): the HUD round
//   the photo: four focus brackets at its corners, a reticle over it, the AF
//   mark and the "NN / 10" counter above, the exposure readout below.
// - One button ([data-frame="NN"], with the photo window as [data-photo], so
//   the Viewer opens from it and closes into it) that opens the Viewer on the
//   shown frame; the arrow keys step the frames (by scrolling the pin).
// - The shown frame's caption ([data-caption="NN"]), DOM text under it.

const COUNT = FRAMES.length;
const PIN = `${pinSvh(COUNT)}svh`;
// The photo: 3:4, VIEWFINDER.photoShare of the screen's height (spec § 4 caps
// it at 60%), and on phones at most 76% of the width.
const PHOTO_STYLE = { width: `min(76vw, calc(${VIEWFINDER.photoShare * 100}svh * 0.75))` };
const SIZES = "(min-width: 768px) 42vh, 76vw";
const CLOSE_EASE = "cubic-bezier(.55,0,1,.45)";
const OPEN_EASE = "cubic-bezier(0,.55,.45,1)";
// The arrow keys' steps scroll the pin there over this long (Lenis).
const STEP_S = 0.6;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// COPY DRAFT — Damian approves (the HUD's words and the button's name)
const AF = "AF";
const EXPOSURE = "EV ±0.0";
const METER = ["−2", "−1", "0", "+1", "+2"];
const label = (f) => `Frame ${f.n} of ${COUNT}: ${f.caption}, ${f.month}. Open viewer. Arrow keys step through the frames.`;

export default function Viewfinder({ onOpen, restoring }) {
  const [shown, setShown] = useState(0);
  // The other photos load once the track is within two screens, so each
  // shutter click finds its photo in the cache.
  const [near, setNear] = useState(false);
  // What the live region announces: set when the shown frame changes.
  const [said, setSaid] = useState("");
  const trackRef = useRef(null);
  const frameRef = useRef(null);
  const vfRef = useRef(null);
  const btnRef = useRef(null);
  const canvasRef = useRef(null);
  const imgRef = useRef(null);
  const shutterRef = useRef(null);
  const drive = useRef(null);
  // The shutter's state, outside React: the frame shown and the one the
  // scroll is on, the blades' phase, whether the viewfinder is in view, and
  // whether the shown frame still owes its develop.
  const ctl = useRef({ shown: 0, target: 0, aim: null, phase: "idle", visible: false, owed: true, open: false, locked: false, token: 0, raf: 0 });
  // The shutter's moves (set up by the effect below), and the progress the
  // scroll read last (kept through a resize).
  const api = useRef(null);
  const lastRef = useRef({ key: "", p: null });

  useDevelop({ rootRef: btnRef, canvasRef, imgRef, driveRef: drive });

  // The shutter.
  useEffect(() => {
    const c = ctl.current;
    let gone = false;
    const vf = vfRef.current;
    const blades = () => [...(shutterRef.current?.children ?? [])];

    const develop = () => {
      cancelAnimationFrame(c.raf);
      const token = ++c.token;
      c.locked = false;
      delete vf.dataset.focus;
      if (!c.visible) {
        c.owed = true;
        return;
      }
      c.owed = false;
      // The print first (a slow photo develops from a bare field), then the
      // photo comes through it on a clock.
      Promise.race([drive.current?.ready() ?? Promise.resolve(), wait(VIEWFINDER.printWaitMs)]).then(() => {
        if (gone || token !== c.token) return;
        const start = performance.now();
        const tick = (now) => {
          if (gone || token !== c.token) return;
          const t = clamp((now - start) / VIEWFINDER.developMs, 0, 1);
          drive.current?.set(t);
          if (t < 1) c.raf = requestAnimationFrame(tick);
          else {
            c.locked = true;
            vf.dataset.focus = "locked";
          }
        };
        c.raf = requestAnimationFrame(tick);
      });
    };

    const move = (from, to, ms, easing, done) => {
      const els = blades();
      const anims = els.map((b) => b.animate([{ transform: `scaleY(${from})` }, { transform: `scaleY(${to})` }], { duration: ms, easing, fill: "forwards" }));
      if (!anims.length) return done();
      anims[0].finished.then(
        () => {
          if (gone) return;
          for (const b of els) b.style.transform = `scaleY(${to})`;
          for (const a of anims) a.cancel();
          done();
        },
        () => {}
      );
    };

    const open = () => {
      c.phase = "opening";
      move(1, 0, VIEWFINDER.blinkOpenMs, OPEN_EASE, () => {
        c.phase = "idle";
        vf.removeAttribute("data-blink");
        if (c.target !== c.shown) want(c.target);
      });
    };

    // React has put frame c.shown in: the print restarts for it.
    const committed = () => {
      drive.current?.swap();
      if (c.open) {
        c.open = false;
        open();
      }
      develop();
    };

    const commit = (i, blinking) => {
      c.shown = i;
      c.open = blinking;
      delete vf.dataset.focus;
      vf.dataset.shown = FRAMES[i].n;
      setShown(i);
    };

    const close = () => {
      c.phase = "closing";
      vf.setAttribute("data-blink", "");
      delete vf.dataset.focus;
      move(0, 1, VIEWFINDER.blinkCloseMs, CLOSE_EASE, () => {
        // Scrolled back to the frame already in: just open again.
        if (c.target === c.shown) {
          if (c.locked) vf.dataset.focus = "locked";
          return open();
        }
        commit(c.target, true);
      });
    };

    // The scroll is on frame i.
    function want(i) {
      c.target = i;
      if (c.aim === i) c.aim = null;
      if (c.phase !== "idle" || i === c.shown) return;
      if (!c.visible) return commit(i, false);
      close();
    }

    const io = new IntersectionObserver(
      ([e]) => {
        c.visible = e.intersectionRatio >= 0.35;
        if (c.visible && c.owed) develop();
      },
      { threshold: [0, 0.35, 0.6] }
    );
    io.observe(btnRef.current);
    api.current = { want, committed };

    return () => {
      gone = true;
      c.token++;
      cancelAnimationFrame(c.raf);
      io.disconnect();
      api.current = null;
    };
  }, []);

  // After React has put the next frame in (a layout effect: before it's
  // painted, behind the closed blades).
  useLayoutEffect(() => {
    if (ctl.current.shown === shown) api.current?.committed();
  }, [shown]);

  // Announced politely (the focused button's label changes, but the caption
  // is aria-hidden). Not on the first frame.
  useEffect(() => {
    if (shown === 0 && !ctl.current.announced) return;
    ctl.current.announced = true;
    setSaid(`Frame ${FRAMES[shown].n} of ${COUNT}: ${FRAMES[shown].caption}`);
  }, [shown]);

  // A wheel or a touch interrupts an arrow key's scroll (Lenis drops it), so
  // the key's aim is stale: the next step starts from the frame the scroll is on.
  useEffect(() => {
    const drop = () => {
      ctl.current.aim = null;
    };
    window.addEventListener("wheel", drop, { passive: true });
    window.addEventListener("touchstart", drop, { passive: true });
    return () => {
      window.removeEventListener("wheel", drop);
      window.removeEventListener("touchstart", drop);
    };
  }, []);

  useEffect(() => {
    if (near) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: "200% 0px 200% 0px" });
    io.observe(trackRef.current);
    return () => io.disconnect();
  }, [near]);

  // The pin's progress picks the frame: on Lenis's scroll event when the page
  // has Lenis (it reports native scrolls too), else a passive native
  // listener; and again on a resize, which moves the track.
  //
  // The progress is the pin's own state, not the scroll's: when the track's
  // geometry changes mid-pin (a resize or an orientation change changes its
  // svh height), the same scrollY would map to another point of the pin, so
  // the page is scrolled instantly back to where the last progress belongs
  // (as Selected Work's arc does).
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
          lenis.resize();
          lenis.scrollTo(y, { immediate: true });
        } else window.scrollTo({ top: y, behavior: "instant" });
        r = t.getBoundingClientRect();
        span = r.height - fh;
      }
      const p = clamp(span > 0 ? -r.top / span : 0, 0, 1);
      if (p === last.p && !changed && !resized) return;
      last.p = p;
      api.current?.want(frameAt(p, COUNT));
    };
    // The scroll only matters near the pin: within a screen of the track
    // (with a screen of margin) each scroll step reads it; far from it none
    // does (a resize still re-reads, and coming near reads once).
    let nearPin = false;
    const onScroll = () => {
      if (nearPin) read();
    };
    const onResize = () => read(true);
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
    const ro = new ResizeObserver(onResize);
    ro.observe(trackRef.current);
    ro.observe(frameRef.current);
    ro.observe(document.body);
    window.addEventListener("resize", onResize);
    const io = new IntersectionObserver(
      ([e]) => {
        nearPin = e.isIntersecting;
        if (nearPin) read();
      },
      { rootMargin: "100% 0px 100% 0px" }
    );
    io.observe(trackRef.current);
    read(true);
    return () => {
      off?.();
      offLenis();
      io.disconnect();
      ro.disconnect();
      window.removeEventListener("resize", onResize);
    };
  }, []);

  // Scrolls the page to the middle of frame i's share of the pin.
  const slideTo = useCallback((i, immediate = false) => {
    const t = trackRef.current;
    const f = frameRef.current;
    if (!t || !f) return;
    const top = t.getBoundingClientRect().top + window.scrollY;
    const y = Math.round(top + progressForFrame(i, COUNT) * (t.offsetHeight - f.offsetHeight));
    const lenis = getLenis();
    if (lenis) lenis.scrollTo(y, immediate ? { immediate: true } : { duration: STEP_S, onComplete: () => { if (ctl.current.aim === i) ctl.current.aim = null; } });
    else window.scrollTo({ top: y, behavior: "instant" });
  }, []);

  // The arrow keys step the frames; past either end they're the page's again.
  const onKeyDown = (e) => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!d || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const c = ctl.current;
    const i = (c.aim ?? c.target) + d;
    if (i < 0 || i >= COUNT) return;
    e.preventDefault();
    c.aim = i;
    slideTo(i);
  };

  // Keyboard focus arriving from outside brings the viewfinder in to its pin
  // (on the frame it shows). A click, or focus handed back after the Viewer,
  // never moves the page.
  const onFocus = (e) => {
    if (restoring.current || !e.currentTarget.matches(":focus-visible")) return;
    const r = trackRef.current.getBoundingClientRect();
    const f = frameRef.current.getBoundingClientRect();
    if (Math.abs(f.top) > 1 || r.top > 1 || r.bottom < window.innerHeight - 1) slideTo(ctl.current.shown);
  };

  const f = FRAMES[shown];
  const hud = "font-mono text-[10px] uppercase leading-none tracking-[0.16em] text-ink-faint";

  return (
    <div
      ref={trackRef}
      data-lens-track=""
      data-count={COUNT}
      style={{ "--lens-pin": PIN }}
      className="relative mt-16 h-[calc(100svh+var(--lens-pin))] md:mt-24"
    >
      <div ref={frameRef} data-lens-frame="" className="sticky top-0 flex h-svh flex-col items-center justify-center overflow-clip px-4 pt-12 md:pt-16">
        <div ref={vfRef} data-viewfinder="" data-shown={FRAMES[0].n} className="group/vf relative border border-rule bg-paper px-3 pt-3 pb-3.5 md:px-5 md:pt-4 md:pb-5">
          {/* Above the photo: the AF mark (lit once the photo has developed) and the counter. */}
          <div aria-hidden="true" className={`flex items-center justify-between ${hud}`}>
            <span data-hud-af="" className="flex items-center gap-2">
              <i className="block size-1.5 border border-electric transition-colors duration-300 group-data-[focus=locked]/vf:bg-electric" />
              {AF}
            </span>
            <span data-hud-counter="" className="text-[11px] tabular-nums text-ink">
              {counterLabel(shown, COUNT)}
            </span>
          </div>

          <div className="relative my-3 md:my-4">
            <button
              ref={btnRef}
              type="button"
              data-frame={f.n}
              aria-label={label(f)}
              onClick={() => onOpen(ctl.current.shown)}
              onKeyDown={onKeyDown}
              onFocus={onFocus}
              style={PHOTO_STYLE}
              className="group relative block aspect-3/4 cursor-pointer overflow-hidden bg-mist"
            >
              <span data-photo="" className="absolute inset-0 overflow-hidden">
                <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 h-full w-full" />
                <Image ref={imgRef} src={f.src} alt={`${f.caption}, ${f.month}`} fill sizes={SIZES} draggable={false} className="object-cover" />
              </span>
              {/* The reticle: wide and faint while the photo develops, closing
                  in on the middle as it locks (and on hover). */}
              <svg
                data-hud-reticle=""
                aria-hidden="true"
                viewBox="0 0 40 40"
                className="pointer-events-none absolute left-1/2 top-1/2 size-[22%] -translate-x-1/2 -translate-y-1/2 scale-125 fill-none stroke-electric opacity-60 transition-[transform,opacity] duration-500 [stroke-width:1.5] [vector-effect:non-scaling-stroke] group-hover:scale-90 group-data-[focus=locked]/vf:scale-100 group-data-[focus=locked]/vf:opacity-100"
              >
                <path d="M0 10V0h10M30 0h10v10M40 30v10H30M10 40H0V30" vectorEffect="non-scaling-stroke" />
              </svg>
              {/* The shutter's two blades, meeting in the middle. */}
              <span ref={shutterRef} data-shutter="" aria-hidden="true" className="pointer-events-none absolute inset-0">
                <span style={{ transform: "scaleY(0)" }} className="absolute inset-x-0 top-0 h-1/2 origin-top bg-ink dark:bg-ivory" />
                <span style={{ transform: "scaleY(0)" }} className="absolute inset-x-0 bottom-0 h-1/2 origin-bottom bg-ink dark:bg-ivory" />
              </span>
            </button>
            {/* The focus brackets, at the photo's corners. */}
            {["-left-2 -top-2 border-l border-t", "-right-2 -top-2 border-r border-t", "-left-2 -bottom-2 border-l border-b", "-right-2 -bottom-2 border-r border-b"].map((at) => (
              <span key={at} data-hud-bracket="" aria-hidden="true" className={`pointer-events-none absolute size-4 border-ink md:size-5 ${at}`} />
            ))}
          </div>

          {/* Below it: the exposure readout, a meter on zero. */}
          <div data-hud-exposure="" aria-hidden="true" className={`flex items-center justify-between gap-3 ${hud}`}>
            <span className="flex items-center gap-1.5 md:gap-2">
              {METER.map((m, k) => (
                <span key={m} className="flex items-center gap-1.5 md:gap-2">
                  {k > 0 && <span className="text-rule">··</span>}
                  <span className={m === "0" ? "relative text-electric" : undefined}>
                    {m}
                    {m === "0" && <span className="absolute -bottom-1.5 left-1/2 block h-1 w-px -translate-x-1/2 bg-electric" />}
                  </span>
                </span>
              ))}
            </span>
            <span className="tabular-nums">{EXPOSURE}</span>
          </div>
        </div>

        {/* The shown frame's caption, as in the Viewer: the frame and month,
            then its name. */}
        <p data-caption={f.n} aria-hidden="true" className="mt-4 px-4 text-center font-mono uppercase tracking-[0.16em] md:mt-5">
          <span className="block text-[10px] text-ink-faint">{`Frame ${f.n} · ${f.month}`}</span>
          <span data-caption-title="" className="mt-1.5 block text-[12px] text-ink">
            {f.caption}
          </span>
        </p>
      </div>

      <p role="status" aria-live="polite" data-lens-status="" className="sr-only">
        {said}
      </p>

      {/* The rest of the photos, for the cache (the same sizes as the shown one). */}
      {near && (
        <div hidden aria-hidden="true">
          {FRAMES.map((x) => (
            <Image key={x.n} src={x.src} alt="" width={1600} height={2133} sizes={SIZES} loading="eager" />
          ))}
        </div>
      )}
    </div>
  );
}
