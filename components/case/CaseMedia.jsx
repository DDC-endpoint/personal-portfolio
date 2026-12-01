import BrowserFrame from "@/components/projects/BrowserFrame";
import { shotsFor, pageUrl } from "@/lib/caseStudies";
import VisitLive from "./VisitLive";
import Enter from "./Enter";
import Mosaic from "./Mosaic";
import PhoneFrame from "./PhoneFrame";

// The media run: the full-width shot (the second page capture,
// when there is one), the second paragraph,
// the desktop and phone frames side by side (only for a project with a phone
// shot) and the tilted mosaic of page shots (only with pages). Images uncover
// through mask wipes. It ends on the second "Visit live" pill. The mosaic's drift is in ./Mosaic.jsx.
// A mosaic screen's address bar: the page's host and path, as the live site
// serves them (no www, no scheme). A fragment that is only a capture hint
// (c.anchors) isn't shown.
const addressOf = (p, c, page) => {
  const u = new URL(pageUrl(p.href, page));
  const path = u.pathname === "/" ? "" : u.pathname;
  const hash = u.hash && !c.anchors?.[u.hash] ? u.hash : "";
  return `${u.host.replace(/^www\./, "")}${path}${hash}`;
};

export default function CaseMedia({ project: p, study: c }) {
  const shots = shotsFor(p.slug);
  const frameShot = shots.mosaic[0] ?? shots.hero;
  // The full-width shot is a page capture the frame doesn't use; with fewer
  // than two pages (ai-studio) there isn't one, and paragraph 2 leads the run.
  const wideShot = shots.mosaic[1];
  return (
    <section data-case-media="" aria-label="The work" className="overflow-hidden px-5 py-20 md:px-10 md:py-32">
      <div className="mx-auto grid max-w-[1500px] gap-16 md:gap-28">
        {wideShot ? (
          <Enter kind="mask" data-wide-shot="">
          <img
            src={wideShot}
            alt={`${p.title} website, page 2, full width`}
            width={1440}
            height={900}
            loading="lazy"
            decoding="async"
            className="aspect-[16/10] w-full rounded-md border border-rule object-cover object-top"
          />
          </Enter>
        ) : null}

        <Enter kind="rise">
          <p className="max-w-[34ch] text-[19px] leading-relaxed text-ink md:ml-[33%] md:text-[24px]">{c.paragraphs[1]}</p>
        </Enter>

        {shots.phone ? (
          <div className="grid grid-cols-12 items-end gap-x-6 gap-y-10">
            <Enter kind="mask" className="col-span-12 md:col-span-8">
              <BrowserFrame domain={p.domain}>
                <img src={frameShot} alt={`${p.title} website, desktop`} width={1440} height={900} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover object-top" />
              </BrowserFrame>
            </Enter>
            <Enter kind="mask" delay={150} className="col-span-8 col-start-3 md:col-span-3 md:col-start-10">
              <PhoneFrame src={shots.phone} alt={`${p.title} website, on a phone`} />
            </Enter>
          </div>
        ) : null}

        {shots.mosaic.length ? <Mosaic shots={shots.mosaic} addresses={(c.pages ?? []).map((page) => addressOf(p, c, page))} title={p.title} /> : null}

        {p.href ? (
          <Enter kind="rise" className="flex justify-center">
            <VisitLive href={p.href} />
          </Enter>
        ) : null}
      </div>
    </section>
  );
}
