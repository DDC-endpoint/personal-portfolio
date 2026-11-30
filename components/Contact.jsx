"use client";
import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "@/lib/useReducedMotion";
import { SOCIALS, EMAIL, WHATSAPP_LINK, AVAILABILITY } from "@/lib/site";
import { CONTACT, colomboClock } from "@/lib/contact";
import { DecodeLabel, ScrambleText } from "./Scramble";
import { useGrowCard } from "./useGrowCard";
import IsoBoard from "./IsoBoard";
import WipeLines from "./WipeLines";

// § 08 Contact — the closing moment (Damian): a small electric tile under the
// label grows right and down into a full-width card as you scroll, and shrinks
// back as you scroll up (useGrowCard, shared with /services "Start a project").
// The server HTML is the full card (no JS, reduced motion) and the layout
// never reflows. Keyboard focus inside the card holds it fully open.
// "Ivory" text on the card is text-ivory in light mode and text-ink in dark
// mode, because the ivory token turns navy there. The section is a navy
// chapter (docs/v5/design.md § 5.2): inside one the tokens are the dark set
// even in the light theme, and the dark: variant follows them (globals.css),
// so the card reads the same in both themes. The headline is a WipeLines, its
// block in the card's text colour (globals.css: the electric block would
// vanish on the electric card).
// The card keeps the light-mode electric (#2563EB) in dark mode too (Damian):
// the brightened dark-mode token gives its small labels only ~3.4:1.
// The Isometric Board in ivory glass sits beside the text (above it on
// phones), as on /services' Start a project (Damian, Phase 6 gate).

const CLOCK_MS = 15_000;

export default function Contact() {
  const cardRef = useRef(null);
  const contentRef = useRef(null);
  const reduce = useReducedMotion();
  const [clock, setClock] = useState("Colombo · --:--");

  useEffect(() => {
    const tick = () => setClock(colomboClock(new Date()));
    tick();
    const id = setInterval(tick, CLOCK_MS);
    return () => clearInterval(id);
  }, []);

  useGrowCard({ cardRef, contentRef, reduce, tile: CONTACT.tile });

  const [lead, accent, tail] = CONTACT.headline;
  const onCard = "text-ivory dark:text-ink";
  const mono = "font-mono text-[11px] uppercase tracking-[0.18em]";

  return (
    <section id="contact" data-chapter="navy" className="relative px-6 md:px-10 pt-32 md:pt-48 pb-20 md:pb-32 border-t border-rule">
      <DecodeLabel className="section-label">§ 08 — Contact</DecodeLabel>

      <div ref={cardRef} data-contact-card data-electric-card className={`mt-8 md:mt-10 rounded-lg bg-electric dark:bg-[#2563EB] ${onCard}`}>
        <div ref={contentRef} data-contact-content className="flex flex-col gap-10 p-7 md:flex-row md:items-center md:gap-12 md:p-14">
          <div className="flex min-w-0 flex-1 flex-col gap-12">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <span className={`inline-flex items-center gap-2 ${mono}`}>
                <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-ivory dark:bg-ink animate-pulse" />
                <span data-availability>{AVAILABILITY}</span>
              </span>
              <span data-clock className={mono}>
                {clock}
              </span>
            </div>

            <div>
              <WipeLines as="h2" className="font-display text-5xl md:text-8xl leading-[0.92] tracking-tight">
                {lead}
                <span className="italic">{accent}</span>
                {tail}
              </WipeLines>
              <p className="mt-6 md:mt-8 max-w-2xl text-lg md:text-xl leading-relaxed">{CONTACT.body}</p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <a
                href={`mailto:${EMAIL}?subject=Website%20enquiry`}
                data-hover
                className={`group inline-flex items-center justify-between gap-4 rounded-full bg-ivory px-6 py-4 text-ink transition-[background-color] duration-300 hover:bg-ivory/85 focus-visible:bg-ivory/85 dark:bg-ink dark:text-ivory dark:hover:bg-ink/85 dark:focus-visible:bg-ink/85 font-mono text-[12px] tracking-[0.12em] focus-visible:outline-offset-4`}
              >
                <ScrambleText text={EMAIL} />
                <span aria-hidden="true" className="transition-transform duration-500 group-hover:translate-x-1">
                  →
                </span>
              </a>
              <a
                href={WHATSAPP_LINK}
                target="_blank"
                rel="noopener noreferrer"
                data-hover
                className={`group inline-flex items-center justify-between gap-4 rounded-full border border-current px-6 py-4 transition-[background-color] duration-300 hover:bg-ivory/15 focus-visible:bg-ivory/15 dark:hover:bg-ink/15 dark:focus-visible:bg-ink/15 ${mono} focus-visible:outline-offset-4`}
              >
                <ScrambleText text="WhatsApp" />
                <span aria-hidden="true" className="transition-transform duration-500 group-hover:translate-x-1">
                  ↗
                </span>
              </a>
            </div>

            <ul className="flex flex-wrap gap-x-8 gap-y-3 border-t border-current/30 pt-6">
              {SOCIALS.map((s) => (
                <li key={s.label}>
                  <a
                    href={s.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-hover
                    data-social
                    className={`group inline-flex items-center gap-2 ${mono} focus-visible:outline-offset-4`}
                  >
                    <ScrambleText text={s.label} />
                    <span aria-hidden="true" className="transition-transform duration-500 group-hover:-translate-y-0.5 group-hover:translate-x-0.5">
                      ↗
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
          <IsoBoard
            tone="glass"
            className="order-first h-[220px] md:order-none md:h-[min(28vw,340px)] md:w-[min(30vw,380px)] md:shrink-0"
            gridClassName="w-[200px] gap-[5px] md:w-[min(22vw,270px)] md:gap-[6px]"
          />
        </div>
      </div>
    </section>
  );
}
