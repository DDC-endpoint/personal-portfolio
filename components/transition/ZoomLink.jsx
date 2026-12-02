"use client";
import { Children, cloneElement, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { armedSlug, canZoom, getNav, takeLanding } from "./zoomState";
import { afterZoom, arrive } from "./zoomFlight";
import { shotsFor } from "@/lib/caseStudies";
import { SIZES, warmShot } from "@/lib/shots";

// The card → case-study zoom (docs/v5/design.md § 5.4, plan Task 25). The
// flight itself is ./zoomFlight.js: an overlay of the shot that the
// compositor moves from the card to the hero (or back), with no view
// transition (2026-12-03).
//
// - ZoomLink: a card's link to /work/<slug>, a Next <Link> tagged
//   data-zoom="<slug>" so the curtain's click handler passes it over. Before
//   it navigates it tells the page transition (zoomState → getNav().zoom),
//   which records the step (so Back and Forward across it zoom too, and land
//   where the page was left), arms the slug and launches the flight from the
//   card's shot. With reduced motion it hands the link to the curtain instead
//   (its still path: an instant swap).
// - ZoomShot: marks the card's shot (only the image: the card's text stays on
//   its page) as data-zoom-shot="<slug>", where a flight leaves from and a
//   zoom Back lands. The case study's hero is img[data-zoom-target].
// - ZoomLanding: mounted in the site layout before the page, so its layout
//   effect runs first in the commit that brings a page in by a zoom: it puts
//   the page where it belongs (the page's own layout effects, the grid's
//   column shift and the arc's turn, then read the right scroll) and hands
//   the page to the flight, before it paints.

export function ZoomShot({ slug, children }) {
  return cloneElement(Children.only(children), { "data-zoom-shot": slug });
}

// The card's gradient and text, the part of a card that isn't its shot. On a
// zoom Back the shot shrinks into the card and covers them until it lands, so
// they start clear and fade in once it has landed (globals.css,
// [data-zoom-copy]) instead of popping in as the shot goes. Anywhere else
// they're simply there (the server HTML has them).
export function ZoomCopy({ slug, children, ...rest }) {
  const [shown, setShown] = useState(() => armedSlug() !== slug);
  useEffect(() => {
    if (shown) return;
    return afterZoom(() => setShown(true));
    // Once, on the mount that came back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div data-zoom-copy="" data-shown={shown ? "" : undefined} {...rest}>
      {children}
    </div>
  );
}

// The case study's hero (the flight's sharper layer, lib/shots.js) starts
// loading as the pointer or focus reaches the card, so the zoom lands on it
// already decoded.
const warmHero = (slug) => () => warmShot(shotsFor(slug).hero, SIZES.hero);

export default function ZoomLink({ slug, href, children, ...rest }) {
  const ref = useRef(null);
  const warm = warmHero(slug);
  const onNavigate = (e) => {
    const nav = getNav();
    if (!nav) return; // no page transition mounted: a plain client-side navigation
    if (!canZoom()) {
      e.preventDefault();
      nav.curtain(href);
      return;
    }
    const el = ref.current?.querySelector(`[data-zoom-shot="${slug}"]`);
    if (!nav.zoom(href, slug, { el, hi: shotsFor(slug).hero })) e.preventDefault();
  };
  return (
    <Link ref={ref} href={href} data-zoom={slug} onNavigate={onNavigate} onPointerEnter={warm} onFocus={warm} onTouchStart={warm} {...rest}>
      {children}
    </Link>
  );
}

export function ZoomLanding() {
  const pathname = usePathname();
  useLayoutEffect(() => {
    const landing = takeLanding(pathname);
    if (!landing) return;
    window.scrollTo({ top: landing.top, behavior: "instant" });
    const main = document.querySelector("main");
    if (main) {
      if (!main.hasAttribute("tabindex")) main.setAttribute("tabindex", "-1");
      main.focus({ preventScroll: true });
    }
    arrive(pathname);
  }, [pathname]);
  return null;
}
