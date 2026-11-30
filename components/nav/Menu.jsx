"use client";
import { useEffect, useLayoutEffect, useState } from "react";
import { flushSync } from "react-dom";
import { usePathname } from "next/navigation";
import WipeLines from "@/components/WipeLines";
import ThemeToggle from "@/components/ThemeToggle";
import { EMAIL, NAV_LINKS, SOCIALS } from "@/lib/site";
import { getLenis } from "@/lib/lenis";
import { MENU_FADE, easeCss } from "@/lib/menuFade";
import { lockScroll, unlockScroll } from "@/lib/scrollLock";

const { in: FADE_IN, out: FADE_OUT } = MENU_FADE;

// The full-screen menu (docs/v5/design.md § 5.3): a navy overlay with the
// four pages as large links that wipe in (WipeLines), then the socials, the
// business email and the theme toggle.
//
// - Always in the server HTML, so its links are there without JS. With JS it
//   is hidden (js: variant) until the nav's button opens it. Without JS the
//   bar's "Menu" link (href="#site-menu") opens it as a :target, and its own
//   "Close" link closes it.
// - data-chapter-fixed="navy": navy whatever the chapter under it (the deep
//   ink in the dark theme), and never counted as a chapter (lib/chapters.js).
// - A modal dialog while open: focus moves to the first link, Tab cycles
//   through the menu and the nav's button (which stays on top as "Close"),
//   Esc closes it and focus goes back to the button. The page under it is
//   scroll-locked (lib/scrollLock.js, and Lenis stopped) and inert.
// - The links wipe in each time it opens: a WipeLines plays once, when it
//   enters the viewport, so each opening mounts a fresh one (keyed on the
//   round). Until the first opening the links are plain text, so no wipe
//   runs unseen behind the closed menu.
// - Its links close it before the page transition takes the click
//   (components/transition/PageTransitions.jsx): flushSync, and the lock is
//   released in a layout effect, so the scroll is back before the curtain
//   (or a link to the page you're on, which scrolls) starts.

// The keyboard's stops: not the no-JS close link, nor the screen-reader close
// button (tabindex -1).
const FOCUSABLE = 'a[href]:not([data-nojs]), button:not([disabled]):not([tabindex="-1"])';

