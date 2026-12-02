"use client";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { helmetState, loadHelmet } from "./helmetState";

// The hero HUD's helmet toggle (docs/v5/helmet.md): a small mono icon chip
// next to the XP bar that swaps the 3D headset for the armoured helmet and
// back (components/hero/helmet.js). A real button with aria-pressed, in the
// HUD's hairline style. It renders only while the live 3D headset exists
// (helmetState.live), so the server HTML, no-JS, reduced motion, no WebGL
// and the lite tier never show it. The glyph is our own: an
// original armoured helmet from the front, its eye slits electric while the
// helmet is on.
//
// It fades in with the HUD: if the arrival's HUD fade is still to come or
// running when it mounts, it plays in step with the XP bar's; a scene that
// goes live after the arrival shows it at once, as its headset draws on. Its 24 px box keeps the HUD's 14 px row height (the
// negative margins), so the XP bar and the lede never move.
//
// The first hover or focus fetches the helmet's chunk and asks the scene to
// build it on idle, so the first press can start at once.
export default function HelmetToggle() {
  const { on, live } = useSyncExternalStore(helmetState.subscribe, helmetState.get, helmetState.server);
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    const hero = el?.closest("[data-hero]");
    if (!live || !hero) return;
    let a = null;
    // The arrival's own fade on the XP bar (WAAPI; the CSS hold that keeps
    // it hidden before the arrival is a CSSAnimation, not this).
    const sync = () => {
      const src = hero
        .querySelector("[data-hud-xp] [data-hud-fade]")
        ?.getAnimations()
        .find((x) => !(x instanceof CSSAnimation) && x.playState !== "finished");
      if (!src) return false;
      // Backwards fill only: once its fade is done it leaves no animation
      // behind (the arrival's "done" means nothing in the hero animates).
      a = el.animate([{ opacity: 0 }, { opacity: 1 }], { ...src.effect.getTiming(), fill: "backwards" });
      a.currentTime = src.currentTime ?? 0;
      return true;
    };
    const arrival = () => hero.dataset.arrival;
    if (arrival() === "done" || sync()) return () => a?.cancel();
    // The arrival hasn't started: hidden with the rest of the HUD until it does.
    el.style.opacity = "0";
    const mo = new MutationObserver(() => {
      if (arrival() === undefined) return;
      mo.disconnect();
      if (arrival() === "playing") sync();
      el.style.opacity = "";
    });
    mo.observe(hero, { attributes: true, attributeFilter: ["data-arrival"] });
    return () => {
      mo.disconnect();
      a?.cancel();
      el.style.opacity = "";
    };
  }, [live]);

  if (!live) return null;
  const warm = () => {
    if (helmetState.get().warm) return;
    helmetState.set({ warm: true });
    loadHelmet().catch(() => {});
  };
  return (
    <button
      ref={ref}
      type="button"
      data-hud-helmet=""
      aria-pressed={on}
      aria-label="Helmet"
      title="Helmet"
      onPointerEnter={warm}
      onFocus={warm}
      onClick={() => {
        loadHelmet().catch(() => helmetState.set({ on: false }));
        helmetState.set({ on: !helmetState.get().on });
      }}
      className="pointer-events-auto relative -my-[5px] grid size-6 shrink-0 cursor-pointer place-items-center border border-ink-faint/60 text-ink-faint transition-colors duration-200 hover:border-ink-faint hover:text-ink focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-ink aria-pressed:border-ink/70 aria-pressed:bg-ink-faint/15 aria-pressed:text-ink"
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="miter" strokeLinecap="square">
        {/* An original armoured helmet from the front: a crested, faceted shell tapering to a squared jaw. */}
        <path d="M12 2.5 18.5 6v8L15.5 21h-7L5.5 14V6L12 2.5Z" />
        <path d="M12 2.5V7" />
        {/* The two narrow angled eye slits; they fill electric while the helmet is on. */}
        <path d="M7.5 9.5 11 11v1.3l-3.5-1.5Z" className={on ? "fill-electric stroke-electric" : undefined} />
        <path d="M16.5 9.5 13 11v1.3l3.5-1.5Z" className={on ? "fill-electric stroke-electric" : undefined} />
      </svg>
    </button>
  );
}
