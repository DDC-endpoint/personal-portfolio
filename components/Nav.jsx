"use client";
import { useCallback, useState } from "react";
import { usePathname } from "next/navigation";
import Menu from "./nav/Menu";
import { NAV_PRIMARY, TALK } from "@/lib/site";
import { MENU_FADE, swapMs } from "@/lib/menuFade";

// The nav bar (docs/v5/design.md § 5.3): "DDC" on the left; Work · Services
// (from md), the "Let's talk" pill and the menu button on the right. The
// menu (./nav/Menu.jsx) carries the four pages, the socials, the email and
// the theme toggle.
//
// - No entrance of its own: the curtain is every page's entrance, and the
//   nav is there, still, as it lifts (Damian). right: --lock-gap keeps it
//   still while a scroll lock hides the scrollbar (lib/scrollLock.js).
// - No blend mode: as a child of body it takes the chapter's tokens like
//   the rest of the page (globals.css, Chapters), so its ink is navy on an
//   ivory chapter and ivory on a navy one, over the .top-fade scrim.
// - While the menu is open the bar sits above it, on the menu's navy
//   (data-chapter-fixed): the button reads "Close", the links and the pill
//   step aside, and the logo is inert (the menu's focus trap holds the
//   button and the menu only).
// - The bar's colours follow what is behind it. Its chapter switches with
//   the menu, but the visible text (logo, button) holds its colour until
//   the menu's fade reaches the point where the other colour reads better
//   (--swap, worked out from the menu's fades in lib/menuFade.js: a delayed
//   0s colour transition on [data-swap], on the same clock as the fade;
//   globals.css).
//   On closing, the bar stays above the fading menu until it has gone
//   (--lift).
// - From 320px wide: the pill never wraps and the gaps tighten below sm.
// - No JS: the button is hidden and a plain link opens the menu as a
//   :target (Menu).

const label = "font-mono text-[11px] uppercase tracking-[0.18em] text-ink";
// Where ivory and navy text read equally well (WCAG contrast ~3.9 each) is
// the overlay at ~57% opacity: ~70ms into the fade-in and ~78ms into the
// fade-out (lib/menuFade.js works them out from the fades). Closing, the bar
// stays above the menu for the whole fade-out. Reduced motion has no fade,
// so no wait (the motion-reduce values below beat these).
const SWAP = {
  open: { "--swap": `${swapMs("in")}ms`, "--lift": "0s" },
  closed: { "--swap": `${swapMs("out")}ms`, "--lift": `${MENU_FADE.out.seconds}s` },
};

export default function Nav() {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const pathname = usePathname();
  const logoHref = pathname === "/" ? "#top" : "/";
  const current = (href) => (href === pathname ? "page" : undefined);
  // The links and the pill step aside while the menu is open.
  // (Transitioning visibility keeps them visible until the fade ends.)
  const aside = open ? "invisible opacity-0" : "";

  return (
    <>
      <header
        data-site-nav=""
        data-chapter-fixed={open ? "navy" : undefined}
        style={open ? SWAP.open : SWAP.closed}
        className={`fixed top-0 left-0 right-[var(--lock-gap,0px)] ${open ? "z-[57]" : "z-50"} [transition:z-index_0s_linear_var(--lift)] motion-reduce:[--swap:0s]! motion-reduce:[--lift:0s]!`}
      >
        {/* 80px tall: the phone timeline's year strip sticks right under it (top-20). */}
        <div className="h-20 px-6 md:px-10 flex items-center justify-between gap-3 sm:gap-6">
          <a href={logoHref} inert={open || undefined} data-swap="" className="font-mono text-[12px] uppercase tracking-[0.24em] text-ink py-2">
            DDC<span className="sr-only"> Damian De Cruz</span>
          </a>

          <div className="flex items-center gap-3 sm:gap-4 md:gap-8">
            <nav aria-label="Primary" className={`hidden md:flex items-center gap-8 transition-[opacity,visibility] duration-300 motion-reduce:transition-none ${aside}`}>
              {NAV_PRIMARY.map((l) => (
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
              data-swap=""
              onClick={() => setOpen((o) => !o)}
              className={`hidden js:inline-flex items-center gap-2 sm:gap-3 py-2 ${label}`}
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
            <a href="#site-menu" className={`js:hidden inline-flex py-2 ${label}`}>
              Menu
            </a>
          </div>
        </div>
      </header>
      <Menu open={open} onClose={close} />
    </>
  );
}
