"use client";
import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Menu from "./nav/Menu";
import ThemeToggle from "./ThemeToggle";
import { NAV_LINKS, TALK } from "@/lib/site";

// The nav bar (docs/v5/design.md § 5.3, revised 2026-12-01): "DDC" on the
// left; from md up the four pages, the theme toggle and the "Let's talk"
// pill on the right, and no Menu button. Phones show the pill and the menu
// button; the menu (./nav/Menu.jsx) carries the four pages, the socials, the
// email and the theme toggle.
//
// - No entrance of its own: the curtain is every page's entrance, and the
//   nav is there, still, as it lifts (Damian). right: --lock-gap keeps it
//   still while a scroll lock hides the scrollbar (lib/scrollLock.js).
// - No blend mode: the bar takes the page's one theme like everything else,
//   over the .top-fade scrim.
// - While the menu is open (phones) the bar sits above it: the button reads
//   "Close", the pill steps aside, and the logo is inert (the menu's focus
//   trap holds the button and the menu only). The menu has the page's own
//   colours, so the bar needs no colour change as it opens.
// - "Let's talk" is a same-page anchor to the footer (TALK), on every page.
// - From 320px wide: the pill never wraps and the gaps tighten below sm.
// - No JS: the button is hidden and a plain link opens the menu as a
//   :target (Menu). The theme toggle needs a script, so it isn't offered.

const label = "font-mono text-[11px] uppercase tracking-[0.18em] text-ink";

export default function Nav() {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const pathname = usePathname();
  const logoHref = pathname === "/" ? "#top" : "/";
  const current = (href) => (href === pathname ? "page" : undefined);
  // The links and the pill step aside while the menu is open.
  // (Transitioning visibility keeps them visible until the fade ends.)
  const aside = open ? "invisible opacity-0" : "";

  // The menu is for phones: a window widened past md while it's open closes it.
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 48rem)");
    const onChange = (e) => e.matches && setOpen(false);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return (
    <>
      <header
        data-site-nav=""
        className={`fixed top-0 left-0 right-[var(--lock-gap,0px)] ${open ? "z-[57]" : "z-50"}`}
      >
        {/* 80px tall: the phone timeline's year strip sticks right under it (top-20). */}
        <div className="h-20 px-6 md:px-10 flex items-center justify-between gap-3 sm:gap-6">
          <a href={logoHref} inert={open || undefined} className="font-mono text-[12px] uppercase tracking-[0.24em] text-ink py-2">
            DDC<span className="sr-only"> Damian De Cruz</span>
          </a>

          <div className="flex items-center gap-3 sm:gap-4 md:gap-6 lg:gap-8">
            <nav aria-label="Primary" className="hidden md:flex items-center gap-5 lg:gap-8">
              {NAV_LINKS.map((l) => (
                <a
                  key={l.href}
                  href={l.href}
                  aria-current={current(l.href)}
                  className={`${label} [--trail:0.18em] [--bear:0.07em] nav-line aria-[current=page]:text-electric`}
                >
                  {l.label}
                </a>
              ))}
            </nav>

            <div className="hidden md:block nojs:hidden">
              <ThemeToggle />
            </div>

            <a
              href={TALK.href}
              data-pill=""
              className={`group inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-current px-3 sm:px-4 py-2 ${label} transition-[opacity,visibility,background-color,color] duration-300 motion-reduce:transition-none hover:bg-ink hover:text-ivory focus-visible:bg-ink focus-visible:text-ivory ${aside}`}
            >
              {TALK.label}
              <span aria-hidden="true" className="transition-transform duration-500 group-hover:translate-x-0.5">
                →
              </span>
            </a>

            <button
              type="button"
              aria-expanded={open}
              aria-controls="site-menu"
              onClick={() => setOpen((o) => !o)}
              className={`hidden js:inline-flex md:hidden! items-center gap-2 sm:gap-3 py-2 ${label}`}
            >
              <span className="w-[5ch] text-right">{open ? "Close" : "Menu"}</span>
              <span aria-hidden="true" className="relative block w-5 h-2.5">
                <span
                  className={`absolute inset-x-0 top-1/2 h-px bg-current transition-transform duration-300 motion-reduce:transition-none ${open ? "rotate-45" : "-translate-y-[3px]"}`}
                />
                <span
                  className={`absolute inset-x-0 top-1/2 h-px bg-current transition-transform duration-300 motion-reduce:transition-none ${open ? "-rotate-45" : "translate-y-[3px]"}`}
                />
              </span>
            </button>
            <a href="#site-menu" className={`js:hidden md:hidden inline-flex py-2 ${label}`}>
              Menu
            </a>
          </div>
        </div>
      </header>
      <Menu open={open} onClose={close} />
    </>
  );
}
