import { HUD, STATUS } from "@/lib/site";

// The hero's light game HUD (docs/v5/design.md § 6.1): thin hairlines and
// JetBrains Mono at 11 px in muted ink, laid over the whole hero (above the
// 3D stage's canvas, under the nav's top fade) and click-through.
//   - corner brackets framing the stage;
//   - "P1 · DAMIAN DE CRUZ", top left (it repeats the h1, so it's hidden
//     from screen readers);
//   - "● ONLINE / Building websites", top right, from lib/site.js. The dot
//     is the only HUD element in colour. It replaces the retired nav
//     availability pill;
//   - the "XP ▓▓▓░ LVL 2" bar, bottom left. LVL 2 is year two of the degree,
//     said in its title and accessible name;
//   - the hero's one lede line, bottom right (passed in: it's copy, painted
//     from the first frame, never part of the arrival);
//   - "TAP TO PLAY", at the stage's bottom right, only where there's no
//     hover (phones), motion is on and the stage has a live headset (the CSS
//     in globals.css gates on the stage's data-headset: the lite tier, no
//     WebGL and no JS have nothing to play with). The trail (components/hero/useTrailMask.js) hides it after the
//     first tap: it carries data-hud-hint for that.
// Positions come from the hero's layout tokens (globals.css → "The hero"),
// so the HUD and the stage never drift apart. The arrival
// (components/hero/useHeroArrival.js) finds its parts by their data-hud-*
// attributes: brackets draw in, the labels decode, the bar fills.
const BRACKETS = [
  "top-(--hud-top) left-(--hud-x) border-l border-t origin-top-left",
  "top-(--hud-top) right-(--hud-x) border-r border-t origin-top-right",
  "bottom-(--hud-bottom) left-(--hud-x) border-l border-b origin-bottom-left",
  "bottom-(--hud-bottom) right-(--hud-x) border-r border-b origin-bottom-right",
];

export default function Hud({ lede }) {
  const xp = Math.min(1, Math.max(0, HUD.xp));
  const level = `Level ${HUD.level}: ${HUD.levelNote}. XP ${Math.round(xp * 100)}%`;
  return (
    <div data-hud className="pointer-events-none absolute inset-0 z-[35] font-mono text-[11px] leading-[14px] uppercase tracking-[0.2em] text-ink-faint">
      {BRACKETS.map((cls) => (
        <span key={cls} data-hud-bracket="" aria-hidden="true" className={`absolute size-3 border-ink-faint/60 ${cls}`} />
      ))}

      <div className="absolute top-(--hud-top) inset-x-(--hud-x) flex items-start justify-between gap-4 px-5 -mt-px">
        <p aria-hidden="true" className="whitespace-nowrap">
          <span data-hud-decode="">{HUD.player} · Damian</span>
          <span data-hud-decode="" className="hidden md:inline">
            {" "}De Cruz
          </span>
        </p>
        <p className="text-right">
          <span className="sr-only">
            {STATUS.label}: {STATUS.activity}
          </span>
          <span aria-hidden="true" className="flex items-center justify-end gap-2">
            <span data-hud-fade="" className="size-1.5 rounded-full bg-electric" />
            <span data-hud-decode="">{STATUS.label}</span>
          </span>
          <span aria-hidden="true" data-hud-decode="" className="mt-1 block normal-case tracking-[0.08em]">
            {STATUS.activity}
          </span>
        </p>
      </div>

      {/* Below lg: the lede over the XP bar, under the name; desktop: one row. */}
      <div className="absolute bottom-(--hud-bottom) inset-x-(--hud-x) flex flex-col-reverse items-start gap-3 px-5 -mb-px lg:flex-row lg:items-end lg:justify-between lg:gap-4">
        <div
          data-hud-xp=""
          role="img"
          aria-label={level}
          title={HUD.levelNote}
          className="pointer-events-auto flex shrink-0 items-center gap-2.5 whitespace-nowrap"
        >
          <span data-hud-fade="">XP</span>
          {/* Ten cells: a mask on the still parent cuts the track and the
              fill into segments, so the fill scales without squashing them. */}
          <span
            data-hud-fade=""
            className="relative block h-[5px] w-[72px] [mask-image:repeating-linear-gradient(to_right,#000_0_calc(10%-2px),transparent_calc(10%-2px)_10%)]"
          >
            <span className="absolute inset-0 bg-ink-faint/25" />
            {/* --xp is the fill's one value: the CSS rests on it and the
                arrival (useHeroArrival) reads it to fill to. */}
            <span data-hud-fill="" className="absolute inset-0 origin-left bg-ink-faint" style={{ "--xp": xp }} />
          </span>
          <span data-hud-fade="">LVL {HUD.level}</span>
        </div>
        {lede}
      </div>

      {/* An opaque chip (paper, a hairline rim): it sits over the photo's
          faded edge, so its contrast can't depend on what's under it. */}
      <p
        data-hud-hint=""
        aria-hidden="true"
        className="absolute hidden rounded-full border border-ink-faint/40 bg-paper px-2.5 py-1"
      >
        Tap to play
      </p>
    </div>
  );
}
