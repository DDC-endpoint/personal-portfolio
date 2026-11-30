import { EMAIL, NAV_LINKS, SOCIALS, VERSION, YEAR } from "@/lib/site";
import { cvRequestHref } from "@/lib/contact";
import FooterWordmark from "./FooterWordmark";

// V5 footer (docs/v5/design.md § 5.5): a rounded navy card on an ivory
// surround, on every page. The surround is data-chapter-fixed="ivory" and the
// card data-chapter-fixed="navy", so neither follows the page's chapter
// (lib/chapters.js); neither is counted as a chapter. `credit` is an optional
// line (Task 11); nothing renders when it's empty.

const mono = "font-mono text-[11px] uppercase tracking-[0.2em]";
const link = "link-line hover:text-electric transition-colors duration-300";

export default function Footer({ credit = "" }) {
  return (
    <footer data-chapter-fixed="ivory" className="relative bg-ivory px-3 md:px-6 pb-3 md:pb-6 pt-10">
      <div
        data-chapter-fixed="navy"
        className="rounded-[28px] md:rounded-[40px] bg-ivory text-ink px-6 md:px-12 pt-10 md:pt-14 pb-8 md:pb-10"
      >
        <FooterWordmark>Damian De Cruz</FooterWordmark>

        <div className="mt-10 md:mt-14 grid grid-cols-12 gap-x-6 gap-y-10">
          <div className="col-span-12 md:col-span-6 flex flex-col gap-8">
            <nav aria-label="Footer">
              <ul className={`${mono} flex flex-wrap gap-x-6 gap-y-3 text-ink`}>
                {NAV_LINKS.map((l) => (
                  <li key={l.href}>
                    <a href={l.href} className={link}>{l.label}</a>
                  </li>
                ))}
              </ul>
            </nav>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
              <a
                href={cvRequestHref()}
                className={`${mono} inline-flex items-center gap-3 rounded-full border border-ink px-5 py-3 text-ink hover:bg-ink hover:text-ivory transition-colors duration-500`}
              >
                Request CV <span aria-hidden="true">→</span>
              </a>
              <a href={`mailto:${EMAIL}`} className="text-base text-ink-soft link-line hover:text-electric transition-colors duration-300">
                {EMAIL}
              </a>
            </div>
          </div>
          <ul className={`${mono} col-span-12 md:col-span-6 flex flex-wrap md:justify-end content-start gap-x-6 gap-y-3 text-ink`}>
            {SOCIALS.map((s) => (
              <li key={s.label}>
                <a href={s.href} target="_blank" rel="noopener noreferrer" className={link}>{s.label}</a>
              </li>
            ))}
          </ul>
        </div>

        <div className={`${mono} mt-12 md:mt-16 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 text-ink-faint`}>
          <span>© {YEAR}</span>
          {credit ? <span className="normal-case tracking-normal text-[12px]">{credit}</span> : null}
          <span className="normal-case">{VERSION}</span>
        </div>
      </div>
    </footer>
  );
}
