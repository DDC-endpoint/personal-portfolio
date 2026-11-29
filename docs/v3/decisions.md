# V3 decision log

Every decision made in the V3 design conversation (2026-10-26), with the reason where one was given. "Damian" = decided by the site owner. "Builder's call" = proposed by Claude and not objected to; open to change.

## Intent

- **What V3 is:** keep the existing style and visual direction (light blue palette, Instrument Serif + JetBrains Mono + Manrope, bold motion) and completely upgrade transitions, animations, loaders and content grids; review the whole design; refresh the copy.
- **The first ten seconds (Damian):** visitors should be mesmerised and think "I wonder what more this site has to offer", then scroll and see how well designed and clean a website can be. Two beats: a hook, then proof of craft.
- **Wow moments:** not a single signature moment. Five sections get a wow moment; the rest stay quiet but polished.

## Scope

- **Pages (Damian):** Home and `/services` get V3. The lab (lab.damiandc.com) is untouched.
- **`/services` upgrades (Damian):** shared motion basics (labels decode, link scramble, glyph-dissolve transition, cursor); `§ 03 Recent work` cards become small skeleton browser windows that decode on hover; `§ 02 How it works` steps get the running-stitch thread; `§ 05 Start a project` gets the growing electric contact card.
- **Reduced motion (Damian):** static final state everywhere — no loader, idle, pinning, scramble or growth. Portrait renders as finished ASCII (no lens), Projects is a plain list of decoded screenshots, photos in colour, timeline fully stitched, contact card full width. Everything readable and clickable.
- **Five wow sections (Damian):** Hero, Projects, Timeline, Lens (photo gallery), Contact.
- **Quiet sections:** About, Leadership, Skills, Resume. They get the upgraded motion vocabulary (headings that decode/scramble in, number counters where real numbers exist, cleaner grids) but no spectacle.
- **Headings (Damian):** the mono section label (e.g. `§ 02 — Beyond the Code`) decodes from characters; the big serif title keeps today's line-by-line rise. ASCII stays a seasoning, not everywhere.
- **Skills (Damian):** becomes a **terminal readout** in a **navy terminal panel**: mono prompt `damian@colombo ~ $ ls tools/`, skills type out in ivory and electric, column by column, ending on a blinking cursor.
- **Resume (Damian):** keep as is (Request CV mailto button + copy), plus the shared heading/hover upgrades.
- **Leadership (Damian):** each role's top rule draws left to right, then the text rises.
- **Link hover (Damian):** nav links and mono buttons (e.g. `SERVICES →`) briefly scramble and resolve on hover; serif text links keep the underline draw.
- **Marquee removed (Damian):** the scrolling word ribbon under the hero goes. Reason: "that feels very AI coded."
- **Page transitions (Damian):** glyph dissolve between Home and `/services`. The outgoing page breaks into blue characters, the new page decodes in through the same wave as the hero loader (~0.6s).
- **Delivery (Damian):** phases on a `v3` integration branch; see README.

## Hero

See [`hero-portrait.md`](hero-portrait.md) for the full locked spec. Summary of Damian's calls:

- Portrait in the **right column**; hero copy stays on the left **like the current site** (kicker, DAMIAN / *de* CRUZ., lede, corner metadata, SERVICES button, blobs). The "Currently" line and scroll indicator are removed; see "Builder review answers" below.
- Rendered as **ASCII glyphs**, full face visible at rest (no "mystery" silhouette), finest grid (cell 4), **mono electric blue** (`#2563EB`).
- **Bottom and shoulders fade out** (strong fade, starting around chest level) so it doesn't end abruptly.
- **Loader:** the ASCII wave reveals the whole hero (~2.4s) and replaces today's intro curtain. It plays on the first visit per browser session only.
- **Idle:** slow scan band every 6s + sparse character flicker.
- **Hover:** the site's existing cursor (ring + dot) expands into a **lens** showing the **full-colour photo**, radius ~120px (about 40% on the prototype slider). Thin ring + small `x · y` coordinates; no scrambled edge.
- **Touch:** drag on the portrait moves the lens.
- **Mobile order:** kicker → name → portrait → lede → full-width SERVICES button.
- **Dark mode:** bright electric blue glyphs (`#3B82F6`) on navy.
- **Label** "PORTRAIT · 160 × 130 CELLS" above the portrait stays.
- **Photo:** the ChatGPT-edited studio headshot (navy suit, light blue shirt, navy tie, plain grey background). Publishing a processed, EXIF-free copy is approved.

### Tried and rejected (don't reintroduce)

- **Portrait behind the text / full-hero layout copied from the reference video.** The video was only meant to show the ASCII image style, not restyle the site.
- **Code-character trail across the whole hero** — "it's bad."
- **Dot-matrix style** — glyphs chosen instead.
- **Code-trail hover** instead of the lens — Damian preferred the lens.
- **Muted navy or electric duotone inside the lens** — full colour chosen.
- **Two-tone shading** (electric → navy) — mono chosen.
- **70-step character ramp** — turned the face into a wall of letters.
- **Whole-site dot texture.**
- **Original school-uniform photo** — replaced by the studio headshot (the uniform had a crest and Head Prefect pins Damian wanted out).

## Projects (wow #2)

