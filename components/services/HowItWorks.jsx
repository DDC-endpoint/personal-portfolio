"use client";
import { motion, useScroll, useSpring } from "framer-motion";
import { useRef } from "react";
import WipeLines from "../WipeLines";
import { DecodeLabel } from "../Scramble";
import { SPRING } from "@/lib/motion";
import { STEPS } from "@/lib/services";

// /services § 02 How it works (revisions R11): a four-column step band. Each
// step has a big serif number, its title and its line of copy; one electric
// line joins the four nodes and draws left to right as the band scrolls in.
// Below lg (phones and tablets) the steps stack and the same line runs down the left edge.
//
// Nothing pins and nothing is measured on scroll: Framer's useScroll (fed by
// Lenis, the only scroll source) drives one sprung value, written as --d on
// the line (its only reader, so the band's steps aren't restyled by it), a
// full-size element scaled by it (transform only). The text never animates on its own.
// No JS and reduced motion: the line fully drawn (the scale applies only
// under `js:motion-safe:`).
export default function HowItWorks() {
  const bandRef = useRef(null);
  const { scrollYProgress } = useScroll({ target: bandRef, offset: ["start 0.9", "start 0.25"] });
  const drawn = useSpring(scrollYProgress, SPRING.draw);

  return (
    <section id="process" className="relative px-6 md:px-10 py-24 md:py-36 border-t border-rule bg-paper">
      <div className="grid grid-cols-12 gap-6 mb-12 md:mb-16">
        <div className="col-span-12 md:col-span-3">
          <DecodeLabel className="section-label">§ 02 — How it works</DecodeLabel>
        </div>
        <div className="col-span-12 md:col-span-9 md:col-start-4">
          <WipeLines as="h2" className="font-display text-4xl md:text-6xl leading-tight tracking-tight text-ink">
            From idea to live in <span className="italic text-electric">four steps</span>.
          </WipeLines>
        </div>
      </div>

      <div ref={bandRef} data-steps className="relative">
        {/* the line: a faint rail, and the electric line over it, scaled by --d */}
        <div aria-hidden className="absolute left-[5px] top-1.5 bottom-1.5 w-[2px] bg-rule lg:bottom-auto lg:left-0 lg:right-0 lg:top-[5px] lg:h-[2px] lg:w-auto" />
        <motion.div
          aria-hidden
          data-step-line
          style={{ "--d": drawn }}
          className="absolute left-[5px] top-1.5 bottom-1.5 w-[2px] origin-top bg-electric will-change-transform lg:bottom-auto lg:left-0 lg:right-0 lg:top-[5px] lg:h-[2px] lg:w-auto lg:origin-left js:motion-safe:max-lg:[transform:scaleY(var(--d,0))] js:motion-safe:lg:[transform:scaleX(var(--d,0))]"
        />
        <ol className="relative grid gap-10 lg:grid-cols-4 lg:gap-8">
          {STEPS.map((st) => (
            <li key={st.n} data-step className="relative pl-9 lg:pl-0 lg:pt-10">
              <span aria-hidden className="absolute left-0 top-1.5 h-3 w-3 rounded-full border-2 border-electric bg-paper lg:top-0" />
              <div className="font-display text-5xl lg:text-7xl italic text-electric leading-none">{st.n}</div>
              <h3 className="mt-4 font-display text-2xl lg:text-3xl text-ink">{st.title}</h3>
              <p className="mt-2 max-w-xs text-base text-ink-soft leading-relaxed">{st.desc}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
