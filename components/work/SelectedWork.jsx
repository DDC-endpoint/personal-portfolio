"use client";
import { lazy, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { useRouter } from "next/navigation";
import ArcDeck from "./ArcDeck";
import BrowserFrame from "../projects/BrowserFrame";
import EndCard from "../projects/EndCard";
import UpcomingBuild from "../portfolio/UpcomingBuild";
import Reveal from "../Reveal";
import SceneView from "../three/SceneView";
import { useLayoutTier, useTier } from "../three/TierProvider";
import WipeLines from "../WipeLines";
import { DecodeLabel } from "../Scramble";
import { ARC, centreIndex, dwell, progressForRotation, rotationForProgress } from "@/lib/arc";
import { getLenis, onLenis } from "@/lib/lenis";
import { END_CARD, homeStrip, isLive } from "@/lib/projects";
import { arcAvif } from "@/lib/shots";
import { useReducedMotion } from "@/lib/useReducedMotion";
import { ZOOM_TYPE, forgetArc, recallArc, rememberArc } from "@/lib/zoom";
import { ZoomShot } from "../transition/ZoomLink";
import { afterViewTransition, canZoom, getNav, useArmed } from "../transition/zoomState";

// The arc's scene is 3D code: its chunk loads only once the stage is ready
// (SceneView renders it then). React.lazy, so it suspends into SceneView's
// own boundary and the DOM cards stay until it draws.
const ArcScene = lazy(() => import("./ArcScene"));

// § 02 Selected Work (docs/v5/design.md § 6.3): Damian's five and the end
// card on a 3D arc shelf.
//
// Modes (data-arc-mode on #work):
//   static  the server HTML, and until the device tier is known: the list
//           (ol[data-arc-list]) is a plain row of DOM cards, scrolling
//           sideways. This is what no-JS visitors and crawlers get.
//   still   reduced motion, or no WebGL (tier "none"): the same row, still.
//   arc     desktop (md and up) on a device that started on the "full" tier:
//           the section pins for COUNT × ARC.pinVhPerCard of scroll (a tall
//           track with a sticky frame; Lenis stays the scroll, nothing is
//           hijacked) and the scroll turns the arc (rotationForProgress).
//           The scroll's rotation is eased (lib/arc.js → dwell) so the
//           shelf lingers with a card square in the centre, which leaves the
//           centre card (centreIndex) as it was.
//           The 3D scene (ArcScene.jsx) draws the cards; until it does, or if
//           the stage is lost later, the list is a strip of DOM cards in the
//           frame that the scroll slides instead. A tier dropped after the
//           first decision (the frame probe, a lost context) keeps this
//           layout, so the page never re-flows under a reader
//           (TierProvider → useLayoutTier). The switch from "static" adds
//           the pin's height above everything below #work after load:
//           LayoutAnchor keeps the visitor's place (a #target, a reload).
//   deck    phones, or a device that started "lite": ArcDeck.jsx, a swipe deck
//           with inertia and an "01 / 06" counter. On "full" its cards are
//           the 3D scene (bent as they move); otherwise the list is the deck.
//
// - The list is the one set of links, one per card (/work/<slug>; the end
//   card goes to END_CARD.href), each tagged data-arc-card="<slug>". While
//   the scene is live it's visually hidden but focusable (globals.css → "the
//   arc shelf"), and the focused card gets the electric outline in 3D.
//   Keyboard focus turns the arc (or the deck) to its card; ArrowLeft and
//   ArrowRight move between the links.
// - The label ([data-arc-label]) names the centre card: number, title, year
//   and tags, wiped in again (WipeLines) each time the centre changes. With
//   the counter, it shows in the arc and deck modes only (the row's cards
//   carry their own captions).
// - Click (or tap) on a 3D card, or Enter on its (hidden) link while the
//   scene is live: onCardActivate(slug, screenRect), with the card's
//   rectangle on screen. The zoom into its case study (Task 25,
//   components/transition/ZoomLink.jsx) starts there: the scene's card is a
//   WebGL plane, so a DOM <img> of the same shot (the bridge,
//   [data-zoom-bridge]) is placed exactly over it and carries the shared
//   element's name, and the plane is hidden. The arc remembers the card
//   (lib/zoom.js → rememberArc) and where the centre card sits in the stage.
//   Back across that zoom (the zoom armed again for that card) mounts the
//   shelf already turned to it, with the bridge over the centre card, so the
//   page shrinks back into it; once the zoom has played and the scene has
//   drawn the card, the plane shows again and the bridge goes. Without view
//   transitions, with reduced motion, for the end card or with no scene, a
//   click follows the card's own link (the curtain).
// - The scene reports the hovered card as data-arc-hover="<slug>" and the
//   first drawn frame as data-arc-arrived on #work (no fan-out: the cards are in place).

// An upcoming project in the strip (lib/projects.js → upcoming) has no case
// study: its DOM card is UpcomingBuild's build loop in the window and isn't a
// link (nor a keyboard stop); the scene draws its card with no screenshot,
// and a click on it does nothing.
const CARDS = [
  ...homeStrip().map((p) => ({
    slug: p.slug,
    upcoming: !isLive(p),
    href: isLive(p) ? `/work/${p.slug}` : null,
    n: p.n,
    title: p.title,
    year: p.year,
    tags: p.tags,
    domain: p.domain,
    shot: p.shot,
  })),
  { slug: "end", href: END_CARD.href, n: "06", title: END_CARD.line, year: null, tags: [END_CARD.cta], end: true },
];
const COUNT = CARDS.length;
const pad = (n) => String(n).padStart(2, "0");
const WIDE = "(min-width: 768px)";
const PIN = `${COUNT * ARC.pinVhPerCard}svh`;
const SCENE_LABEL = "Selected projects as cards on a curved shelf";

// Where the centre card sat in the stage when a zoom left the shelf
// ({ slug, x, y, w, h } relative to the stage, and the viewport it was
// measured in), so Back can put the bridge there. Kept for the tab's life
// (a Back is a client-side page change, so the module stays).
let lastCentre = null;

// The viewport's width class, read on the client (the server and hydration
// see null, then the real value; a client-side page change sees it at once,
// so Back to Home renders the right layout in its first commit).
const subscribeWide = (fn) => {
  const mq = window.matchMedia(WIDE);
  mq.addEventListener("change", fn);
  return () => mq.removeEventListener("change", fn);
};
const wideNow = () => window.matchMedia(WIDE).matches;
const wideServer = () => null;

// Each mode's classes for the parts that change shape.
const LAYOUT = {
  static: {
    track: "relative mt-12 md:mt-16",
    frame: "relative",
    stage: "relative",
    scene: "",
    list: "flex snap-x snap-mandatory gap-6 overflow-x-auto px-6 pb-6 md:px-10",
    item: "w-[min(78vw,420px)] flex-none snap-center md:w-[30.4vw]",
    foot: "hidden",
  },
  arc: {
    track: "relative mt-16 h-[calc(100svh+var(--arc-pin))] md:mt-24",
    frame: "sticky top-0 z-[35] h-svh overflow-clip",
    stage: "absolute inset-0",
    scene: "h-full w-full",
    list: "absolute inset-0 flex items-center gap-[1.4vw]",
    item: "w-[30.4vw] flex-none transition-opacity duration-500 [&:not([data-near])]:opacity-40",
    foot: "pointer-events-none absolute inset-x-6 bottom-28 flex items-end justify-between gap-8 md:inset-x-10",
  },
  deck: {
    track: "relative mt-12 md:mt-16",
    frame: "relative z-[35]",
    stage: "relative h-[calc(min(76vw,640px)*0.625+76px)] overflow-clip",
    scene: "h-full w-full",
    list: "relative flex items-start gap-[4vw]",
    item: "w-[min(76vw,640px)] flex-none transition-opacity duration-500 [&:not([data-near])]:opacity-50",
    foot: "mt-6 flex items-end justify-between gap-6 px-6 md:px-10",
  },
};
LAYOUT.still = LAYOUT.static;

export default function SelectedWork() {
  const sectionRef = useRef(null);
  const trackRef = useRef(null);
  const frameRef = useRef(null);
  const stageRef = useRef(null);
  const listRef = useRef(null);
  const deckApi = useRef(null);
  const router = useRouter();
  // Back across a zoom from one of these cards: the card it came from (and,
  // if the viewport is the one it left, the bridge's place over the centre
  // card). Decided once, in the first render (hydration never has a zoom
  // armed).
  const armed = useArmed();
  const [back] = useState(() => {
    const i = armed && recallArc() === armed ? CARDS.findIndex((c) => c.slug === armed) : -1;
    if (i < 0) return null;
    const at = lastCentre?.slug === armed && lastCentre.vw === window.innerWidth && lastCentre.vh === window.innerHeight ? lastCentre : null;
    return { i, slug: armed, rect: at && { x: at.x, y: at.y, w: at.w, h: at.h } };
  });
  // The zoom's DOM bridge: { slug, x, y, w, h } in the stage, or null.
  const [bridge, setBridge] = useState(() => (back?.rect ? { slug: back.slug, ...back.rect } : null));
  // Shared with the scene (ArcScene.jsx's header says who writes what).
  const shelf = useRef({
    mode: "static",
    target: back?.i ?? 0,
    focus: null,
    pointer: null,
    hidden: back?.rect ? back.i : null,
    invalidate: null,
    pick: null,
    rectOf: null,
    centreRect: null,
    drawn: null,
    onHover: null,
    onArrived: null,
  });
  const tier = useTier();
  const reduced = useReducedMotion();
  const wide = useSyncExternalStore(subscribeWide, wideNow, wideServer);
  // The tier the layout follows: the first "full" or "lite" decided.
  const layoutTier = useLayoutTier();
  const [centre, setCentre] = useState(back?.i ?? 0);
  const centreRef = useRef(back?.i ?? 0);

  const mode =
    reduced || tier === "none" ? "still" : tier === "pending" || wide === null || layoutTier === null ? "static" : wide && layoutTier === "full" ? "arc" : "deck";
  const L = LAYOUT[mode];
  const modeRef = useRef(mode);
  useLayoutEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  // The DOM strip (arc mode before the scene draws, the deck on "lite"):
  // slides the list so card `rot` is in the middle. While the scene is live
  // the list is hidden and globals.css overrides the transform.
  const placeList = useCallback((rot) => {
    const ol = listRef.current;
    if (!ol) return;
    const m = modeRef.current;
    const items = ol.children;
    if (ol.closest('[data-scene="live"]')) return; // hidden: the scene draws the cards
    if ((m !== "arc" && m !== "deck") || items.length < 2) {
      ol.style.transform = "";
      for (const li of items) delete li.dataset.near;
      return;
    }
    const pitch = items[1].offsetLeft - items[0].offsetLeft;
    const x = ol.clientWidth / 2 - (items[0].offsetLeft + rot * pitch + items[0].offsetWidth / 2);
    ol.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0)`;
    for (let i = 0; i < items.length; i++) {
      if (Math.abs(i - rot) < 0.5) items[i].dataset.near = "";
      else delete items[i].dataset.near;
    }
  }, []);

  // Turns the shelf to `rot` (cards, fractional): the scene's target, the
  // centre card (the label and counter), and the DOM strip.
  const place = useCallback(
    (rot) => {
      const s = shelf.current;
      s.target = rot;
      s.invalidate?.();
      const i = centreIndex(rot, COUNT);
      if (i !== centreRef.current) {
        centreRef.current = i;
        setCentre(i);
      }
      placeList(rot);
    },
    [placeList]
  );

  useEffect(() => {
    shelf.current.mode = mode;
    shelf.current.invalidate?.();
    if (mode === "static" || mode === "still") place(0);
  }, [mode, place]);

  // Back across a zoom, on the arc: the page is put where the card sits in
  // the centre of the pinned track, in the commit that brings Home in, so
  // the zoom's new snapshot already has the shelf turned to it (this runs
  // after the layout's ZoomLanding, which put the page where it was left).
  useLayoutEffect(() => {
    if (!back || modeRef.current !== "arc") return;
    const t = trackRef.current;
    const f = frameRef.current;
    if (!t || !f) return;
    const top = t.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: Math.round(top + (back.i / (COUNT - 1)) * (t.offsetHeight - f.offsetHeight)), behavior: "instant" });
    // Once, on the mount that came back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Then, once the zoom has played and the scene has drawn the card with its
  // screenshot (or after a while, or at once if the visitor scrolls), the
  // plane shows again and the bridge goes, two frames later.
  useEffect(() => {
    if (!back) return;
    forgetArc();
    const s = shelf.current;
    let raf = 0;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      off();
      cancelAnimationFrame(raf);
      s.hidden = null;
      s.invalidate?.();
      raf = requestAnimationFrame(() => (raf = requestAnimationFrame(() => setBridge(null))));
    };
    const until = performance.now() + 2500;
    const wait = () => {
      if (s.drawn?.(back.i) || performance.now() > until) return finish();
      raf = requestAnimationFrame(wait);
    };
    const stop = afterViewTransition(() => {
      raf = requestAnimationFrame(wait);
    });
    const events = ["wheel", "touchmove", "keydown"];
    const off = () => {
      for (const t of events) window.removeEventListener(t, finish);
    };
    for (const t of events) window.addEventListener(t, finish, { passive: true });
    return () => {
      stop();
      off();
      cancelAnimationFrame(raf);
    };
    // Once, on the mount that came back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The scene going live hides the strip; the scene going (a lost stage)
  // shows it again, slid to where the shelf is.
  useEffect(() => {
    const mo = new MutationObserver(() => placeList(shelf.current.target));
    mo.observe(stageRef.current, { subtree: true, attributes: true, attributeFilter: ["data-scene"] });
    return () => mo.disconnect();
  }, [placeList]);

  // The scene's reports, written straight to the DOM.
  useEffect(() => {
    const s = shelf.current;
    const section = sectionRef.current;
    s.onHover = (i) => {
      const slug = i === null || i === undefined ? null : CARDS[i]?.slug;
      if (slug) section.dataset.arcHover = slug;
      else delete section.dataset.arcHover;
      if (stageRef.current) stageRef.current.style.cursor = slug && !CARDS[i].upcoming ? "pointer" : "";
    };
    s.onArrived = () => {
      section.dataset.arcArrived = "";
    };
    return () => {
      s.onHover = null;
      s.onArrived = null;
    };
  }, []);

  // Arc mode: the pinned track's progress turns the arc. Lenis's scroll
  // event when the page has Lenis (it reports native scrolls too; the Stage
  // redraws on the same event), else a passive native listener; and again on
  // a resize, which moves the track under a resting scroll.
  //
  // The rotation is the shelf's own state, not the scroll's: when the track's
  // geometry changes mid-pin (a height change, content above reflowing), the
  // same scrollY would map to a different card, so the page is scrolled
  // instantly back to where the last rotation belongs (the inverse of the
  // mapping, as turnTo does).
  useEffect(() => {
    if (mode !== "arc") return;
    const last = { key: "", rot: null };
    const EPS = 1e-3;
    const read = () => {
      const t = trackRef.current;
      const f = frameRef.current;
      if (!t || !f) return;
      let r = t.getBoundingClientRect();
      const fh = f.offsetHeight;
      let span = r.height - fh;
      const key = `${Math.round(r.top + window.scrollY)}|${Math.round(r.height)}|${fh}`;
      const restore = last.key && key !== last.key && last.rot !== null && last.rot > EPS && last.rot < COUNT - 1 - EPS && span > 0;
      // Record the geometry before the restore: the scroll it fires (Lenis's
      // immediate scrollTo is synchronous) re-enters read() and must see it as seen.
      last.key = key;
      if (restore) {
        const y = Math.round(r.top + window.scrollY + progressForRotation(last.rot, COUNT) * span);
        const lenis = getLenis();
        if (lenis) {
          // Its own measure of the page may not have caught up with the
          // resize yet, and it clamps to it (as the Lens's viewfinder).
          lenis.resize();
          lenis.scrollTo(y, { immediate: true });
        } else window.scrollTo({ top: y, behavior: "instant" });
        r = t.getBoundingClientRect();
        span = r.height - fh;
      }
      const rot = dwell(rotationForProgress(span > 0 ? -r.top / span : 0, COUNT));
      if (rot === last.rot) return; // far from #work, nothing moves
      last.rot = rot;
      place(rot);
    };
    let off = null;
    const follow = (lenis) => {
      off?.();
      if (lenis) off = lenis.on("scroll", read);
      else {
        window.addEventListener("scroll", read, { passive: true });
        off = () => window.removeEventListener("scroll", read);
      }
    };
    follow(getLenis());
    const offLenis = onLenis(follow);
    const ro = new ResizeObserver(read);
    ro.observe(trackRef.current);
    window.addEventListener("resize", read);
    read();
    return () => {
      off?.();
      offLenis();
      ro.disconnect();
      window.removeEventListener("resize", read);
    };
  }, [mode, place]);

  // Deck mode: a resize re-slides the DOM deck at the same card.
  useEffect(() => {
    if (mode !== "deck") return;
    place(deckApi.current?.position() ?? 0);
    const onResize = () => placeList(shelf.current.target);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [mode, place, placeList]);

  const pitch = useCallback(() => {
    const items = listRef.current?.children;
    return items && items.length > 1 ? items[1].offsetLeft - items[0].offsetLeft : 0;
  }, []);

  // Brings card i to the centre: the arc scrolls the page to its place on
  // the track; the deck slides to it.
  const turnTo = useCallback((i) => {
    if (modeRef.current === "deck") return deckApi.current?.goTo(i);
    if (modeRef.current !== "arc") return;
    const t = trackRef.current;
    if (!t) return;
    const top = t.getBoundingClientRect().top + window.scrollY;
    const y = Math.round(top + (i / (COUNT - 1)) * (t.offsetHeight - (frameRef.current?.offsetHeight ?? window.innerHeight)));
    const lenis = getLenis();
    if (lenis) lenis.scrollTo(y, { duration: 0.9 });
    else window.scrollTo({ top: y, behavior: "instant" });
  }, []);

  // Keyboard focus (not a pointer's) turns the shelf to the focused card and
  // outlines it in 3D.
  const onFocus = (e) => {
    const a = e.target.closest?.("[data-arc-index]");
    if (!a) return;
    const i = Number(a.dataset.arcIndex);
    shelf.current.focus = i;
    shelf.current.invalidate?.();
    if (a.matches(":focus-visible")) turnTo(i);
  };
  const onBlur = (e) => {
    if (listRef.current?.contains(e.relatedTarget)) return;
    shelf.current.focus = null;
    shelf.current.invalidate?.();
  };
  const onKeyDown = (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const a = e.target.closest?.("[data-arc-index]");
    if (!a) return;
    const links = [...listRef.current.querySelectorAll("[data-arc-index]")];
    const next = links[links.indexOf(a) + (e.key === "ArrowRight" ? 1 : -1)];
    if (!next) return;
    e.preventDefault();
    next.focus({ preventScroll: true });
  };

  // A card's activation: the zoom into its case study from the card's
  // rectangle on screen (the header says how). Anything that can't zoom
  // follows the card's own link, the same path as any link (the curtain, or
  // Lenis for an in-page target).
  const onCardActivate = useCallback(
    (slug, screenRect) => {
      const i = CARDS.findIndex((c) => c.slug === slug);
      const card = CARDS[i];
      if (card?.upcoming) return; // nothing to open
      const nav = getNav();
      const stage = stageRef.current;
      if (!card || card.end || !screenRect || !nav || !stage || !canZoom()) {
        listRef.current?.querySelector(`[data-arc-card="${slug}"]`)?.click();
        return;
      }
      const box = stage.getBoundingClientRect();
      const rel = (r) => ({ x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height });
      const s = shelf.current;
      const centred = s.centreRect?.();
      flushSync(() => setBridge({ slug, ...rel(screenRect) }));
      if (!nav.zoom(card.href, slug)) {
        setBridge(null);
        return;
      }
      s.hidden = i;
      s.invalidate?.();
      rememberArc(slug);
      lastCentre = centred ? { slug, ...rel(centred), vw: window.innerWidth, vh: window.innerHeight } : null;
      router.push(card.href, { transitionTypes: [ZOOM_TYPE] });
    },
    [router]
  );
  // Enter on a card's link while the scene is live (the list is hidden then):
  // the same activation, from where the scene drew the card.
  const onListClick = (e) => {
    const a = e.target.closest?.("[data-arc-index]");
    if (!a || !live() || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const i = Number(a.dataset.arcIndex);
    if (CARDS[i]?.end) return;
    e.preventDefault();
    onCardActivate(CARDS[i].slug, shelf.current.rectOf?.(i) ?? null);
  };

  const live = () => Boolean(stageRef.current?.querySelector('[data-scene="live"]'));
  // The pointer over the 3D cards (not touch): the scene picks the card.
  // It redraws only when the card under it changes (the scene re-picks the
  // resting pointer on every frame it draws anyway).
  const hovered = useRef(null);
  const onPointerMove = (e) => {
    if (e.pointerType === "touch") return;
    const s = shelf.current;
    s.pointer = { x: e.clientX, y: e.clientY };
    const i = s.pick?.(e.clientX, e.clientY) ?? null;
    if (i === hovered.current) return;
    hovered.current = i;
    s.invalidate?.();
  };
  const onPointerLeave = () => {
    shelf.current.pointer = null;
    hovered.current = null;
    shelf.current.invalidate?.();
  };
  const onStageClick = (e) => {
    if (e.defaultPrevented || e.target.closest?.("a") || !live()) return;
    const s = shelf.current;
    const i = s.pick?.(e.clientX, e.clientY);
    if (i === null || i === undefined) return;
    onCardActivate(CARDS[i].slug, s.rectOf?.(i) ?? null);
  };

  const c = CARDS[centre];
  const meta = [c.n, c.year, ...c.tags].filter(Boolean).join(" · ");

  return (
    <section
      ref={sectionRef}
      id="work"
      data-arc=""
      data-arc-mode={mode}
      style={{ "--arc-pin": PIN }}
      className={`relative border-t border-rule ${mode === "arc" ? "" : "pb-24 md:pb-32"}`}
    >
      <div className="grid grid-cols-12 gap-6 px-6 pt-32 md:px-10 md:pt-44">
        <div className="col-span-12 md:col-span-3">
          <DecodeLabel className="section-label">§ 02 — Selected Work</DecodeLabel>
        </div>
        <div className="col-span-12 md:col-span-9 md:col-start-4">
          <WipeLines as="h2" className="font-display text-5xl leading-[0.95] tracking-tight text-ink md:text-7xl">
            A small but <span className="italic text-electric">growing</span> shelf.
          </WipeLines>
          <Reveal delay={0.1}>
            <div className="mt-6 flex flex-wrap items-baseline gap-x-7 gap-y-3">
              <p className="max-w-xl text-base text-ink-soft md:text-lg">
                Five favourites from a growing shelf. The rest, and what&rsquo;s on the way, is on the portfolio page.
              </p>
              <a
                href="/portfolio"
                data-hover
                className="group inline-flex items-center gap-2 whitespace-nowrap font-mono text-[11px] uppercase tracking-[0.2em] text-electric link-line"
              >
                All work
                <span className="transition-transform duration-500 group-hover:translate-x-1">→</span>
              </a>
            </div>
          </Reveal>
        </div>
      </div>

      <div ref={trackRef} data-arc-track="" className={L.track}>
        <div ref={frameRef} data-arc-frame="" className={L.frame}>
          <ArcDeck enabled={mode === "deck"} count={COUNT} pitch={pitch} onPosition={place} api={deckApi} start={back?.i ?? 0} className={L.stage}>
            <div ref={stageRef} className="relative h-full w-full" onPointerMove={onPointerMove} onPointerLeave={onPointerLeave} onClick={onStageClick}>
              <SceneView
                className={L.scene}
                label={SCENE_LABEL}
                fallback={
                  <ol
                    ref={listRef}
                    data-arc-list=""
                    data-returning={back && bridge ? "" : undefined}
                    aria-label="Selected work"
                    onFocus={onFocus}
                    onBlur={onBlur}
                    onKeyDown={onKeyDown}
                    onClick={onListClick}
                    className={L.list}
                  >
                    {CARDS.map((card, i) => (
                      <li key={card.slug} className={L.item}>
                        {card.end ? (
                          <EndCard
                            data-arc-card={card.slug}
                            data-arc-index={i}
                            aria-label={`${END_CARD.line} ${END_CARD.cta}`}
                            fill
                            className="rounded-md outline-offset-4 focus-visible:outline-2 focus-visible:outline-electric"
                          />
                        ) : (
                          <ArcCard card={card} index={i} caption={mode === "static" || mode === "still"} />
                        )}
                      </li>
                    ))}
                  </ol>
                }
              >
                <ArcScene shelf={shelf} boxRef={stageRef} sectionRef={sectionRef} cards={CARDS} />
              </SceneView>
              {bridge && (
                <ZoomShot slug={bridge.slug}>
                  <picture
                    className="pointer-events-none absolute z-[1] block"
                    style={{ left: bridge.x, top: bridge.y, width: bridge.w, height: bridge.h }}
                  >
                    <ArcSource shot={CARDS.find((c) => c.slug === bridge.slug)?.shot} />
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      data-zoom-bridge={bridge.slug}
                      src={CARDS.find((c) => c.slug === bridge.slug)?.shot}
                      alt=""
                      aria-hidden="true"
                      draggable={false}
                      className="h-full w-full object-cover object-top"
                    />
                  </picture>
                </ZoomShot>
              )}
            </div>
          </ArcDeck>

          <div className={L.foot}>
            <div data-arc-label="" className="min-w-0 max-w-[min(40rem,70vw)]">
              <WipeLines key={`t${centre}`} as="p" className="font-display text-3xl leading-none tracking-tight text-ink md:text-5xl">
                {c.title}
              </WipeLines>
              <DecodeLabel key={`m${centre}`} as="p" className="mt-3 font-mono text-[11px] uppercase tracking-[0.2em] text-ink-soft">
                {meta}
              </DecodeLabel>
            </div>
            <p data-arc-counter="" data-nosnippet="" aria-hidden="true" className="shrink-0 font-mono text-[11px] tracking-[0.2em] text-ink-faint">
              {`${pad(centre + 1)} / ${pad(COUNT)}`}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

// The AVIF <source> of a card's <picture> where the shot has one at full
// width (lib/shots.js arcAvif): the file the arc's textures load too.
function ArcSource({ shot }) {
  const avif = arcAvif(shot);
  return avif ? <source type="image/avif" srcSet={avif} /> : null;
}

// One project's DOM card: its window and screenshot, and (in the plain row
// only; the arc and deck have the label) its caption. The link to its case
// study.
function ArcCard({ card, index, caption }) {
  const label = caption && (
    <span className="mt-3 block font-mono text-[11px] uppercase tracking-[0.2em] text-ink">{`${card.n} — ${card.title} — ${card.year}`}</span>
  );
  if (card.upcoming) {
    return (
      <div data-arc-card={card.slug} data-upcoming="" className="block rounded-md">
        <BrowserFrame domain={card.domain} fill>
          <UpcomingBuild year={card.year} />
        </BrowserFrame>
        {label}
      </div>
    );
  }
  return (
    <a
      href={card.href}
      data-arc-card={card.slug}
      data-arc-index={index}
      aria-label={`${card.title}, ${card.year}: case study`}
      className="group block rounded-md outline-offset-4 focus-visible:outline-2 focus-visible:outline-electric"
    >
      <BrowserFrame domain={card.domain} fill>
        <picture className="contents">
          <ArcSource shot={card.shot} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={card.shot}
            alt={`${card.title} website, home page`}
            width={1440}
            height={900}
            loading="lazy"
            decoding="async"
            draggable={false}
            className="absolute inset-0 h-full w-full object-cover object-top"
          />
        </picture>
      </BrowserFrame>
      {label}
    </a>
  );
}