- **Order (Damian):** 01 This Portfolio · 02 Personal Dashboard · 03 Aloys Travels · 04 Spades Solutions · 05 Danella De Cruz · 06 Kahatagaha Graphite · then upcoming: Interact District 3220, ai-studio.
- **Aloys Travels link:** `https://aloys-travels.com/` (replaces the pages.dev URL).
- **Interact District 3220 (Damian):** client project, `https://www.interactdistrict3220.org/`, site not live yet.
- **ai-studio (Damian):** keep it mysterious: title + "In the works · 2026", no description.
- **Coursework Archive:** dropped (two real upcoming projects beat a placeholder).
- **Upcoming cards:** no links until live. Shown as **generic** skeletons (no unreleased client design in the public repo) that never decode; on hover they scramble and stay skeletons with a "loading… 2026 →" label. When a site launches, flip its status to live and it gets the full treatment.
- **Skeleton previews (Damian):** for live sites, traced from each site's real layout (screenshot the live site, hand-trace nav/hero/cards/footer as a skeleton in the blue palette), so each is recognisable.
- **Motion (Damian):** section pins; scrolling drives a tilted strip of previews diagonally across the viewport (~3 screens of scroll), then releases. Mobile: a vertical stack of full-width level cards with an alternating sideways offset (builder's call, after review).
- **Hover/tap (Damian):** the skeleton decodes through characters into a real screenshot of the site, plus title/year/tags. Click opens the live site in a new tab.
- **Card frame (Damian):** each skeleton sits in a minimal browser window — three dots + the site's domain in a mono address bar.
- **Card label (Damian):** small mono label under each card: number — title — year (e.g. `03 — Aloys Travels — 2026`). Tags and blurb appear on hover.
- **Angle (Damian):** gentle ~12° path from lower-left to upper-right. Cards stay level; only the path is diagonal.
- **Size (Damian):** large — each card ~45% of the viewport width, about two in view (one full, the next arriving).
- **Mobile reveal (Damian):** the card nearest the centre of the screen auto-decodes into its screenshot as you scroll; tapping opens the site.
- **Mouse leave (Damian):** a decoded card dissolves back into its skeleton after a short delay, so the strip returns to its calm blueprint state.
- **Strip end (Damian):** a final "your project next" card — an empty skeleton window whose address bar types out `your-site.com`, with a "Start a project →" link to Contact.
- **This Portfolio card (Damian):** recursive — a skeleton of the V3 hero itself, including a tiny ASCII portrait; on hover it decodes into a screenshot of V3.
- **Builder's calls:** screenshots captured with Playwright from each live site at 1440×900 (top of page), optimised to WebP; keyboard focus behaves like hover (decode) and Enter opens the site; reduced motion = no pinning, a plain vertical list of already-decoded cards.

## Timeline (wow #3)

- **Motion (Damian):** a needle stitches down. As you scroll, a thin thread draws down the timeline; each milestone lights up as the needle passes and its year decodes from scrambled digits.
- **Content:** add a "Began second year" entry — Damian is now in second year.
- **Order (Damian):** flip to **oldest first** (2018 → now) so the needle stitches forward through time and the story ends on the present.
- **Thread (Damian):** running stitch — an electric-blue dashed line like real stitches, led by a small needle head; each milestone gets a tiny cross-stitch × as the needle passes.
- **Scroll back (Damian):** the thread follows scroll both ways (unstitches); milestones above the needle stay lit, those below go faint again.
- **Milestone light-up (Damian):** the year decodes from scrambled digits and the title + description go from faint to full ink.
- *Superseded on 2026-10-27: the running stitch and needle became a circuit with a pinned year counter (see "Timeline circuit"). Order, content, scroll-back and the light-up stand.*

## Lens — photo gallery (wow #4)

- **Layout (Damian, revised twice on 2026-10-26):** a compact mixed-size grid. There are 6 columns of small 3:4 tiles, two 2×2 hero tiles (Sigiriya, Storm light) and a text tile with the Instagram link. Captions appear on hover on desktop. Damian rejected two earlier versions: the big editorial spread ("massive pictures") and the equal five-across grid (wanted mixed sizes that look cleaner). Frame 01's baked-in camera frame stays. Later the same day: full content width, a hairline border + ivory mat on every tile, no zoom or lift on hover, and instead a highlighter line that traces the frame clockwise (Damian). Phones put captions below the photo in the mat, and a tap runs a quick trace before the viewer opens (Damian). **Gallery locked.**
- **Wow:** each photo "develops" from a blue halftone into full colour as it scrolls into view.
- **Viewer (Damian):** click opens a full-screen viewer expanding from the photo's spot; arrow keys / swipe for next, Esc or click to close.
- **More photos (Damian):** delivered 2026-10-26. There are 6 new originals, now in `assets/photography-originals/` (gitignored), for 10 in total. They go through `npm run optimize-photos` (EXIF/GPS stripped) before commit.
- **Halftone (Damian):** round electric-blue dots sized by tone, like a print screen, resolving into the full-colour photo.
- **Replay (Damian):** develops **every time** it scrolls into view; scrolling away returns it to halftone.
- **Photos, order and captions (Damian, 2026-10-26):** 10 photos (4 existing + 6 new), with captions chosen by Damian. Placement was curated by Claude for colour and day/night rhythm. The full table is in `design.md` → Lens.
- **Caption (Damian):** place + month as now (e.g. `Sigiriya, from Pidurangala · May 2026`) plus the frame number.

## Contact (wow #5)

- **Closing moment (Damian):** a small electric-blue tile scales up into a full-width card as you scroll in: big serif line, email + WhatsApp buttons.
- **Card colour (Damian):** electric blue with ivory text.
- **Growth (Damian):** scroll-scrubbed — expands as you scroll down, shrinks back as you scroll up.
- **Card content (Damian):** headline + email and WhatsApp buttons + the pulsing availability badge (`Available · 2026`) + social links (LinkedIn, GitHub, Instagram, Discord) + a live `Colombo · hh:mm` clock.
- **Headline (Damian):** "Got something in *mind*?" (chosen in the copy refresh over "Let's talk." and "Say hello.").

## Copy refresh

- **Do it now (Damian):** Claude drafts tightened copy for every section; Damian approves before build.
- **Audience (Damian):** freelance clients and recruiters equally (keep today's balance).
- **Voice (Damian):** same calm, slightly wry editorial voice, tighter; cut filler, fewer em-dashes.
- **Tooling (Damian):** run the drafts through `/no-ai-slop`.
- **Facts to include:** Damian is now in **second year** of the BSc (Hons) Computer Science at IIT; new upcoming projects (Interact District 3220, ai-studio); Aloys Travels URL change.
- Real copy only, no fake metrics.

## Phase 2 planning (2026-10-27)

- **Pin engine (Damian):** CSS `position: sticky` plus framer-motion `useScroll`, not GSAP ScrollTrigger. It works with Lenis as is and keeps GSAP out of the Home bundle (it stays lab-only).
- **Card decode (Damian):** a glyph-grid canvas over the card. Noise characters sweep in, then clear cell by cell to reveal the screenshot, and the sweep reverses on leave. It uses the same noise set as the hero.
- **Screenshots (Damian):** captured with Playwright at 1440×900 (top of page), with banners dismissed, and converted to WebP. This Portfolio is captured from the V3 hero in local dev, after the curtain. Damian sees the set before it is committed.
- **Merge (Damian):** `v3-phase-2` merges into `v3` locally, like Phase 1. No push.
- **Interact District 3220** returned 404 on 2026-10-27, which is consistent with its upcoming status.

## Phase 2 build rulings (2026-10-27)

- **Screenshot gate deferred, not skipped (builder).** The capture script is committed. The six WebPs stay uncommitted until Damian approves them.
- **Capture prep (builder):**
  - Aloys Travels' hero is a crossfading slideshow, so the capture waits for a slide change, then 2.5 s.
  - The portfolio shot hides the custom cursor and the Next dev badge.
- **Touch activation (builder):** devices ≥ 768 px without hover use nearest-to-centre activation in the strip too.
- **Intro copy now (builder):** "Six projects out in the world, two more on the way…" The old "one more in motion" contradicted the two upcoming cards.
- **Input modality (review fix).** Only keyboard focus scrolls the strip; a click's focus must not move the card away. A Tab press makes focus win over a parked mouse until the pointer moves.
- **Pin gated on JS (review fix).** It is gated on `html.js`, so no-JS visitors get the plain list.
- **The end card counts (builder).** It is a nearest-to-centre candidate, so centring it leaves no project card active, and focusing its link scrolls it into view.
- **Card links (review fix).** Each card link's description is its blurb (`aria-describedby`), so screen readers hear what the project is.
- **Review minors, all fixed at Damian's request (2026-10-27):**
  - The tags and blurb stay while the screenshot does, not only while the card is active.
  - Under reduced motion the skeleton stays under the screenshot, so a failed image still shows it.
  - The pointer hit-test stops while the track is off screen.
  - The track height comes from `STRIP.PIN_SCREENS` (a `--pin-track` custom property).
  - Heights are in `svh`, and the layout reads the sticky viewport's own height, so mobile toolbars don't re-lay out the strip.
  - An e2e test re-hovers mid-dissolve.
  - The decode never starts after unmount.
  - A touch on a fine-pointer device switches to nearest-to-centre until the mouse moves.
- **The EndCard still types into its React-rendered text node (builder).** That is the same idiom as `useScramble` in `Scramble.jsx`, and the domain never changes.
- **"Start a project" scrambles only its letters (Damian).** The arrow sits outside the scramble, like the hero's SERVICES arrow, so the button never changes width.
- **Screenshots approved (Damian, 2026-10-27).** All six are committed with no metadata. Phase 2 is merged into `v3` locally.
- **Lens fade test made load-proof (builder, after the merge).** The Phase 1 test `with the lens off the portrait stops measuring itself` assumed the lens finishes fading within 2 s. Under a busy parallel run it sometimes didn't, and the extra weight Phase 2 adds to Home made that show up. It now polls until the measuring stops (8 s cap). The behaviour it checks is unchanged.

## Phase 3 planning (2026-10-27)

- **Copy now (Damian):** Timeline, Lens and Contact switch to the approved `copy.md` text as they are rebuilt. Phase 4 covers the remaining sections.
- **Head Prefect entry (Damian):** the Timeline gets a new "2024–2025 · Head Prefect" entry at St. Joseph's College, Colombo 10, right after A-Levels.
- **Contact card start (Damian):** a small electric square under the § 08 label that grows right and down into the full-width card.
- **Lens develop (Damian):** timed, about 1.2 s once a tile enters view, replaying each time it comes back into view. *Superseded at the gate: the develop now follows scroll (see "Phase 3 gate fixes").*
- **Builder's calls:**
  - The Contact card grows by `clip-path`, so layout never reflows and the links are always in the DOM.
  - The Lens viewer is a modal dialog with a focus trap. It reuses the site's scroll lock (`body` overflow, as in `Nav`).
- **Plan approved (Damian, 2026-10-27).** He approved `plan-phase-3.md` as written and kept all three of its open calls: the Contact card grows by `clip-path`, the viewer reuses the `Nav` scroll lock, and the Head Prefect entry reads "Led the student body as Head Prefect in the year after my A-Levels." The build starts at Task 1.

## Phase 3 build rulings (2026-10-27)

- **Halftone tone (builder).** The plan's dot formula printed the night photos as solid blue slabs. Each photo is now auto-levelled (2nd–98th percentile), and the largest dot is 0.9 of a cell across, so dots stay round and separate. In dark mode the dots are sized by brightness, so the print reads as a positive on the navy field.
- **Viewer backdrop at 95%, not 90% (builder).** At 90% the nav read through and collided with "Close".
- **Viewer photo `sizes` (builder).** The 3:4 photo is height-bound on landscape screens, so `sizes` says about 62vh there rather than 92vw.
- **Viewer taps close on `pointerup` (review fix).** After a quick touch flick Chrome swallowed the next tap's click, and the viewer wouldn't close.
- **Touch trace keys off the tap (builder).** A tile shows the quick trace when the tap's `pointerType` is touch, rather than on a `(hover: none)` device.
- **Timeline stitch is CSS (builder).** A dashed gradient revealed by `clip-path` from one `--d` property, instead of an SVG line, so no-JS and reduced motion get the full thread from CSS alone. Entries no longer use `Reveal`, which hid them in server HTML; the light-up is the entrance.
- **Contact labels (builder).** The email button shows the address and WhatsApp says "WhatsApp"; arrows sit outside the scramble. The badge is built into the card, because `<Availability>`'s electric dot vanishes on it.
- **Contact growth reaches its end (review fix).** On screens taller than about 1100 px the page ended before the card's top reached 25% of the screen, so the card never opened. The growth now ends at the bottom of the page when that comes first.
- **Focus ring on the card (builder, keyboard pass).** The site's electric ring vanished on the electric card; there it takes the card's text colour, and the pill buttons stay round.
- **Review minors, all fixed (Damian's standing preference):** the caption overlay uses tokens; a resize repaints the halftone at once and resamples once it settles; a hero tile taller than the screen still develops; the Timeline re-measures whenever its list resizes; card text is full ivory, not dimmed.
- **Dark-mode card contrast:** open at build time (about 3.4:1 for the small labels). *Settled at the gate: the card keeps `#2563EB` in both themes (see "Phase 3 gate fixes").*

## Phase 3 gate fixes (2026-10-27)

- **The needle sat off the thread (Damian).** The rule and the thread were pinned by their left edge, so their centres sat 0.5 and 0.75 px right of the needle, dots and cross-stitches. Both are now centred on that axis. Test: "needle, thread and milestones share one axis".
- **The cursor hid behind the open viewer (Damian).** The custom cursor was `z-index: 70` and the viewer `z-100`; with the native cursor hidden, the pointer vanished over the photo. The cursor is now `z-index: 110`, above every layer. Test: "the custom cursor stays above the open viewer".
- **The Lens develop follows scroll (Damian).** The timed develop was a little buggy scrolling in and out; Damian asked for it linked straight to scroll, so photos uncure as you scroll back up. His answers:
  - **Effect:** keep the halftone develop (dots swell and fade, the photo fades in), scrubbed by scroll instead of the 1.2 s timer.
  - **Range:** starts as the tile's top enters the bottom of the screen; full colour when the tile's centre reaches the screen's centre. Every tile finishes, heroes included.
  - **Exit:** pure position. Above the screen a photo stays in colour; it only goes back to dots as it drops back toward the bottom.
  - **Feel:** exact, 1:1 with scroll (Lenis already smooths it), no spring.

  `scrollDevelop` in `lib/halftone.js` maps the tile's position to 0–1; `useDevelop` reads it once a frame on scroll and repaints only when it changes. The `IntersectionObserver`, the timer and `inView` are gone. Tests: the `scrollDevelop` unit tests; "the develop follows scroll both ways", "a photo above the screen stays in colour", "fast scroll leaves every tile matching its position".
- **The dot print sat slightly off the photo (Damian).** The photo was sampled into `ceil(W / 7)` cells stretched across the tile, but the dots were drawn on a fixed 7 px grid, so the print ran up to 7 px past the tile and drifted off the photo toward the right and bottom edges. `dotGrid` now gives cells that span the tile exactly, and the dots are drawn at the centres of the same cells the photo was sampled into. Test: "the dot grid spans the tile exactly".

  That was only part of it, and Damian still saw the offset. The main cause was the sample crop. With `srcset`, `img.naturalWidth` is the photo's CSS size (244 px for a single tile), not the size of the file the screen's density picked (256 px at 100% scaling, 384 px at 125–150%, 640 px at 200%). The crop was worked out in CSS units but applied to the file's pixels, so at 100% the print sat 6 px off, and at 150% it sampled only the top-left of the photo. My earlier screenshots ran at 200%, where it happened to look right. The crop is now worked out on a full-size `ImageBitmap` of the decoded file. Test: "the dot print registers with the photo", at 100% and 150% scaling. It correlates the print's dot density with the photo's darkness and requires the best match within 2 px.
- **Hydration error from a browser extension (Damian).** An extension in Damian's Chrome injected a `<script src="blob:…">` into `<head>` before React loaded. React skips unexpected nodes there unless it can mistake one for one of its own, so it compared the injected script with our JSON-LD script and reported a mismatch. The page now renders no scripts of its own in `<head>`. The theme script opens `<body>` (it still runs before anything paints), and the two JSON-LD blocks close it, escaped the way Next's JSON-LD guide does. Tests: "a script injected into <head> doesn't break hydration" (it injects after every script in `<head>`), and "structured data is still on the page".
- **The Contact card keeps `#2563EB` in dark mode (Damian).** The dark theme's brightened electric (`#3B82F6`) gave the card's light text about 3.4:1, below AA for the small mono labels and the body copy; within the token set, navy text reached only 4.49:1. Damian chose the light-mode electric for the card in both themes, the one place a colour sits outside the tokens (`dark:bg-[#2563EB]` in `Contact.jsx`). Ivory on it is about 4.8:1. The rest of the dark theme keeps `#3B82F6`. Test: "dark mode › card text passes AA on the card".
- **Lens resize test flake (builder).** Under full-suite load a resize step could outlast the 150 ms debounce and add one sample (11 against a cap of 10). The cap is now under 20, still well below the 50 an undebounced resize gives.

## Timeline circuit (2026-10-27)

Damian asked what could replace the running stitch. Five candidates were prototyped in `spike/timeline-rails.html` (decode rail, signal trace, circuit route, halftone thread, pinned year counter). He chose the **circuit with the year counter on the left**:

- **The trace (Damian):** an electric circuit-board track runs down the list with scroll and drains back on the way up. Between milestones it jogs out to a side lane with 45° bends, alternating sides; pads too close for a jog are joined straight. A small glowing square head rides its tip. The shape is `circuitPoints` / `traceAt` in `lib/timeline.js`.
- **Pads (Damian):** each milestone is a contact pad. When the current reaches it, the pad lights and glows, a short track draws out to the entry and ends in a small via, the year decodes and the text goes to full ink. Desktop shows tiny `P01`–`P10` labels left of the pads.
- **Current at rest (Damian):** bright dashes keep flowing along the lit trace even when you stop scrolling, but only while the section is on screen (an `IntersectionObserver` sets `data-flowing`).
- **Year counter (Damian):** the first year of the latest lit milestone, in large serif digits that roll like an odometer, sits under the § 05 label. Under it, the title decodes, then a `06 / 10` count.
  - **Caption is the title only (Damian).** The prototype repeated the year in small text.
  - **Two lines reserved (Damian).** A title that wrapped made the counter jump; the caption now always takes two lines of space.
  - **No progress bar (Damian).** With the circuit beside it, that was two progress bars on screen.
  - **Phones (Damian, on my suggestion):** a compact strip sticks under the header (80 px): year on the left, title and count beside it.
- **Fallbacks:** no JS gets a straight, finished electric line with every pad lit and no head or counter (the bends need measured positions). Reduced motion gets the finished circuit, every milestone lit, no head and no moving current; the counter switches instantly.
- **Builder's calls:** the trace's lit layer is revealed by CSS from `--d`, as the stitch was, and only the head is moved by JS. The pads, tracks and labels are HTML inside each entry, lit by default and kept dark only under `js:motion-safe:`. The counter is decorative (`aria-hidden`), since the list carries every year and title.
- **Open for Phase 4:** `design.md` has `/services` "How it works" reusing the Timeline's running-stitch thread. With the stitch gone, that needs Damian's call: reuse the circuit there, or something simpler.

## Phase 4 planning (2026-10-27)

Phase 4 is planned in [`plan-phase-4.md`](plan-phase-4.md). Damian's answers while planning:

- **"How it works" gets a mini circuit (Damian).** Its four steps sit in one column on the Timeline's circuit, with pads that light as you scroll and flowing current. This settles the open question in "Timeline circuit": the running stitch it was going to reuse is gone.
- **The page transition is its own phase (Damian).** It moves both pages to client-side navigation, so it touches routing, Lenis, the IntroStamp curtain and the hero portrait. It ships as Phase 5, after Phase 4, with its own review and gate.
- **The Skills terminal on phones types one folder at a time (Damian):** `ls tools/code/`, then `design/` and so on, stacked down the panel, at full size with no sideways scroll.
- **Résumé takes the optional fix (Damian):** "Education, coursework and current pursuits, on a single page."
- **Builder's calls in the plan, for Damian to confirm:**
  - The terminal's accent is `#60A5FA`, because neither electric token passes AA on navy.
  - The panel is navy in light mode and dark paper with a rule border in dark mode.
  - The terminal types once per load.
  - Leadership keeps today's rules.
  - The step numbers stay.
  - The recent-work cards activate like Projects.
  - `/services` metadata and Offer JSON-LD stay as they are, while the FAQ JSON-LD is built from the visible FAQ.

**Approved (Damian, 2026-10-27).** He approved the plan and its builder's calls as written. In the same message he added an SEO and GEO upgrade, so the call that `/services` metadata and Offer JSON-LD stay as they are no longer holds. Those changes come from the SEO/GEO audit, are listed in the plan as Task 11, and need his approval before they're built, because they change copy and claims.

## Phase 4 build and review (2026-10-27)

Builder's rulings while building, and the fixes from the fresh review (no Critical findings; every Important and Minor finding fixed):

- **The terminal types faster than the plan said:** 30 ms a command character, 6 ms an output character and 90 ms gaps, instead of 45/12/120. At the plan's speed the phone listing took over 6 s. Both layouts now finish in under 4.5 s (a unit test holds it).
- **The terminal's cursor is a drawn block, not "▍".** The mono face's latin subset has no block glyphs, so the character rendered as nothing.
- **The terminal shows four columns from `lg`, not `md` (review).** Between 768 and about 950 px the columns overlapped and the last one was clipped. Tablets get the folder-by-folder listing.
- **Nothing starts hidden without JS (review, partly pre-existing).** framer-motion server-renders every entrance's start state inline (`opacity:0`, or the hero name below its line mask), and the project cards hid their screenshot, tags and blurb with plain classes. Without JS, most of Home and `/services` was invisible, which is also true of the live site today. A `html:not(.js)` rule in `globals.css` shows inline start states, and a new `nojs:` variant covers the class-based ones. A test checks every text on `/`, `/services` and `/privacy` with JS off.
- **Share cards are static files (review).** HANDOFF's "DO NOT RE-BREAK" rule 2 forbids `opengraph-image` routes, because a dynamic one gave 502s behind nginx and PM2. The cards are `public/og.jpg` and `public/og-services.jpg`, wired through `lib/shareImages.js`, and HANDOFF rule 2 names both files. Footer B replaces HANDOFF rule 5 (`text-right` at all sizes).
- **No BreadcrumbList (review):** `/services` shows no breadcrumb, and the markup only states what the page shows. `alternateName: "DDC"` stays, since "DDC" is in the nav on every page.
- **The `/services` H1 kicker wraps at its dot on phones:** each half stays whole ("Freelance web designer ·" / "Colombo, Sri Lanka").
- **The FAQ's "+" is `aria-hidden`,** so each question's disclosure is named by the question alone.
- **The circuit completes by the bottom of the page** (`reachableEnd`) when its end offset is out of reach (Review Focus 5). It's shared by the Timeline and "How it works".
- **Only the Timeline and "How it works" pin (Damian, at the gate).** The other § labels (About on Home; § 01, § 03 and § 04 on `/services`) had `sticky` wrappers that only pinned where the label column spanned the section; they no longer pin at all. "How it works" is laid out like the Timeline: its label column spans the section, and under the § label the current step's title pins in large serif type, decoding as the current moves (Brief → Design → Build → Launch), with a "02 / 04" count (`components/services/StepCounter.jsx`, his pick of three mock-ups). It's desktop only: Damian dropped the phone strip, which stays the Timeline's.

## SEO and GEO (2026-10-27)

Damian added an SEO and GEO upgrade when he approved Phase 4. A five-part audit ran first; its summary and the work list are in [`seo-geo.md`](seo-geo.md). His answers:

- **Business name: "Damian De Cruz, trading as DDC Web Services" (Damian).** Home stays person-led and `/services` is the business page, which he asked to be curated to match:
  - The hero's identity block reads "DDC Web Services / by Damian De Cruz".
  - The title is "Web Design Services in Colombo | DDC Web Services".
  - The lead gains ", working as DDC Web Services".
- **Build scope (Damian):** technical and schema fixes; titles, descriptions and the `/services` H1; a privacy page with footer links; new share images. Prices and policies don't change.
- **Footer: option B from `spike/footer-mock.html`, centred on phones (Damian).** The three columns stay; the trading name sits under the © line, and Home · Services · Privacy sit under the tagline.
- **Spades Solutions is "Client design · not launched" (Damian).** He'll finish the site later.
- **No Google Business Profile (Damian):** he works online only, which Google's rules exclude.
- **Builder's calls:**
  - The `/services` H1 takes the kicker inside it, reading "Freelance web designer · Colombo, Sri Lanka", so the heading names the service and the place with no visual change. The kicker gains "web designer" for this.
  - No LocalBusiness or ProfessionalService markup, because Google requires a street address and the home address stays private. An Organization "DDC Web Services" carries the business instead.
  - FAQ data uses typographic apostrophes (’) throughout, so the visible FAQ and its JSON-LD stay identical.
- **Server-side items** (`www` → apex redirect, `server_tokens`, lab robots) are Damian's to apply on the VPS. They're listed in `seo-geo.md` without host details. He applied the `www` redirect and `server_tokens off` on 2026-10-27, and both check out (see `seo-geo.md`). The lab's robots and sitemap moved into the repo instead (`proxy.js`), at his request.

## § 03 gets a GitHub contribution card under the terminal (2026-11-29, on `v5`)

Damian asked for a "3D GitHub contribution skyline" and answered four questions: **where** (§ 03 Stack, under the terminal; over a new section after Work, a lab demo first, or About), **data** (a committed snapshot refreshed by a script; over a live GraphQL call with a server token, or a third-party proxy), **render** (WebGL through ogl), and **motion** (a rise wave on scroll-in, a hover tooltip and a stats row; no drag or auto-rotate).

- **The 3D skyline was built, then replaced the same day (Damian: "Make it look like this. not the towers").** His reference was a flat GitHub-style calendar card. The towers (instanced ogl bars, an orthographic camera fitted to the bars, ray picking) were removed before any commit; ogl stays a lab-only dependency.
- **The card (from his reference):** a paper card with a hairline border. "Last 12 months" and the date range (`30 Nov 2025 → 29 Nov 2026`) as mono labels; the total as the headline in the display serif, with "*contributions*." in italic electric (the word links to the GitHub profile); GitHub's grid, a cell a day, Sunday on top, month names over the first week whose Sunday is in the month; today's cell outlined in electric; then a rule, longest streak, current streak, best day (`158 · 28 Jul`) and a Less-More legend.
- **Levels:** 0-4 on a square-root scale of the busiest day (one very busy day shouldn't leave the year pale). Empty days in the hairline colour, then electric at 25, 45, 75 % and the busiest mixed 22 % toward the ink, so it deepens on ivory and brightens on navy.
- **Streaks:** the current streak counts back from the last day, and an empty last day (today, not over yet) doesn't break it, as on GitHub.
- **Motion kept from his answers (Damian: "keep the hover"):** at 40 % in view the week columns fade and grow in left to right (900 ms spread, 500 ms each, ease-out cubic) while the total counts up with them (each day counts in as far as its column has revealed, so both finish together). Hovering a day (mouse only) shows `158 contributions · Tue 28 Jul 2026`. The tooltip is centred over the day but slides sideways to stay 8 px inside the card at the first and last weeks (Damian), flips under the day if there's no room above, and keeps its place while it fades out (`e2e/contributions.spec.js` → "the tooltip stays inside the card at the grid's corners", at 1440 and 800 px). Reduced motion and no JS get the finished card from the server HTML.
- **Phones:** the grid keeps a legible cell size (a 660 px minimum) and scrolls sideways inside the card, starting at the latest weeks.
- **Data:** `npm run contributions` (`scripts/fetch-contributions.mjs`) writes `lib/contributions.json` from GitHub's GraphQL API with `GITHUB_TOKEN` or the `gh` login. The file holds only the username, the first day and one count per day, all public on the profile. Refresh and commit it before a PR to `main`; the live site never calls GitHub.
- Code: `lib/contribCalendar.js` (all numbers, unit-tested in `tests/unit/contribCalendar.test.js`), `components/skills/Contributions.jsx`; e2e `e2e/contributions.spec.js`.

## The portrait's touch lens opens on a hold, so the page scrolls (2026-10-29)

Damian, on his phone: "You can't scroll on mobile because the touch over the portrait activates the lens." The portrait canvas was `touch-action: none` and any touch-down opened the lens, so a finger starting a scroll on it dragged the lens instead.

- **Hold to open (Damian's picks: 300 ms, and the lens fades out on release).** A finger resting still on the portrait for `HOLD_MS` (300 ms, `lib/portrait.js`) opens the lens; one that drifts more than `HOLD_SLOP` (8 px) first, or that the browser takes for a scroll (`pointercancel`), never does. Once held, moving the finger drags the lens and a non-passive `touchmove` keeps the page still; lifting fades it out as before. The `touch-action` rule is gone. A long press shows no browser menu or callout (`contextmenu` is stopped while a hold is pending or held; `-webkit-touch-callout: none`, `user-select: none`). 300 ms sits under Android's own long-press, so the system menu never races it. Mouse behaviour is unchanged.
- Rejected: a lens that parks until tapped (Damian chose the fade), and longer holds (450 ms).
- Tests: `e2e/lens.spec.js` → "a held touch opens the lens and drags it; lifting fades it" and "a touch that moves at once, or that becomes a scroll, never opens the lens". Spec: `hero-portrait.md` → Touch.

## The loader fits the middle panel; the curtain no longer jumps (2026-10-29)

Two curtain bugs (Damian). **The jump:** leaving the 404 for Home, the panels jumped sideways. The curtain is fixed, so it's the viewport's width less the scrollbar: the 404 is too short to scroll (1440 px wide at 1440), Home isn't (1425 px), and the 404's covering curtain hands over to Home's at a different width. **The spill:** on phones and tablets the loader was wider than the middle panel it rides (at 390 px: a 131 px panel under a 150 px blob, a 193 px name and 198 px coordinates), so it crossed the seams and slid over the neighbouring panels as the middle one lifted first.

- **The jump (Damian's pick of three):** `html { scrollbar-gutter: stable }`, so every page keeps the scrollbar's room and the curtain is the same width on both sides of the handover. The 404 shows an empty gutter in the page's background. The engine's clip-path width now comes from the curtain's own width, not `innerWidth` (Chromium's `clientWidth` doesn't count an empty gutter). Rejected: forcing a scrollbar on the 404 (an empty track shows) and sizing the curtain to the whole window. The overlay lock (`lib/scrollLock.js`) now pads by how much the page actually widened, not by the scrollbar's width: its `overflow: hidden` is on `<body>`, and Chromium keeps the gutter for that, so the old padding doubled it and the Lens viewer shifted the page 10 px (`e2e/viewer-backdrop.spec.js` caught it). The 2026-10-28 note below, that Chromium drops the gutter, held for the root's own overflow.
- **The spill (Damian's pick of three):** the loader sits in a box as wide as the middle panel and sizes itself from it with container units (globals.css → `.morph-loader`): the blob is at most 76% of the panel, the count 30% of the blob, the name at most 6.8% of the panel. Desktop is as before. Rejected: a wider middle panel on narrow screens (unequal columns) and vertical type.
- **Narrow panels (Damian: "wrap to 2 lines, ensure the spacing is legible and text is centered"):** below a 230 px panel (phones, and 768-1150 px with five panels) the name stacks as DAMIAN / DE CRUZ at 15 px and the coordinates as N 6.9271° / E 79.8612°, without the slash. Each part is its own span (`lib/loader.js → splitParts`), so the decode still runs left to right across the whole name. A left padding equal to the tracking centres the letters themselves.
- **Tests:** headless Chromium hides scrollbars but keeps the gutter, so the page is 15 px narrower than the window there, as in a real browser. `e2e/transition.spec.js`'s resize check samples the curtain's right edge, not `innerWidth`; the full-width checks in `e2e/services.spec.js` and `e2e/skills.spec.js` measure against the body's width. Ten tests in `transition.spec.js` (Privacy link, modified click, the 4 s fallback, same-page scroll, curtain code failing) and `lens.spec.js`'s resting-pointer test fail on `main` too and are untouched.

## The 404 is server-rendered (2026-10-28)

On the live site, leaving the 404 for Home showed no curtain, and from then on no page change had one (Damian). Cause: with two root layouts, Next can't server-render `(site)/not-found.jsx` behind the `[...notFound]` catch-all, so it sent an empty error shell and React built the page client-side. The layout's pre-paint script never ran, so `<html>` had no `js` (the curtain is `nojs:hidden`) and no `dark` (gate question 7: the 404 was always light).

- **Fix (Damian's pick of two):** `app/global-not-found.jsx`, Next's convention for multiple root layouts (`experimental.globalNotFound`). It renders the `(site)` root layout around the 404 content, so the 404 is server-rendered with the theme, curtain and cursor. The catch-all and `(site)/not-found.jsx` are gone. Rejected: re-adding the classes from a client effect (the 404 would stay a client-rendered error shell).
- **The link home is a full load (Damian: keep the loader beat).** The 404 is its own document tree, so the curtain covers, Home loads under it, the short loader resolves the name and the curtain lifts. Rejected: a session flag to skip the loader.
- **The lab's unknown demos** still get the error shell (the lab has no not-found page). Left for later (Damian).
- **The page title** is "Page not found — Damian De Cruz" (it was Home's). Next adds `noindex`.
- **Tests:** `e2e/notfound.spec.js` checks the server HTML and the theme, and that the curtain shows leaving the 404 and on the next page change. `e2e/transition.spec.js`'s injected page link moved to the bottom right: next dev's tools button sat over it bottom left, and five tests had been timing out on `main`.

## Phase 6 gate fixes (2026-10-28)

Damian's first look at the gate:
- **The portrait flashed finished, then went back to skeleton for its wave** during the curtain's lift ("flickers off from full colour"). Fixed: until the reveal the portrait is skeleton only (`3b4afe0`).
- **The current page's underline overhung the word** (his screenshot of PRIVACY): the trailing letter-spacing. The underline is now trimmed by it (`--trail`), on the nav's current page and its hover.
- **A flicker in the reload curtain:** the seams' resting shadow popped on when scripts took over. The server HTML now paints it from the first frame.
- **The footer's page links are removed (Damian):** the nav carries the pages; the centre column is the tagline.
- **The progress bar stuttered while scrolling (Damian):** the strip re-rendered every card each time the centred card changed. It now re-renders only the two cards involved.
- **The Isometric Board on the electric contact cards (Damian, asked):** Home § 08 Contact and `/services` Start a project. His picks: ivory glass tiles (translucent ivory, ivory edge light, navy shadow), motion as on the 404. Placement (Damian, from `spike/contact-board.html`): **A, beside the text** (above it on phones); B behind, C corner and D bleed were not chosen. Built into both cards: `IsoBoard` gains a `tone` ("page" for the 404, "glass" for the cards) and sizing props.
- **A slight frame drop in the first load's lift:** the reveal re-rendered the hero in a frame already busy with the panels and the portrait's wave. The hero's entrance now runs on animation controls, and the loader unmounts when the browser is idle. Measured on a real GPU, the drops at the reveal are gone; an occasional single missed frame remains about 1.1 s in, where the portrait's wave is densest (its cost predates Phase 6): for the performance pass.
- **Merged to `main` (Damian, 2026-10-28):** Phase 6 merged `--no-ff` into `v3`, then PR #4 merged `v3` into `main` as `da83fc0`, before the performance pass (his call). `v3` was fast-forwarded to the same commit. Gate questions 6-9 (README → "The next step") shipped with the current behaviour.

## Phase 6 build (2026-10-28)

Builder's rulings during the build (Tasks 1–10), for Damian's gate:

- **Numbering:** `PROJECTS` is numbered 01–08 in `/portfolio`'s order; Home's strip numbers its five 01–05 (as the spikes do). The copy (blurbs, tags) is unchanged from `copy.md`: the spikes' shortened blurbs weren't adopted, since the plan says only the listed copy changes.
- **This Portfolio's link** is `/` everywhere (was `#top`); upcoming cards have no skeleton now (was the generic one), since nothing renders it any more.
- **The strip marks `data-settled`** while it glides, and a keyboard focus scrolls it a frame later, after the browser's own focus scroll (otherwise the browser's scroll wins).
- **This Portfolio's full-page capture is taken under reduced motion** (the pinned strip as a plain list), so its preview isn't a tall empty pin.
- **`/portfolio`'s list rows** show the number, name, first tag (none on phones), year and ↗, as the plan says (the decisions entry said "tags").
- **The end card on `/portfolio`** is a wide window (the spike's), not Home's 16:10 one.
- **`/services`' corner label and the privacy heading** now rise as the curtain clears (EagerReveal); `SplitLines` headings in view on arrival wait for the same moment.
- **The first load's cover is the curtain itself** in the server HTML (`data-curtain="intro"`), with the loader as a child of its rider. A late hydration (past 2.5 s) lifts at once. If the curtain's code fails to load, the curtain hides and the page shows.
- **The portrait's 2.5 s lateness rule** is measured from the arrival, not the document, so the wave plays on page changes too.
- **The loader's kind** (full or short) is decided once per document, so React's dev double mount can't read the flag it just set.
- **EagerReveal skips its replay under forced colours** (no curtain there, so the content has been on screen all along).
- **The 404 board's shadow** is ink in light mode and black in dark mode (as the curtain's).

## Phase 6 planning (2026-10-28)

Damian asked for "a few minor changes before the perf pass", which grew into Phase 6: a `/portfolio` page, a four-page nav, a carousel strip on Home, the Isometric Board on the 404 page, and a new loader and page transition. The performance pass moves after it. Answers from four spike pages, all in `spike/` (`strip-carousel.html`, `portfolio-page.html`, `loader-curtain.html`):

**Pages and nav**
- **Four pages in the nav:** Home, Portfolio, Services, Privacy, with the current page marked. The in-page anchors (About, Work, Timeline, Résumé, Contact; and `/services`' Pricing, Process, Work, FAQ) are dropped: sections are reached by scrolling. One shared nav on every page; `ServicesNav` goes.
- **The logo reads "DDC / Damian De Cruz"** (was "DDC / Portfolio ’26"), so it isn't confused with the Portfolio page.
- **Buttons removed:** the hero's SERVICES button (desktop and the full-width phone one), the Services button in the mobile menu, and `/services`' Portfolio button. The hero is the name, the portrait and the lede.

**Home § 04 Selected Work**
- **Five sites and the end card:** Aloys Travels, Danella De Cruz, Spades Solutions, Kahatagaha Graphite, Personal Dashboard. This Portfolio and the two upcoming cards move to `/portfolio` only.
- **Carousel rhythm (variant B):** one card centred at a time, the previous half off the left edge, the next half in from the right, gliding continuously along the 12° path. The strip ends with the end card dead centre and card 05 half out.
- **Cards at 40vw** (were 45vw), capped by height as before.
- **Depth of field:** cards away from the centre shrink (up to 10%), dim, blur (up to about 5 px) and lose some colour.
- **Scroll smoothing on:** the strip eases after the scroll position instead of tracking it rigidly.
- **The skeleton → screenshot decode stays** as it is.
- Compared and not chosen: A (only the end changes), C (dwell + glide), D (depth tunnel), E (a mix of B, C and D).
- A small "All work →" link to `/portfolio` sits beside the section intro.

**`/portfolio`**
- **A compact hero (~45vh):** the count (live / on the way), a one-line title "All work.", one lede line, the filter chips and the view toggle. The first grid row peeks above the fold on desktop.
- **The grid:** every website, live and upcoming, newest first. Chosen over an editorial index and a staggered gallery.
- **Filter chips:** All, Client, Concept, Personal, In progress, with counts.
- **View Morph (from the lab):** a Grid | List toggle; every card glides between tile and row form instead of cutting, and filter changes glide the same way.
- `/services`' "See the full portfolio" and the home strip link here.

**More answers (2026-10-28)**
- **Order on `/portfolio`, newest first (Damian):** Aloys Travels, Danella De Cruz, Spades Solutions, Kahatagaha Graphite, This Portfolio, Personal Dashboard; then the upcoming Interact District 3220 and ai-studio.
- **Home strip order, strongest first (Damian):** Aloys, Danella, Kahatagaha, Spades, Dashboard, then the end card.
- **Categories (as in the demo):** Client: Aloys, Danella, Spades, Interact 3220. Concept: Kahatagaha. Personal: Dashboard, This Portfolio, ai-studio. In progress: Interact 3220 and ai-studio, which also count under their own category.
- **Home § 04 intro:** "Five favourites from a growing shelf. The rest, and what's on the way, is on the portfolio page." with "All work →" beside it.
- **The carousel's centred card is the active one** on every device: it's the sharp card, and it's the one that decodes. A resting pointer, a scroll and a Tab all agree; Tab brings the next card to the centre. (Was: the card under the pointer.)
- **Depth of field on phones is dim + shrink only,** with no blur (the costliest effect on a phone). Desktops get all three.
- **List view rows:** thumbnail, name, tags, year, ↗ (no blurb).
- **`/portfolio` animations (Damian picked these from a list):** a scroll-through preview (resting on a card, or on phones the card nearest the centre, slowly scrolls its full-page screenshot inside the frame and eases back; needs full-page captures); the address bar types the domain as each card decodes; upcoming cards loop a slow skeleton build (paused off-screen); each grid row rises in as it enters, with a capped stagger, and its cards decode as they land; live sites get a slowly breathing green dot in the address bar (upcoming: a static grey dot). Not chosen: a sliding filter chip, an odometer count, depth of field on the grid.

**From the `/portfolio` mock (Damian, 2026-10-28)**
- **No decode on `/portfolio`:** the cards rise in already showing their screenshots ("leave them as is"). The address bar still types as each card lands.
- **The scroll-through preview is slower, "more browsable":** 1.5× the mock's first timing, so 3.9 s minimum and 13.5 s maximum to reach the bottom, a 1.35 s hold, 2.1 s back up.
- **Interact District 3220 launched (Damian, 2026-11-15).** It is a live card (blurb from the site's own description; tags Client Work, Next.js, Nonprofit; a hand-traced skeleton) at the top of `/portfolio` as 01. It replaces Kahatagaha in the home strip in the same slot (Aloys, Danella, Interact, Spades, Dashboard), and joins `/services` Recent work as the second row (tag "Nonprofit site"). ai-studio is now the only In progress card. Spades Solutions relaunched with a dark three-card hero on the same day; its screenshot and skeleton were redone.
- **Grid hover (Damian, 2026-11-15):** on a pointer device, hovering or focusing a linked grid card lifts its window 6 px on a deeper shadow and turns the name electric. The screenshot stays still (Damian dropped a 1.04 zoom the same day). Upcoming cards don't lift. Reduced motion keeps only the colour change.
- **A blue scrollbar (Damian, 2026-11-15):** plain CSS, no package (a JS scrollbar would fight Lenis and the curtain's `scrollbar-gutter`). The page's bar is a slim electric pill on the ivory track, a shade deeper on hover; the tokens recolour it in dark mode. Main site only; the lab keeps its own. Firefox gets the colours without the pill shape, and phones keep their overlay bars.
- **The home stack below md is centred (Damian, 2026-11-15).** Every card has the same width and is centred; the left/right zig-zag (builder's call 3) read as off.
- **Superseded (Damian, 2026-10-30): no scroll-through preview.** Its swap to the full-page capture flashed in the cards, so a live card shows its site's top screenshot only. The full-page captures and `capture-projects --full` are gone.
- **Clicking a card opens the live site** in a new tab; This Portfolio goes to Home (with the curtain); upcoming cards aren't links. Same as the home strip.
- **Grid tiles keep the one-line description.**
- Damian asked to see Home with his curation (`spike/home-curation.html`) before approving the phase.

**From the home mock (Damian, 2026-10-28)**
- **A wider sharp zone:** the centred card "looks sharp at a very small point", so depth of field now has a plateau. A card is fully sharp within ±20vw of the centre (0.4 of a card step), then ramps smoothly to full depth of field over the next 0.6 of a step.
- **No settle:** the strip stays exactly where the visitor stops scrolling (gliding to the nearest card was tried and not chosen).
- **Phase 6 approved (Damian: "No major changes for now. approved.")**, so the plan is written next: [`plan-phase-6.md`](plan-phase-6.md).
- **The plan and all ten builder's calls approved (Damian, 2026-10-28).** The build stops at a visual gate before merging into `v3`.

**404 page**
- **The Isometric Board** (from the lab) goes on the 404 page. Damian skipped the tile-content question: it stays a board, re-coloured to the site.

**First load: the morph loader (replaces the IntroStamp halo and the glyph field)**
- **The name under the blob:** a morphing SVG blob at the centre with the count inside it (Instrument Serif italic, fixed-width digits), "DAMIAN DE CRUZ" decoding under it in **regular-weight** JetBrains Mono (Damian: not bold), and the coordinates under that. A ghost outline trails the morph; at 100% the blob settles into a circle and one thin ring pulses out.
- **The count follows real readiness:** it can't pass 96 until the page is ready (the fonts, and on Home the portrait) and 1.2 s have gone; it always finishes by 2.5 s.
- **It leaves with the curtain:** the loader sits on the curtain's panels and rides the middle panel away when they lift. No tension while it counts (the panels hold still).
- **Full first, short after:** a visitor's first load in a session gets the full loader. Reloads and later direct loads skip the blob and count: the name resolves on the panels and the curtain lifts. **Lab speed throughout (Damian: "keep these timings"), so a reload takes about 1.5 s.**

**Page changes: the curtain (replaces the glyph sweep)**
- **Panels in the page colour, two tones:** ivory and mist (`#EEF4FD`) in light mode, navy and navy-2 in dark mode. Five panels; three on phones.
- **Centre-out:** the middle panel moves first, then its neighbours, then the outer two.
- **Liquid edges with the edge light:** each panel's edges curve with its speed (the trailing edge hangs as it reveals the page), and a 1 px electric line along the moving edges glints with speed: invisible at rest, brightest at full speed. (Damian first said no light, then chose it from the mock: "Yes, edge light on".)
- **Shadow: always (Damian: the first mock's shadow was "abrupt", absent at rest and suddenly there when lifting).** A soft shadow sits on the panels' seams from the first frame (light 10%, dark 38%, 14 px blur), and a moving shadow on the trailing side grows and fades smoothly with each panel's speed (light up to 16%, dark 45%). Strength as in the mock.
- **Lab timing:** in 0.7 s, hold 0.22 s, out 0.85 s, power4 in-out. With the centre-out stagger, a page change takes about 2.7 s (cover 0.94 + hold 0.22 + lift 1.09).
- **The destination's name rides the middle panel** in small vertical mono with an electric dot. A large serif word split across the panels was tried and not chosen.

**Entrances after the lift**
- **Home's name rises and the portrait plays its current wave on every arrival:** first load, reload or page change. This reverses Phase 5's "the hero is already in place on arrival".
- **They start as the panels clear,** while the last panels are still leaving, so there's no empty beat.

## Phase 5 planning (2026-10-27)

Damian's answers while planning the page transition ([`plan-phase-5.md`](plan-phase-5.md)):

- **Top-down sweep (Damian, from the prototype).** `spike/page-transition.html` compared three origins: from the click, from the centre, and a top-down sweep. He chose the sweep: a band of blue characters runs down the screen to cover the page, then runs down again to reveal the new one.
- **About 1.3 s (Damian: "slow ×2").** Cover 0.52 s, hold 0.12 s, reveal 0.64 s, twice the prototype's first timing. This replaces design.md's "about 0.6 s".
- **Every page (Damian).** Links between Home, `/services` and `/privacy`, and the 404 page's link home.
- **Back and Forward decode in only (Damian).** The new page starts covered and the sweep reveals it at the scroll position the visitor left.
- **The hero is already in place on arrival (Damian).** No curtain, no portrait wave, no float-in: the sweep is the only entrance. Reloads keep the curtain.
- **Damian approved the plan and every builder's call (2026-10-27):** "See the full portfolio" → `/#work`; same-page links smooth-scroll; a slow flicker while covered; a 4 s fallback to a normal page load; focus moves to `<main>` on arrival; the reveal waits up to 0.4 s for Home's portrait; reduced motion and forced colours navigate instantly with no veil; idle prefetch of the other pages; GA4's enhanced measurement counts client-side page views (he checks the setting); `cacheComponents` stays off.

### First load: the decode reveal replaces the curtain (Damian, during the build, 2026-10-27)

Damian, mid-build: "Let the initial load itself have the decode fade instead of the curtain. I think that will be more aesthetic." His answers:

- **Every page.** A first load or reload of Home, `/services`, `/privacy` or the 404 page starts covered and the sweep reveals it, so a first load looks like the end of a page change. (The curtain was Home only.)
- **Home keeps its entrance.** After the reveal, the portrait's wave builds and the hero text rises, as they did after the curtain. Arriving by a page change still skips both.
- **The stamp stays.** "DAMIAN DE CRUZ" and the coordinates still resolve from noise in the middle, now over the covered glyph field, before the sweep.
- **Every load and reload,** like the curtain.
- Reduced motion and no JS: no cover at all, as before. Forced colours keeps the plain stamp and its upward wipe, as before, without the glyph veil (builder's call: canvas colours ignore forced colours).

This supersedes "Curtain back, on every reload" (Phase 1 review) for how the cover looks and where it plays; the timing rule (every load) stands.

## Phase 5 build and review (2026-10-27)

Builder's calls during the build (all recorded in the build ledger as rulings):

- **Same-page links are handled by the transition controller,** through a shared Lenis registry (`lib/lenis.js`), not inside SmoothScroll. One listener owns path links; SmoothScroll keeps bare `#…` links. It also works under reduced motion and on pages without SmoothScroll.
- **The 404 page's link home is a plain `<a>`.** A `next/link` navigates by itself, without the veil.
- **Back and Forward return to a scroll position kept per URL** in memory. Next doesn't restore scroll under the veil. The same URL twice in history shares one position.
- **The first-load intro lets the pointer through,** as the curtain did, so a hover under a resting mouse works the moment the page shows. A click on something that isn't a page link during the ~1 s intro lands on the covered page, as it did before.
- **A page link clicked during the intro opens, rather than being dropped:** under the same cover if clicked during the stamp, right after the reveal if clicked during it. (The plan's Task 4b said such clicks were ignored.)
- **Forced colours keeps the plain stamp and its wipe on first load,** since canvas colours ignore forced colours.
- **A hydration later than 2.5 s skips the veil:** the page has been readable for a while.
- **Back while the veil covers, before the next page has committed,** goes to the entry before the current one (as Back during a normal page load does), and the veil reveals that page.
- **`/services`' hero entrance is left unshifted.** It plays under the cover and finishes as the sweep passes. **Gate question for Damian**, as is the stamp's ivory box over the glyph field.

The fresh review found one Critical issue (a failed load of the veil's code left every page link dead until reload), three Important ones (Back during a transition froze the veil and then hard-loaded the page being left; the per-frame full redraw; the Lighthouse gate not yet run) and seven Minor ones. All are fixed test-first, minor ones included, and one more gap found while fixing (a click during the intro's reveal was dropped). The veil now draws only the cells that change, from a glyph atlas, within a 6 ms budget per frame for optional work, and caps and frees its canvas. Lighthouse ended at parity with `v3` (README → "Testing").

## Phase 5 gate changes (2026-10-28)

Damian's first look at the gate: "in the initial load and reload there is a flash of an empty screen which is a bit odd", and the name stamp should sit in "a faded spherical shape in the middle instead of an overlayed square". The flash was the server HTML's plain ivory screen with frozen letters (about 450 ms on the dev server), then the whole glyph field popping in. From the prototype `spike/intro-stamp.html` (shapes: Halo, Clearing, Globe, Lens), he chose:

- **A · Halo.** The square ivory box becomes a soft ivory halo the glyphs fade into, with the name glowing ivory for contrast (`globals.css` → `.intro-stamp`, radius `--stamp-r` = `stampRadius()`).
- **Glow + bloom.** Frame one already shows a faint electric glow around the name, which stays under the halo. The glyph field blooms out from the halo's edge over 0.38 s (`TIMING.bloom`, `bloomAt`) instead of popping in. Builder's call: if the veil arrives late, the reveal waits for the bloom to finish (plus 120 ms), so the halo over the glyphs is always seen.
- **CSS shimmer.** The frozen server-HTML letters flicker (one span per letter, pure CSS) until the decode takes over.
- **The Lens viewer follows the theme, frosted (Damian).** Its backdrop was navy in both themes; it's now the page colour at 80% with a blur (`bg-ivory/80 backdrop-blur-md`: ivory in light mode, navy in dark), with ink-coloured caption and controls.
- **Opening an overlay no longer snaps the page (Damian: "because it causes the scrollbar to disappear the website appears to snap").** `lib/scrollLock.js` replaces the three hand-rolled locks (the viewer, both mobile menus): it gives the scrollbar's width back as body padding and as `--lock-gap`, which the fixed headers and the scroll progress use for their right edge. `scrollbar-gutter: stable` was tried first and doesn't work here: Chromium drops the gutter once the root's overflow is hidden.
- **Last gate fixes (Damian):**
  - The privacy page's email and external links underline their words, not the whole column (`items-start`). The two Google links' ↗ nudges up and right on hover, as "Visit the site ↗" does; the email stays plain, with no arrow (Damian).
  - Closing the Lens viewer on a photo whose tile is off-screen leaves the page where it was: the viewer fades out instead of flying to the tile, and focus returns without scrolling (Damian chose this over gliding to the photo).
  - The electric cards' buttons get a soft tint on hover and keyboard focus: the filled pill softens to 85% so the blue shows through, and the outlined pill gets a 15% wash of the card's text colour.
  - The FAQ questions (`<summary>`) no longer show the pointer finger (`summary` joins the custom cursor's list in `globals.css`), and they get the custom cursor's hover growth (`data-hover`).
  - A softer dark-mode halo was tried (fading over 1.9× its radius) and reverted at Damian's request: the dark halo is the same as the light one.
  - The hero lede is a little wider (Damian): `max-w-lg` (512 px) instead of `max-w-md` (448 px). On large screens it's five lines; from `md` to about 1280 px the grid column was already the limit, so nothing changes there, and it never reaches the portrait.
  - On phones the viewer's arrows sit at the bottom corners of the screen (Damian: "bottom of the screen"), clear of the photo; from `md` they stay beside it.
  - On phones, while the Timeline's year strip is pinned, its background reaches up behind the transparent header (`::before`, shown on `data-stuck`), so no text shows through there (Damian).
  - The viewer's caption is two lines on every screen (Damian): "FRAME 03 · MAY 2025", small and faint, then the photo's name.
- **Merged into `v3` and `v3` pushed to `origin` (Damian, 2026-10-28):** "merge to v3 and push to origin". `v3` is not merged to `main`, so the site isn't redeployed.

## Gate changes (2026-10-27)

Damian's changes at the Phase 4 visual gate:

- **Prices follow the October 2026 research (Damian: "use the suggestions").** Every `/services` price moved, USD now follows one rule (about LKR ÷ 100), and larger builds start from about LKR 250,000. The new starting price (LKR 30,000 / $300) is also in the `/services` meta description, the share card (`public/og-services.jpg`, re-rendered) and its alt text. The research and its reasoning: [`pricing-2026-10.md`](pricing-2026-10.md).
- **The Skills terminal spans the section's full width (Damian).** The label and heading row stays.
- **Recent work is full-width editorial rows (Damian's pick of three mock-ups, `spike/recent-work-mock.html` → A).** Each row is a browser frame with the Projects skeleton → screenshot decode, beside a big italic number, the title, tag, year, blurb and link, swapping sides down the list; phones stack frame over text (`components/services/WorkRow.jsx`). He asked for decode on hover (desktop; phones keep the centred row) and no lift or moving shadow. Then, on seeing it: only the screenshot decodes (not the whole row), "Visit the site" gets the site's link animation (underline draws, arrow nudges, as "See the full portfolio"), and the rows are shorter (a 6-column frame instead of 7). So the row is an `article`, and only the screenshot and the link are links; the screenshot's is a duplicate, hidden from keyboards and screen readers, and focusing the text link decodes its row. The text side always shows, so Spades' "Client design · not launched" tag is always visible, which settles that gate question.
- **The lab host answers its own `robots.txt` and 404s `/sitemap.xml`** (`proxy.js`), instead of a server change.
- **Privacy page: Damian read the draft and approved it.**
- **Performance pass after Phase 5 (Damian).** It runs once Phase 5 is merged, before `v3` → `main`.
- **Merged into `v3` as `24b16d7` (Damian).**

## Phase 1 review (2026-10-27)

- **No scramble on underlined links (Damian).** The nav links and "Services & pricing" already have the underline draw, so they don't also get the ASCII scramble. Only mono buttons scramble.
- **The cursor dot hides inside the lens (Damian).** The dot blended teal over the colour photo.
- **High contrast counts as static (spec).** Forced-colours mode gets the finished portrait, with no loader, idle animation or lens.
- **Curtain back, on every reload (Damian, supersedes "Loader frequency" below).** The live site's `IntroStamp` curtain stays on Home and plays on every load or reload. The portrait's ASCII wave plays as the curtain lifts, also on every load. The hero text floats in as on the live site; the letter decode on the kicker and name is dropped. Only Home ↔ `/services` navigation will use the glyph-dissolve transition, built in Phase 4 as planned.
- **Reduced-motion hydration fix rides with V3 (Damian).** `SplitLines`, `Parallax`, `Timeline` and `ScrollProgress` branched their markup on framer's `useReducedMotion()`, which differs between server and client. The hydration failure rebuilt the page and reset the theme. They now use the hydration-safe `lib/useReducedMotion.js`. The fix ships when `v3` merges to `main`, not as a separate hotfix.
- **A wave nobody can see is skipped (builder's call).** In a background tab or on a landing below the hero, the finished portrait shows instead.

## Builder review answers (2026-10-26)

- **Hero pieces (Damian):**
  - Kept: SERVICES button in its current spot (verified to clear the portrait), the sky-blue blobs, and the name at 13.5vw.
  - Removed: the "Currently" line and the scroll indicator.
- **Portrait placement (Damian):** bottom-anchored, nudged a little left, with responsive sizing. On scroll it drifts and fades with the hero.
- **Dark-mode orb (Damian):** dimmed, because it clashed with the blue glyphs.
- **Mobile SERVICES button (Damian):** shown full width under the lede.
- **Loader frequency (Damian):** first visit per browser session. Otherwise the 0.6 s transition plays and the portrait is already drawn.
- **Gallery photos (Damian):** more coming before Phase 3. They were delivered the same day, so the gallery is designed around the real set of 10.
- **Upcoming project cards (Damian):** generic skeletons, so no unreleased client design is published.
- **Builder's calls:**
  - Mobile Projects uses an alternating sideways offset instead of a tilted path.
  - The `/services` steps become one column for the thread.
  - Page transitions use client-side navigation with a persistent overlay.

## Builder's calls so far

- **Custom canvas renderer, not the `ascii-reveal` npm package.** The package is v0.3, three weeks old, single maintainer, and has no hooks for the palette, the lens, or dark mode.
- **Hero text stays in the server HTML** under the loader, so LCP is unaffected (see the 2026-07-18 perf pass: mobile LCP floor is fonts).
- **Reduced motion:** see Scope. The static final state is now specified per section.

## Status and next step (continue here)

As of 2026-10-28, all six phases, the Timeline circuit and the SEO/GEO upgrade are merged into `v3`, and `v3` is merged to `main` (PR #4, `da83fc0`). The performance pass is next. The bullets below are the record from 2026-10-27. [`README.md`](README.md) has the full status, what each phase built, the next step, and how to test.

- **Approved:** Damian approved [`design.md`](design.md) on 2026-10-26. His later revisions are in "Phase 1 review (2026-10-27)" above; where they conflict with older entries, they win.
- **Next:** build [`plan-phase-5.md`](plan-phase-5.md) (the page transition, approved 2026-10-27) from Task 0, built on `v3-phase-5` (native inline execution, one fresh reviewer at the end) and merged into `v3` locally on his approval. Then the performance pass, then `v3` → `main`.
- **Superseded:** "Loader frequency" (first visit per session) is replaced by the curtain on every reload. The page transition still covers Home ↔ `/services` navigation, but not reloads.
- **Builder's calls, all 10 confirmed by Damian on 2026-10-26** with the design approval (they are listed in `design.md`):
  1. Custom canvas renderer for the portrait, not `ascii-reveal`.
  2. Client-side page transitions with a persistent overlay, which also cover links like `/#work`.
  3. Mobile Projects uses an alternating sideways offset. (Superseded 2026-11-15: centred.)
  4. `/services` "How it works" becomes one column.
  5. Project screenshots are WebP captures at 1440×900.
  6. Keyboard focus decodes a project card, and Enter opens the site.
  7. The timeline thread runs on the left edge on mobile.
  8. Nav, scroll progress bar and footer keep their current form.
  9. Lighthouse mobile scores show no regression against `main` (measured on production builds).
  10. If photos are late, Timeline and Contact come before the Lens. This is moot now that the photos are in.
