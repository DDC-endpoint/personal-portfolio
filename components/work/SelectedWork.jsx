"use client";
import { lazy, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import ArcDeck from "./ArcDeck";
import BrowserFrame from "../projects/BrowserFrame";
import EndCard from "../projects/EndCard";
import Reveal from "../Reveal";
import SceneView from "../three/SceneView";
import { useTier } from "../three/TierProvider";
import WipeLines from "../WipeLines";
import { DecodeLabel } from "../Scramble";
import { ARC, centreIndex, dwell, progressForRotation, rotationForProgress } from "@/lib/arc";
import { getLenis, onLenis } from "@/lib/lenis";
import { END_CARD, homeStrip } from "@/lib/projects";
import { useReducedMotion } from "@/lib/useReducedMotion";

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
//           layout, so the page never re-flows under a reader.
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
// - Click (or tap) on a 3D card: onCardActivate(slug, screenRect), with the
//   card's rectangle on screen. Task 25's zoom starts from there; for now it
//   follows the card's own link.
// - The scene reports the hovered card as data-arc-hover="<slug>" and the
//   end of its fan-out as data-arc-arrived on #work.

const CARDS = [
  ...homeStrip().map((p) => ({
    slug: p.slug,
    href: `/work/${p.slug}`,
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

// Each mode's classes for the parts that change shape.
const LAYOUT = {
  static: {
    track: "relative mt-12 md:mt-16",
    frame: "relative",
    stage: "relative",
    scene: "",
    list: "flex snap-x snap-mandatory gap-6 overflow-x-auto px-6 pb-6 md:px-10",
    item: "w-[min(78vw,420px)] flex-none snap-center",
    foot: "hidden",
  },
  arc: {
    track: "relative mt-16 h-[calc(100svh+var(--arc-pin))] md:mt-24",
    frame: "sticky top-0 z-[35] h-svh overflow-clip",
    stage: "absolute inset-0",
    scene: "h-full w-full",
    list: "absolute inset-0 flex items-center gap-[4vw]",
    item: "w-[min(36vw,600px)] flex-none transition-opacity duration-500 [&:not([data-near])]:opacity-40",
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
  // Shared with the scene (ArcScene.jsx's header says who writes what).
  const shelf = useRef({ mode: "static", target: 0, focus: null, pointer: null, invalidate: null, pick: null, rectOf: null, onHover: null, onArrived: null });
  const tier = useTier();
  const reduced = useReducedMotion();
  const [wide, setWide] = useState(null);
  // The tier the layout follows: the first "full" or "lite" decided.
  const [layoutTier, setLayoutTier] = useState(null);
  const [centre, setCentre] = useState(0);
  const centreRef = useRef(0);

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
      if (stageRef.current) stageRef.current.style.cursor = slug ? "pointer" : "";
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
        if (lenis) lenis.scrollTo(y, { immediate: true });
        else window.scrollTo({ top: y, behavior: "instant" });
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

  // Task 25 (the zoom into the case study) takes over here, from the card's
  // rectangle on screen. For now: the card's own link, so the click takes
  // the same path as any link (the curtain, or Lenis for #contact).
  const onCardActivate = useCallback((slug, screenRect) => {
    void screenRect;
    listRef.current?.querySelector(`[data-arc-card="${slug}"]`)?.click();
  }, []);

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
      data-chapter="navy"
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
          <ArcDeck enabled={mode === "deck"} count={COUNT} pitch={pitch} onPosition={place} api={deckApi} className={L.stage}>
            <div ref={stageRef} className="h-full w-full" onPointerMove={onPointerMove} onPointerLeave={onPointerLeave} onClick={onStageClick}>
              <SceneView
                className={L.scene}
                label={SCENE_LABEL}
                fallback={
                  <ol
                    ref={listRef}
                    data-arc-list=""
                    aria-label="Selected work"
                    onFocus={onFocus}
                    onBlur={onBlur}
                    onKeyDown={onKeyDown}
                    className={L.list}
                  >
                    {CARDS.map((card, i) => (
                      <li key={card.slug} className={L.item}>
                        {card.end ? (
                          <EndCard
                            data-arc-card={card.slug}
                            data-arc-index={i}
                            aria-label={`${END_CARD.line} ${END_CARD.cta}`}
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
            </div>
          </ArcDeck>

          <div className={L.foot}>
            <div data-arc-label="" className="min-w-0 max-w-[min(40rem,70vw)]">
              <WipeLines key={`t${centre}`} as="p" className="font-display text-3xl leading-none tracking-tight text-ink md:text-5xl">
                {c.title}
              </WipeLines>
              <WipeLines key={`m${centre}`} as="p" delay={0.08} className="mt-3 font-mono text-[11px] uppercase tracking-[0.2em] text-ink-soft">
                {meta}
              </WipeLines>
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

// One project's DOM card: its window and screenshot, and (in the plain row
// only; the arc and deck have the label) its caption. The link to its case
// study.
function ArcCard({ card, index, caption }) {
  return (
    <a
      href={card.href}
      data-arc-card={card.slug}
      data-arc-index={index}
      aria-label={`${card.title}, ${card.year}: case study`}
      className="group block rounded-md outline-offset-4 focus-visible:outline-2 focus-visible:outline-electric"
    >
      <BrowserFrame domain={card.domain}>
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
      </BrowserFrame>
      {caption && (
        <span className="mt-3 block font-mono text-[11px] uppercase tracking-[0.2em] text-ink">{`${card.n} — ${card.title} — ${card.year}`}</span>
      )}
    </a>
  );
}
