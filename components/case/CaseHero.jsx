import WipeLines from "@/components/WipeLines";
import { shotsFor } from "@/lib/caseStudies";
import Enter from "./Enter";
import { ZoomShot } from "@/components/transition/ZoomLink";
import Shot from "@/components/Shot";
import { SIZES } from "@/lib/shots";

// The case study's opening (docs/v5/design.md § 9, ivory): the title as the
// page's h1, above the large site shot with no overlap (revisions R8 reversed
// Task 24's overlap: no text over images; the hero image carries
// data-zoom-target for the page transition's zoom, Task 25), and the meta
// column: Client, Role, Stack, Year and the project's tags, which fade up line
// by line. The shot uncovers through a mask wipe, never glyph noise; arriving
// by a card's zoom (Task 25, its ZoomShot is the zoom's landing) it's simply
// there. data-lcp: the page's LCP, so its wipe's start clip is lifted while the
// curtain covers the page (globals.css, "curtain-covers").
const MONO = "font-mono text-[11px] uppercase tracking-[0.18em]";

export default function CaseHero({ project: p, study: c }) {
  const rows = [
    ["Client", c.client],
    ["Role", c.role.join(" · ")],
    ["Stack", c.stack.join(" · ")],
    ["Year", p.year],
  ];
  return (
    <header data-case-hero="" className="relative overflow-x-clip px-5 pt-28 md:px-10 md:pt-36">
      <div className="mx-auto grid max-w-[1500px] grid-cols-12 gap-x-6 gap-y-8 md:gap-y-0">
        <div className="col-span-12 min-w-0 md:mb-10">
          <WipeLines
            as="h1"
            className="font-display text-[clamp(56px,11vw,168px)] leading-[0.86] tracking-[-0.02em] text-ink"
          >
            {p.title}
          </WipeLines>
        </div>
        <Enter kind="mask" zoom={p.slug} data-lcp="" className="col-span-12 w-[80%] min-w-0 justify-self-center md:justify-self-end md:col-span-9 md:col-start-4 md:row-start-2">
          <div data-zoom-frame="" className="overflow-hidden rounded-md border border-rule bg-mist">
            {/* The <picture> is the zoom's shared element (a block, the
                image's own box); the page's LCP. */}
            <ZoomShot slug={p.slug} hero>
              <Shot
                pictureClassName="block"
                sizes={SIZES.hero}
                data-zoom-target={p.slug}
                src={shotsFor(p.slug).hero}
                alt={`${p.title} website, home page`}
                width={1440}
                height={900}
                loading="eager"
                fetchPriority="high"
                decoding="async"
                className="aspect-[16/10] w-full object-cover object-top"
              />
            </ZoomShot>
          </div>
        </Enter>
        <dl className="col-span-12 grid min-w-0 gap-y-4 md:col-span-3 md:col-start-1 md:row-start-2 md:self-end md:pt-8">
          {rows.map(([label, value], i) => (
            <Enter key={label} kind="rise" delay={i * 90} className="grid grid-cols-[88px_1fr] items-baseline gap-x-4 border-t border-rule pt-3">
              <dt className={`${MONO} text-ink-faint`}>{label}</dt>
              <dd className="text-[15px] text-ink">{value}</dd>
            </Enter>
          ))}
          {p.tags.length ? (
            <Enter kind="rise" delay={rows.length * 90} className="border-t border-rule pt-3">
              <dt className="sr-only">Tags</dt>
              <dd>
                <ul data-case-tags="" className="flex flex-wrap gap-2">
                  {p.tags.map((t) => (
                    <li key={t} className={`${MONO} rounded-full border border-rule px-3 py-1 text-ink-soft`}>
                      {t}
                    </li>
                  ))}
                </ul>
              </dd>
            </Enter>
          ) : null}
        </dl>
      </div>
    </header>
  );
}
