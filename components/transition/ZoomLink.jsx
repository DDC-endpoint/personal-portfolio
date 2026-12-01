"use client";
import { ViewTransition, useEffect, useLayoutEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ZOOM_TYPE, zoomName } from "@/lib/zoom";
import { afterViewTransition, canZoom, getNav, takeLanding, useArmed } from "./zoomState";
import { shotsFor } from "@/lib/caseStudies";
import { SIZES, warmShot } from "@/lib/shots";

// The card → case-study zoom (docs/v5/design.md § 5.4, plan Task 25): a
// shared-element view transition, built on React's <ViewTransition> (Next 16
// runs every navigation as a transition, so it needs no setup).
//
// - ZoomLink: a card's link to /work/<slug>. A Next <Link> with
//   transitionTypes ["zoom"], tagged data-zoom="<slug>" so the curtain's
//   click handler passes it over. Before it navigates it tells the page
//   transition (zoomState → getNav().zoom), which records the step (so Back
//   and Forward across it zoom too, and land where the page was left) and
//   arms the slug. Without view transitions, or with reduced motion, it
//   hands the link to the curtain instead (its still path: an instant swap).
// - ZoomShot: wraps the card's image (only the image: the card's text stays
//   on its page) in <ViewTransition name="project-<slug>">, and the case
//   study's hero (`hero`). It shares (as the "zoom-card" or "zoom-hero" class,
//   globals.css) only while its slug is armed; every other navigation leaves
//   it alone, so nothing flies over the curtain.
// - ZoomLanding: mounted in the site layout before the page, so its layout
//   effect runs first in the commit that brings a page in by Back or
//   Forward across a zoom: it puts the page where it was left before the
//   transition's new snapshot is taken (the page's own layout effects, the
//   grid's column shift and the arc's turn, then read the right scroll).

const TYPES = [ZOOM_TYPE];

export function ZoomShot({ slug, hero = false, children }) {
  const armed = useArmed();
  const share = armed !== slug ? "none" : hero ? "zoom-hero" : "zoom-card";
  return (
    <ViewTransition name={zoomName(slug)} share={share} default="none">
      {children}
    </ViewTransition>
  );
}

// The card's gradient and text, the part of a card that isn't its shot. On a
// zoom Back the shot shrinks into the card and covers them until it lands, so
// they start clear and fade in once the transition has finished (globals.css,
// [data-zoom-copy]) instead of popping in as the shot goes. Anywhere else
// they're simply there (the server HTML has them).
export function ZoomCopy({ slug, children, ...rest }) {
  const armed = useArmed();
  const [shown, setShown] = useState(() => armed !== slug);
  useEffect(() => {
    if (shown) return;
    return afterViewTransition(() => setShown(true));
    // Once, on the mount that came back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div data-zoom-copy="" data-shown={shown ? "" : undefined} {...rest}>
      {children}
    </div>
  );
}

// The case study's hero is a larger copy of the shot than a card's
// (lib/shots.js): it starts loading as the pointer or focus reaches the card,
// so the zoom lands on it already decoded, as when both were one file.
const warmHero = (slug) => () => warmShot(shotsFor(slug).hero, SIZES.hero);

export default function ZoomLink({ slug, href, children, ...rest }) {
  const warm = warmHero(slug);
  const onNavigate = (e) => {
    const nav = getNav();
    if (!nav) return; // no page transition mounted: a plain client-side navigation
    if (!canZoom()) {
      e.preventDefault();
      nav.curtain(href);
      return;
    }
    if (!nav.zoom(href, slug)) e.preventDefault();
  };
  return (
    <Link href={href} transitionTypes={TYPES} data-zoom={slug} onNavigate={onNavigate} onPointerEnter={warm} onFocus={warm} onTouchStart={warm} {...rest}>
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
    if (!main) return;
    if (!main.hasAttribute("tabindex")) main.setAttribute("tabindex", "-1");
    main.focus({ preventScroll: true });
  }, [pathname]);
  return null;
}
