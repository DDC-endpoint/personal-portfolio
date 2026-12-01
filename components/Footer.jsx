import { EMAIL, NAV_LINKS, SOCIALS, VERSION, WHATSAPP_LINK, YEAR } from "@/lib/site";
import { cvRequestHref } from "@/lib/contact";
import SocialIcon from "./SocialIcons";
import FooterWordmark from "./FooterWordmark";
import { ScrambleText } from "./Scramble";

// V5 footer (docs/v5/design.md § 5.5, revised 2026-12-01): a rounded card on
// the page's own surround, on every page. One theme: the card follows the
// light/dark toggle like everything else (a raised mist surface with a hairline
// in both). It is the target of every "Let's talk" (id="footer") and carries
// the contact links: the email and WhatsApp side by side. `credit` is an
// optional line (Task 11); nothing renders when it's empty.

const mono = "font-mono text-[11px] uppercase tracking-[0.2em]";
const link = "link-line hover:text-electric transition-colors duration-300";

export default function Footer({ credit = "" }) {
  return (
    <footer id="footer" className="relative bg-ivory px-3 md:px-6 pb-3 md:pb-6 pt-10">
      <div
        data-footer-card=""
        className="rounded-[28px] md:rounded-[40px] border border-rule bg-mist text-ink px-6 md:px-12 pt-10 md:pt-14 pb-8 md:pb-10"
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
              <a
                href={WHATSAPP_LINK}
                target="_blank"
                rel="noopener noreferrer"
                className={`${mono} group inline-flex items-center gap-2 text-ink hover:text-electric transition-colors duration-300`}
              >
                <ScrambleText text="WhatsApp" />
                <span aria-hidden="true" className="transition-transform duration-500 group-hover:translate-x-0.5">
                  ↗
                </span>
              </a>
            </div>
          </div>
          <ul aria-label="Social profiles" className="col-span-12 md:col-span-6 flex flex-wrap md:justify-end content-start gap-3">
            {SOCIALS.map((s) => (
              <li key={s.label}>
                <a
                  href={s.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${mono} inline-flex items-center gap-2.5 rounded-full border border-ink/40 px-4 py-2.5 text-ink hover:border-ink hover:bg-ink hover:text-ivory transition-colors duration-500`}
                >
                  <SocialIcon name={s.label} />
                  {s.label}
                </a>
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