export default function Menu({ open, onClose }) {
  const pathname = usePathname();
  const current = (href) => (href === pathname ? "page" : undefined);
  // Counts the openings (0: never opened); each one keys a fresh wipe.
  const [wipeKey, setWipeKey] = useState(0);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setWipeKey(wipeKey + 1);
  }

  useLayoutEffect(() => {
    if (!open) return;
    const root = document.getElementById("site-menu");
    const toggle = document.querySelector('[aria-controls="site-menu"]');
    const focusables = () => [toggle, ...root.querySelectorAll(FOCUSABLE)].filter(Boolean);
    root.querySelector(FOCUSABLE)?.focus();

    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== "Tab") return;
      const items = focusables();
      const first = items[0];
      const last = items[items.length - 1];
      const at = items.indexOf(document.activeElement);
      if (at === -1) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if (e.shiftKey && at === 0) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && at === items.length - 1) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    lockScroll();
    const lenis = getLenis();
    lenis?.stop();
    // <main> and the footer (the contentinfo landmark, outside <main>).
    const locked = [document.querySelector("main"), document.querySelector("body > footer")];
    for (const el of locked) el?.setAttribute("inert", "");
    // Paints the canvas navy too (globals.css), for the scrollbar's gutter.
    document.documentElement.setAttribute("data-menu-open", "");

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.documentElement.removeAttribute("data-menu-open");
      for (const el of locked) el?.removeAttribute("inert");
      lenis?.start();
      unlockScroll();
    };
  }, [open, onClose]);

  // Focus goes back to the button on closing. A passive effect: a layout
  // effect's cleanup runs inside the commit, and React then puts the focus
  // back where it was before the commit (on the menu's link).
  useEffect(() => {
    if (!open) return;
    const toggle = document.querySelector('[aria-controls="site-menu"]');
    return () => toggle?.focus({ preventScroll: true });
  }, [open]);

  // A link closes the menu first; the page transition then takes the click.
  const onLink = () => flushSync(onClose);

  // Hidden with JS until opened; the opacity eases, visibility switches at
  // the start of an opening and the end of a closing. The fades are
  // lib/menuFade.js's: the nav bar times its colour swap from them.
  const state = open ? "opacity-100" : "js:invisible js:opacity-0";
  const fade = open
    ? `opacity ${FADE_IN.seconds}s ${easeCss(FADE_IN)}, visibility 0s, background-color 0.45s ease`
    : `opacity ${FADE_OUT.seconds}s ${easeCss(FADE_OUT)}, visibility 0s linear ${FADE_OUT.seconds}s, background-color 0.45s ease`;
  const late = open
    ? "opacity-100 translate-y-0 [transition:opacity_0.5s_ease_0.35s,transform_0.6s_cubic-bezier(0.22,1,0.36,1)_0.35s]"
    : "js:opacity-0 js:translate-y-3 [transition:opacity_0.2s_ease]";
  const label = "font-mono text-[11px] uppercase tracking-[0.18em] text-ink-faint";

  return (
    <div
      id="site-menu"
      role="dialog"
      aria-modal="true"
      aria-label="Site menu"
      data-chapter-fixed="navy"
      data-lenis-prevent=""
      data-open={open ? "" : undefined}
      style={{ transition: fade }}
      className={`fixed inset-0 z-[56] bg-ivory text-ink nojs:hidden nojs:target:block motion-reduce:!transition-none ${state}`}
    >
      {/* A close inside the dialog for screen readers: aria-modal keeps them
          in here, away from the bar's button, and iOS VoiceOver has no Esc.
          Off the Tab order (the trap holds the bar's button instead); no JS
          has the link below. */}
      <button type="button" tabIndex={-1} onClick={onClose} className="sr-only nojs:hidden">
        Close menu
      </button>
      {/* No JS: the bar is under the menu, so the menu has its own close. */}
      <a
        href="#"
        data-nojs=""
        className="hidden nojs:inline-flex absolute top-5 md:top-6 right-6 md:right-10 font-mono text-[11px] uppercase tracking-[0.18em] text-ink py-2"
      >
        Close<span className="sr-only"> menu</span>
      </a>

      {/* The scroll area starts below the 80px bar, so on a short screen
          (a phone held sideways) nothing scrolls under the bar's text. */}
      <div className="absolute inset-x-0 top-20 bottom-0 overflow-y-auto overscroll-contain">
        <div className="min-h-full flex flex-col px-6 md:px-10 pt-4 md:pt-12 pb-8 md:pb-10">
          <nav aria-label="Pages" className="my-auto py-6">
            <ol className="flex flex-col gap-1 md:gap-2">
              {NAV_LINKS.map((l, i) => (
                <li key={l.href}>
                  <a
                    href={l.href}
                    aria-current={current(l.href)}
                    onClick={onLink}
                    className="group inline-flex items-baseline gap-4 md:gap-6 font-display text-[3.75rem] md:text-[7.5rem] [@media(max-height:32rem)]:text-[3rem] leading-[1.05] md:leading-[1] tracking-tight text-ink transition-colors duration-300 hover:text-electric focus-visible:text-electric aria-[current=page]:text-electric"
                  >
                    <span aria-hidden="true" className={`${label} w-6 tabular-nums`}>
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    {wipeKey ? (
                      <WipeLines key={wipeKey} as="span" className="block" delay={0.06 + i * 0.07}>
                        {l.label}
                      </WipeLines>
                    ) : (
                      <span className="block">{l.label}</span>
                    )}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          <div className={`grid grid-cols-2 gap-x-6 gap-y-6 md:grid-cols-12 items-end border-t border-rule pt-6 md:pt-8 motion-reduce:!transition-none ${late}`}>
            <div className="col-span-2 md:col-span-5">
              <p className={label}>Elsewhere</p>
              <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
                {SOCIALS.map((s) => (
                  <li key={s.label}>
                    <a
                      href={s.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono text-[12px] uppercase tracking-[0.14em] text-ink link-line hover:text-electric transition-colors duration-300"
                    >
                      {s.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
            <div className="md:col-span-4">
              <p className={label}>Email</p>
              <a href={`mailto:${EMAIL}`} className="mt-3 inline-block font-mono text-[12px] tracking-[0.08em] text-ink link-line hover:text-electric transition-colors duration-300">
                {EMAIL}
              </a>
            </div>
            {/* No JS: the toggle needs a script, so it isn't offered. */}
            <div className="md:col-span-3 flex items-center justify-end gap-4 nojs:hidden">
              <p className={label}>Theme</p>
              <ThemeToggle />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
