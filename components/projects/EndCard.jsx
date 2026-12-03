"use client";
import { useEffect, useRef } from "react";
import BrowserFrame from "./BrowserFrame";
import { ScrambleText } from "../Scramble";
import { END_CARD } from "@/lib/projects";

// The shelf's last card (Home's Selected Work, components/work/
// SelectedWork.jsx): an empty window whose address bar types out
// `your-site.com` when it comes into view, and the line "Your project next."
// The whole card is a link to the footer (END_CARD.href, `#footer`); the "Start a
// project" pill is its label, not a second link. The server HTML carries the
// full address; with motion allowed it's cleared on mount and typed in.
// Reduced motion keeps it as rendered. Other props (data-attributes, an
// aria-label) go to the link.

const TYPE_MS = 70;

export default function EndCard({ className = "", fill = false, ...rest }) {
  const rootRef = useRef(null);
  const addressRef = useRef(null);

  useEffect(() => {
    const el = addressRef.current, root = rootRef.current;
    if (!el || !root || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.textContent = "";
    let timer = 0;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        let n = 0;
        const type = () => {
          el.textContent = END_CARD.domain.slice(0, ++n);
          if (n < END_CARD.domain.length) timer = setTimeout(type, TYPE_MS);
        };
        type();
      },
      { threshold: 0.6 }
    );
    io.observe(root);
    return () => {
      io.disconnect();
      clearTimeout(timer);
    };
  }, []);

  return (
    <a ref={rootRef} href={END_CARD.href} data-end-card="" className={`group block ${className}`} {...rest}>
      <BrowserFrame domain={END_CARD.domain} addressRef={addressRef} fill={fill}>
        <div className="absolute inset-0 bg-paper" />
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 px-4 text-center">
          <span className="font-display text-3xl italic leading-none text-ink md:text-5xl">{END_CARD.line}</span>
          <span className="inline-flex items-center gap-2 bg-electric px-5 py-2.5 font-mono text-[11px] uppercase tracking-[0.2em] text-ivory transition-colors duration-300 group-hover:bg-electric/90 dark:bg-ink dark:text-ivory dark:group-hover:bg-ink/90">
            <ScrambleText text={END_CARD.cta} />
            {/* Outside the scramble, like the hero's SERVICES arrow, so the pill never changes width. */}
            <span data-arrow aria-hidden="true" className="transition-transform duration-300 group-hover:translate-x-1">
              →
            </span>
          </span>
        </div>
      </BrowserFrame>
    </a>
  );
}
