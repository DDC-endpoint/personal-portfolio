"use client";
import Reveal from "./Reveal";
import WipeLines from "./WipeLines";
import { DecodeLabel } from "./Scramble";

// § 01 About (docs/v5/design.md § 6.2). The manifesto is one WipeLines, full
// width, and it is where the hero hands over: the hero's electric block flies
// to it and lands over the left edge of its first line (components/hero/
// useHeroExit.js finds it by data-handoff-target), and the wipe takes over
// from there.
// - startEvent="ddc:handoff": it waits for the hero's handoff (or, on a page
//   that lands here, for the hook's own post-mount dispatch).
// - startFailsafeMs={null}: no 6 s fallback. A reader resting mid-hero-exit
//   has the first line in view from about p 0.2, and it must not wipe before
//   the handoff.
// - data-handoff-target is on the root in the server HTML, so it is there at
//   mount.
export default function About() {
  return (
    <section id="about" data-chapter="ivory" className="relative px-6 md:px-10 py-32 md:py-48">
      <Reveal>
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
          <DecodeLabel as="h2" className="section-label">§ 01 — About</DecodeLabel>
          <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-ink-faint">
            Notes on the maker
          </div>
        </div>
      </Reveal>

      <div className="mt-10 md:mt-16">
        {/* COPY DRAFT — Damian approves */}
        <WipeLines
          as="p"
          startEvent="ddc:handoff"
          startFailsafeMs={null}
          data-handoff-target=""
          className="font-display text-4xl md:text-7xl leading-[1.1] tracking-tight text-ink"
        >
          I&rsquo;m Damian, a{" "}
          <span className="italic text-electric">creative technologist</span> and freelance
          web designer in Colombo, in my second year of{" "}
          <span className="italic">BSc (Hons) Computer Science</span>{" "}
          at the <span className="italic">Informatics Institute of Technology</span>.
        </WipeLines>

        {/* The columns sit on the 12-column grid, from column 4, in line with the page's other text columns. */}
        <div className="grid grid-cols-12 gap-6">
          <div className="col-span-12 md:col-span-9 md:col-start-4 mt-12 md:mt-20 grid grid-cols-1 md:grid-cols-2 gap-10 md:gap-16">
            <Reveal delay={0.15}>
              <h3 className="section-label mb-4">What I build</h3>
              <p className="text-base md:text-lg leading-relaxed text-ink-soft">
                Small, sharp websites for businesses and creatives in Colombo and beyond, plus my
                own tools and generative experiments. Most of it sits at the edge of software and
                design.
              </p>
              <a
                href="/services"
                data-hover
                className="group mt-4 inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-electric link-line"
              >
                Services &amp; pricing
                <span className="transition-transform duration-500 group-hover:translate-x-1">→</span>
              </a>
            </Reveal>
            <Reveal delay={0.25}>
              <h3 className="section-label mb-4">How I work</h3>
              <p className="text-base md:text-lg leading-relaxed text-ink-soft">
                Quietly obsessive about details, and fast. Most client sites go from brief to live
                in a couple of days. I learn fastest by shipping, and I&rsquo;m always open to
                projects worth building.
              </p>
            </Reveal>
          </div>
        </div>
      </div>
    </section>
  );
}
