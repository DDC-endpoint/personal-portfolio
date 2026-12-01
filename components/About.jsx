"use client";
import Reveal from "./Reveal";
import WipeLines from "./WipeLines";
import { DecodeLabel } from "./Scramble";
import Signature, { SIGN_BOX } from "./hero/Signature";
import { HERO_PHOTO } from "@/lib/heroPhoto";

// § 01 About (docs/v5/design.md § 6.2; round 2 spec § 1). It opens on a
// runway ([data-about-runway]): a pin ([data-about-pin], sticky under the nav,
// as tall as the screen less the nav above and below, so its centre is the
// screen's) holds the small 4:5 card the hero's photo shrinks into, in the
// centre of the screen, while big serif lines ([data-about-lines]) scroll up
// behind it. At the runway's end the pin lets go and the card scrolls away;
// the manifesto follows, centred, then About's two columns.
//
// The card ([data-about-card]) is that end state, whole, in the server HTML:
// no-JS and reduced motion see it as it is, with the whole signature. With JS
// and motion allowed it holds its place invisible until the hero's own photo
// has shrunk onto it (components/hero/useHeroExit.js sets data-landed, and
// hides the hero's layer in the same frame): one photo on screen, never two.
// The signature then draws itself (data-sign: drawing, done; globals.css
// holds it undrawn until then). Its photo has its own alt, as every image on
// the site does; the signature over it is decorative (aria-hidden). The big
// lines repeat the manifesto's words, so they're aria-hidden too.
function AboutCard() {
  return (
    <figure
      data-about-card=""
      className="pointer-events-auto relative m-0 aspect-[4/5] w-(--about-card-w) shrink-0 overflow-hidden rounded-md bg-mist"
    >
      <div aria-hidden="true" className="hero-glow absolute inset-0 hidden dark:block" />
      <img
        src={HERO_PHOTO.src}
        srcSet={HERO_PHOTO.srcSet}
        sizes={HERO_PHOTO.sizes}
        width={HERO_PHOTO.width}
        height={HERO_PHOTO.height}
        alt="Damian De Cruz, with a drawn signature"
        decoding="async"
        draggable={false}
        className="hero-photo absolute inset-0 h-full w-full select-none object-contain object-bottom"
      />
      <Signature data-about-sign="" className={SIGN_BOX} />
    </figure>
  );
}

// COPY DRAFT — Damian approves (the manifesto's own words, as big lines).
const LINES = [
  { text: "Creative", align: "self-start" },
  { text: "technologist", align: "self-end", className: "italic text-electric" },
  { text: "web designer", align: "self-start" },
  { text: "in Colombo.", align: "self-end" },
];

// The big lines behind the card; as outlines (no fill), the copy over it.
function BigLines({ outline = false }) {
  return (
    <div
      aria-hidden="true"
      className={`flex flex-col gap-y-[12svh] pt-[calc(100svh-15rem)] font-display text-[15vw] leading-[0.9] tracking-tight whitespace-nowrap text-ink lg:text-[11vw] ${
        outline ? "[-webkit-text-fill-color:transparent] [-webkit-text-stroke:1.5px_currentColor]" : ""
      }`}
    >
      {LINES.map((l) => (
        <span key={l.text} {...(outline ? { "data-about-line-outline": "" } : { "data-about-line": "" })} className={`block ${l.align} ${l.className ?? ""}`}>
          {l.text}
        </span>
      ))}
    </div>
  );
}

export default function About() {
  return (
    <section id="about" className="relative overflow-x-clip">
      <div data-about-runway="" className="relative">
        <div
          data-about-pin=""
          className="pointer-events-none sticky top-20 z-10 flex h-[calc(100svh-10rem)] items-center justify-center"
        >
          <AboutCard />
        </div>
        <div data-about-lines="" className="relative z-0 -mt-[calc(100svh-10rem)] px-6 pt-6 pb-[45svh] md:px-10">
          <Reveal>
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
              <DecodeLabel as="h2" className="section-label">§ 01 — About</DecodeLabel>
              <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-ink-faint">
                Notes on the maker
              </div>
            </div>
          </Reveal>
          <BigLines />
        </div>
        {/* The same lines again, over the card, as outlines with no fill: where
            a line passes behind the photo, only its outline shows over it.
            Elsewhere the outline sits on the filled line's own edge, in its
            own colour. It covers the runway exactly as the lines do (the pin
            and the lines' negative margin cancel), with the label row's
            height held by an invisible copy. */}
        <div data-about-outline="" aria-hidden="true" className="pointer-events-none absolute inset-0 z-20 px-6 pt-6 md:px-10">
          <div className="invisible flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
            <div className="section-label">§ 01 — About</div>
            <div className="font-mono text-[11px] uppercase tracking-[0.18em]">Notes on the maker</div>
          </div>
          <BigLines outline />
        </div>
      </div>

      <div className="px-6 pt-[12svh] pb-32 md:px-10 md:pb-48">
        {/* COPY DRAFT — Damian approves */}
        <WipeLines
          as="p"
          data-about-manifesto=""
          className="mx-auto max-w-5xl text-center font-display text-4xl md:text-6xl xl:text-7xl leading-[1.1] tracking-tight text-ink"
        >
          I&rsquo;m Damian, a{" "}
          <span className="italic text-electric">creative technologist</span> and freelance
          web designer in Colombo, in my second year of{" "}
          <span className="italic">BSc (Hons) Computer Science</span>{" "}
          at the <span className="italic">Informatics Institute of Technology</span>.
        </WipeLines>

        {/* The columns sit on the 12-column grid, from column 4, in line with the page's other text columns. */}
        <div className="grid grid-cols-12 gap-6">
          <div className="col-span-12 md:col-span-9 md:col-start-4 mt-16 md:mt-24 grid grid-cols-1 md:grid-cols-2 gap-10 md:gap-16">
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
