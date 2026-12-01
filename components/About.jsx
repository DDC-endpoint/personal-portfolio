"use client";
import Reveal from "./Reveal";
import WipeLines from "./WipeLines";
import { DecodeLabel } from "./Scramble";
import Signature, { SIGN_BOX } from "./hero/Signature";
import { CARD_CROP } from "@/lib/heroExit";
import { HERO_PHOTO } from "@/lib/heroPhoto";

// § 01 About (docs/v5/design.md § 6.2; revisions 2026-12-01 § 3 → Exit). The
// manifesto is one WipeLines, and beside it (under the label on phones and
// tablets, to its right on desktop) is the square card the hero's photo eases
// into on the way down, with the designed signature drawn over it.
//
// The card ([data-about-card]) is that end state, whole, in the server HTML:
// no-JS and reduced motion see it as it is. With JS and motion allowed it
// holds its place invisible, and the hero's own photo travels onto it
// (components/hero/useHeroExit.js measures it as the landing): one photo on
// screen, never two. The card's photo is the hero's 4:5 cut-out at the card's
// width, its top CARD_CROP.top above the card, so the square shows the same
// window the travelling photo is clipped to (lib/heroExit.js → CARD_CROP).
// Its photo has its own alt, as every image on the site does; the signature
// over it is decorative (aria-hidden).
function AboutCard({ className = "" }) {
  const photoBox = { top: `${-CARD_CROP.top * 125}%`, height: "125%" };
  return (
    <figure
      data-about-card=""
      className={`relative m-0 aspect-square overflow-hidden rounded-md bg-mist js:motion-safe:invisible ${className}`}
    >
      <div aria-hidden="true" className="hero-glow absolute inset-x-0 hidden dark:block" style={photoBox} />
      <img
        src={HERO_PHOTO.src}
        srcSet={HERO_PHOTO.srcSet}
        sizes={HERO_PHOTO.sizes}
        width={HERO_PHOTO.width}
        height={HERO_PHOTO.height}
        alt="Damian De Cruz, with a drawn signature"
        loading="lazy"
        decoding="async"
        draggable={false}
        style={photoBox}
        className="hero-photo absolute inset-x-0 w-full max-w-none select-none object-contain object-bottom"
      />
      <Signature className={SIGN_BOX} />
    </figure>
  );
}

export default function About() {
  return (
    <section id="about" className="relative px-6 md:px-10 py-32 md:py-48">
      <Reveal>
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
          <DecodeLabel as="h2" className="section-label">§ 01 — About</DecodeLabel>
          <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-ink-faint">
            Notes on the maker
          </div>
        </div>
      </Reveal>

      <div className="mt-10 md:mt-16">
        <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-6">
          <AboutCard className="mb-10 ml-auto w-[min(60%,300px)] md:mb-14 lg:col-span-4 lg:col-start-9 lg:row-start-1 lg:m-0 lg:w-full" />
          {/* COPY DRAFT — Damian approves */}
          <WipeLines
            as="p"
            data-about-manifesto=""
            className="font-display text-4xl md:text-7xl lg:col-span-8 lg:row-start-1 lg:text-6xl xl:text-7xl leading-[1.1] tracking-tight text-ink"
          >
            I&rsquo;m Damian, a{" "}
            <span className="italic text-electric">creative technologist</span> and freelance
            web designer in Colombo, in my second year of{" "}
            <span className="italic">BSc (Hons) Computer Science</span>{" "}
            at the <span className="italic">Informatics Institute of Technology</span>.
          </WipeLines>
        </div>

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
