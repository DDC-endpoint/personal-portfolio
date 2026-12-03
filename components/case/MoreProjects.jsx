import WipeLines from "@/components/WipeLines";
import { moreProjects, shotsFor } from "@/lib/caseStudies";
import Enter from "./Enter";
import ZoomLink, { ZoomShot } from "@/components/transition/ZoomLink";
import Shot from "@/components/Shot";
import { SIZES } from "@/lib/shots";

// More projects (ivory): the next two in PROJECTS order, wrapping round. Each
// card is one link to its own case study, a ZoomLink (Task 25: its shot zooms
// into that study's hero), uncovered by a mask wipe.
const MONO = "font-mono text-[11px] uppercase tracking-[0.18em]";

export default function MoreProjects({ slug }) {
  const next = moreProjects(slug);
  // Back from one of these zooms lands every card at once (no late wipe).
  const slugs = next.map((q) => q.slug);
  return (
    <section data-more-projects="" aria-labelledby="more-projects" className="px-5 py-24 md:px-10 md:py-36">
      <div className="mx-auto max-w-[1500px]">
        <WipeLines as="h2" id="more-projects" className="font-display text-[clamp(44px,7vw,110px)] leading-[0.95] tracking-[-0.015em] text-ink">
          More projects
        </WipeLines>
        <ul className="mt-12 grid gap-10 md:mt-16 md:grid-cols-2 md:gap-8">
          {next.map((q, i) => (
            <li key={q.slug}>
              <Enter kind="mask" delay={i * 120} zoom={slugs}>
                <ZoomLink
                  slug={q.slug}
                  href={`/work/${q.slug}`}
                  aria-label={`${q.title}, ${q.year}`}
                  data-hover
                  className="group block outline-offset-4 focus-visible:outline-2 focus-visible:outline-electric"
                >
                  <div className="relative aspect-[16/10] overflow-hidden rounded-md border border-rule bg-[#06142A]">
                    {/* The <img> is the zoom's shot (data-zoom-shot); the
                        <picture> takes the image's box and hover zoom. */}
                    <ZoomShot slug={q.slug}>
                      <Shot
                        src={shotsFor(q.slug).hero}
                        sizes={SIZES.more}
                        pictureClassName="block h-full w-full transition-transform duration-700 ease-out group-hover:scale-[1.02]"
                        alt={`${q.title} website, home page`}
                        width={1440}
                        height={900}
                        loading="lazy" data-near=""
                        decoding="async"
                        className="h-full w-full object-cover object-top"
                      />
                    </ZoomShot>
                  </div>
                  <div className="mt-4 flex items-baseline justify-between gap-4">
                    <h3 className="font-display text-[clamp(30px,3vw,46px)] leading-[0.95] text-ink transition-colors duration-300 group-hover:text-electric group-focus-visible:text-electric">{q.title}</h3>
                    <span aria-hidden="true" className={`${MONO} text-ink-soft`}>
                      {q.year} +
                    </span>
                  </div>
                </ZoomLink>
              </Enter>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
