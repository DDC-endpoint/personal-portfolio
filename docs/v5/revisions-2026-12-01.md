# V5 revisions (Damian, 2026-12-01)

Damian reviewed the finished V5 build on the dev server and asked for these changes. He answered the open choices in four question rounds. This file is the spec for that work; where it conflicts with `design.md`, this file wins.

## 1. Global

- **Desktop navbar, no hamburger.**
  - Desktop (md and up) has no Menu button.
  - The bar reads: `DDC` logo · Home · Work · Services · Privacy · the theme toggle · the "Let's talk →" pill.
  - Phones keep the full-screen menu.
- **One theme.**
  - The ivory ↔ navy chapter switching while scrolling is removed everywhere.
  - The page follows the light/dark toggle only, and the footer card follows the theme too.
  - `data-chapter`, `data-chapter-fixed`, `ChapterBackdrop` and the chapter tokens go.
- **Dark theme.**
  - The page background is `#06142A` (sampled from Damian's screenshot).
  - Raised surfaces (cards, panels) sit one step lighter, so they still read as cards.
  - Text and electric tokens get re-checked for contrast (AA) on the new background.
- **Text effects: one effect per font.**
  - **Serif text** (Instrument Serif) enters with the electric-blue wipe only. There's no glyph noise behind the block: the letters appear as the block passes.
  - **Mono text** (JetBrains Mono) decodes only (glyph scramble, no block).
  - This applies site-wide, the loader included.
- **The cursor mist.** A faint electric trail follows the cursor on every page.
  - It's about half the hero's current strength, so more subtle.
  - It's drawn on a light 2D canvas, so pages without 3D load no WebGL.
  - It's off on touch screens, with reduced motion and in forced colours.
  - In the hero, the existing 3D trail keeps its job (it reveals the in-game headset). The 2D mist doesn't stack on top of it there.
- **Contact.**
  - The Home section § 08 Contact is removed; the footer carries the contact links.
  - "Let's talk" goes to the footer on every page.
  - The footer gets a WhatsApp link beside the email, using `WHATSAPP_LINK` from `lib/site.js`.

## 2. Loader

- The solid electric blob shows a **white JetBrains Mono percentage inside it**, always 3 digits (`001` → `100`, starting at 001, never 000). It uses tabular figures and fixed-width digit cells, so nothing shifts.
- The `LOADING NNN%` line goes. Under the blob: the name, then the status line.
- The name and the status line **decode** (mono rule). The electric wipe from Task 23b is replaced.
- The reload (short) version is otherwise unchanged: the solid blob, the name and status decoding, about 0.8 s.

## 3. Hero

- **Crop.**
  - Head and shoulders, cut at the chest, so the headset reads about 1.4× bigger than today.
  - The soft blurred fade on the sides and bottom becomes a clean cut-out edge. A short, tight fade is allowed only at the very bottom edge where the crop cuts the body.
  - Re-run the hoodie processing (`process-hoodie`) from the original in Downloads. Never commit the original.
- **The headset and visor** re-fit to the new crop. The visor is about 20% bigger than today.
- **Arrival.** After the loader lifts, the photo **rises from below the bottom of the screen** into place (about 1 s, soft ease-out), then the wireframe draws on. This replaces the block-wipe uncover.
- **Exit.**
  - The flying electric block that lands on the About heading is removed.
  - Instead, as you scroll, the photo **eases back into a square card** beside the About text, and a **signature draws over it in electric blue**, tied to scroll: scrolling back up undraws it and the photo grows back.
  - The page adjusts around it (About's layout makes room for the square).
  - The headset scene hides or fades as the photo leaves the hero layout.
  - Reduced motion and no-JS show the final state: the square with the drawn signature beside About, and the hero as today.
- **The signature is designed, not Damian's own.** It must look nothing like his real signature, and the original image must never be copied, traced, committed or given to an agent.
  - It's built from an openly licensed (OFL) script font. The word is "Damian" with a long rising underline flourish, sized to the square card.
  - It's drawn as a single stroked path, animated with stroke-dash (or a mask that follows the stroke order).
  - It's an SVG in the repo with the font's licence noted (CREDITS.md), and it's listed for Damian's gate.

## 4. Home sections

- **Selected Work.** The arc shelf keeps its 3D arc and scroll turn. Cards go back to **16:10 landscape**, at about 55–60% of today's size, so about **three cards sit on the arc at once** on desktop. The phone deck follows the same aspect ratio.
- **Lens.**
  - The drifting collage becomes a **pinned horizontal scroll on a shallow 3D curve**. Scrolling moves the photos sideways along the curve: nearest and largest at the centre, receding in depth toward the edges, and they keep that curve as they leave.
  - Captions stay DOM and readable.
  - The lite and phone layouts follow the same idea flat (a horizontal strip), and reduced motion and no-JS show a static horizontal strip.
- **Contact** is removed (see § 1).

## 5. Case-study pages (`/work/<slug>`)

- **No text over images.** The `h1` title sits above or beside the hero shot without overlapping it (this reverses the Task 24 overlap). No other text overlaps an image on these pages.
- **Mosaic.** Each tilted screen gets a slim browser frame: a top bar with three dots and the page's address, like the desktop frame higher up the page.
- **"Visit live"** becomes a filled electric pill with white mono text `VISIT LIVE ↗` and a hover lift. It's repeated at the end of the media run.
- **Interact District.** The busy "District news" screen in the mosaic is swapped for a cleaner page of the live site, one not already in the mosaic (re-captured and metadata-stripped as usual).

## 6a. Small fixes

- **Lens note card.** The Instagram link `@nothing._.ddc` gets a bigger hit area and a visible pill box. Today it's tiny.

## 6b. `/services`: How it works and the service cards (Damian, second round)

- **§ 02 How it works becomes a four-column step band.**
  - The four steps sit side by side, each with a big serif number, its title and its line of copy (unchanged).
  - One electric line joins them and draws left to right as the section scrolls in.
  - There's no pin and no sticky counter. Phones stack the steps (2×2 or one column), with the line running vertically.
  - Reduced motion and no-JS show the line fully drawn.
- **§ 01 The seven offers become raised cards in a 3-column grid, under two small mono group headings.**
  - The groups: BUILD (01–04) and SEARCH & AI (05–07).
  - Each card holds the mono number, the serif title, the description, the three bullets, and the price with its timeline at the foot.
  - Hover lifts the card with an electric edge.
  - Copy and prices are unchanged.
  - The cards are **compact**: no card fills the screen. Desktop shows a full row of three in one viewport, and phones show one card at a time at a modest height.
- **Arrival.** The cards rise in with the existing stagger (110 ms). The text inside a card appears with its card, with no extra per-card wipe or decode. The section heading follows the site rule.
- The style stays on `/services` only.
- **Recent Work** (below) shows smaller web-page cards: one framed site shot must not fill the page.

## 6. `/services` Recent Work

- **Fix the overlap.** Find what overlaps as you scroll (row shots and text colliding, or a section revealing over another) and fix it at the root.
- **Enhancement.**
  - The browser-framed shot tilts slightly in 3D toward the cursor and lifts on hover (transforms only). It stays still with reduced motion and on touch.
  - Each row's "Visit" link becomes an electric pill, matching the case-study pages.
