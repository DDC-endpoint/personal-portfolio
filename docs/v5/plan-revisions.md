# V5 revisions: implementation plan

**Spec:** [`revisions-2026-12-01.md`](revisions-2026-12-01.md). It wins over `design.md` where they conflict.

**Method:** subagent-driven, as with V5: one implementer per task, a task review, fix rounds, then one whole-branch review of the revisions.

## Global Constraints

**Branch and commits**
- Work on `v5`, with one commit per task (fix rounds add commits). Never push; a push to `main` auto-deploys.
- Commit trailer: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Stage only the files you change. Never use `git add -A` or `git add .`.

**Dev server and tests**
- Next 16 has breaking changes. Read the guide in `node_modules/next/dist/docs/` before touching route, metadata, `Link` or view-transition code. Ignore `next dev` prompts to upgrade.
- Never run `npm run build` while `next dev` runs on :3000.
- The machine is shared with another session's Next servers (ports 31xx). Leave them alone.
- Run Playwright with `--workers=3`, and rerun any known load-flake alone.

**Public repo**
- No secrets, server details, personal email or phone, apart from the public `WHATSAPP` in `lib/site.js`. Scan the staged diff before every commit.
- Images are processed and metadata-stripped.
- **Damian's real signature image must never be read, copied, traced or committed.**

**Design rules**
- Colours: light theme ivory `#F6F6F1`, ink navy `#0B1F3A` and electric `#2563EB`. Dark theme background `#06142A`, raised surfaces one step lighter, and electric `#3B82F6`. No new hues.
- Fonts: Instrument Serif (display), JetBrains Mono (labels, HUD, numbers) and Manrope (body).
- Text effects: serif text gets the electric wipe only, with no noise behind the block. Mono text decodes only. Images and cards never decode.
- Reduced motion: every animation has a still state, and the 3D canvas is never mounted.
- No JS: all text, links and images are in the server HTML. Start states are hidden only under the `js:` variant.
- 3D contracts:
  - One canvas.
  - The layout is decided once per page load from the quick checks, and the frame probe only switches 3D off.
  - The Stage mounts only with a scene.
  - `LayoutAnchor` keeps hash links, reloads and Back on target.
  - Lenis is the only scroll source.
  - DOM fallbacks for every scene.
- Copy drafts are marked `// COPY DRAFT — Damian approves`.

**Verification**
- Every UI task saves headless screenshots (desktop and mobile, light and dark) to the scratchpad and views them with Read.
- Tests update or remove the e2e that describe retired behaviour (chapters, the hero block handoff, the wipe noise, Home Contact) so they describe the new behaviour.

## Review Focus

1. No theme flash or leftover chapter tokens anywhere, including the dark theme on every page and the footer in both themes.
2. The text-effect rule holds site-wide: no serif text decodes, and no mono text wipes.
3. The hero's square-and-signature exit is reversible and lands cleanly, including deep links, reloads and Back below the hero.
4. The Lens horizontal strip and the smaller arc cards keep pins and `LayoutAnchor` correct, and nothing scrolls sideways at page level.
5. The signature looks nothing like Damian's real one, and the original appears nowhere in the repo.

---

### Task R1: One theme, desktop navbar, contact to the footer

**Files:**
- Modify:
  - `app/(site)/globals.css` (remove the chapter tokens and rules; dark theme background `#06142A`, paper one step lighter; check AA contrast);
  - `components/nav/*` (the desktop bar with links and the theme toggle, no Menu on desktop);
  - the footer component (follows the theme, a WhatsApp link beside the email, `id` target for "Let's talk");
  - `app/(site)/page.jsx` (remove Contact from Home);
  - every component with `data-chapter`/`data-chapter-fixed`.
- Delete: `components/ChapterBackdrop.jsx` and `components/Contact.jsx` (only once nothing imports them), and their specs.
- Test: `e2e/nav.spec.js`, `e2e/footer.spec.js`, `e2e/chapters.spec.js` (remove or replace it with a "no colour change while scrolling" test), `e2e/contact.spec.js` (remove or retarget it to the footer), `e2e/home.spec.js`.

**Steps:**
1. Write e2e first, and see them fail:
   - desktop shows Home, Work, Services, Privacy, the toggle and "Let's talk", with no Menu button; phones show the Menu;
   - "Let's talk" lands on the footer from `/`, `/services` and `/work/aloys-travels`;
   - the footer has a WhatsApp link equal to `WHATSAPP_LINK`;
   - the background colour stays the same while scrolling Home in both themes;
   - the dark background is `rgb(6, 20, 42)`;
   - Home has no `#contact` section.
2. Implement.
3. Check that the IsoBoard is still used (by the services Start card). Contact's use of it goes away.
4. Run the specs above plus `transition`, `zoom`, `portfolio`, `work`, `services`, `deeplink` and `stage`.
5. Take screenshots and view them.
6. Commit: `feat(v5): one theme, desktop navbar, contact in the footer`.

### Task R2: One effect per font; the loader's blob percentage

**Files:**
- Modify:
  - `components/WipeLines.jsx` and `lib/wipe.js` (serif: letters appear as the block passes, with no noise resolve);
  - every mono text that currently wipes, which switches to the decode (`DecodeLabel` / `scrambleText`) (audit with grep);
  - every serif text that currently decodes, which switches to `WipeLines`;
  - `components/MorphLoader.jsx`, `lib/loader.js` and the `.morph-loader` CSS.
- Test: `e2e/scramble.spec.js`, `e2e/wipe.spec.js`, `e2e/loader.spec.js`, `tests/unit/wipe.test.js`, `tests/unit/loader.test.js`.

**Steps:**
1. Write tests first:
   - during a heading wipe, no glyph-noise characters appear in serif text, checked by sampling frames;
   - mono labels decode, and no wipe block appears on mono text;
   - the loader blob shows a 3-digit number that matches `/^\d{3}$/`, starts at `001` or above, and ends at `100`;
   - the number's box width is constant across frames (±0.5 px);
   - the `[data-progress]` line is gone;
   - the name and status decode;
   - the reload shows the blob and the decode.
2. Pure helper: `blobLabel(n)` gives `"001"`…`"100"` (clamped, never `"000"`). Add a unit test.
3. Implement. The percentage uses tabular figures and fixed-width digit cells, in white on the blob.
4. Run the specs above plus `hero`, `stage` and `transition`. Then take screenshots (the loader mid-count, a heading mid-wipe, a label mid-decode) and view them.
5. Commit: `feat(v5): one text effect per font; percentage in the loader blob`.

### Task R3: Hero crop, arrival from below, bigger visor

**Files:**
- Modify:
  - `scripts/process-hoodie.mjs` (the chest crop and a clean cut-out edge, from the original in Downloads, never committed);
  - `public/hero/hoodie@*.webp`;
  - the hero layout and arrival code (`components/hero/*`, `lib/heroArrival.js`, `lib/heroPhoto.js`);
  - the headset fit (`lib/headsetFit.js`) and the visor model or material (+20%);
  - `npm run headset-still` re-render if the still changes.
- Test: `e2e/hero.spec.js`, plus the `lib` unit tests for the changed fit and arrival.

**Steps:**
1. Process the new crop and verify there's no EXIF/XMP data.
2. Write tests:
   - the arrival starts with the photo's top below the viewport bottom, then lands within 2 px of its rest box after ~1 s;
   - the headset's fitted width is at least 1.35× the old one at 1440×900 and 390×844;
   - the visor scale is 1.2× the old one;
   - the photo has no blurred side fade (check the mask or CSS).
3. Implement, and re-fit the headset (wireframe, in-game layer and still) to the new crop.
4. Take screenshots (desktop and mobile, light and dark, plus arrival frames) and view them.
5. Commit: `feat(v5): hero crop, arrival from below, bigger visor`.

### Task R4: Hero exit: the square card and a designed signature

**Files:**
- Create:
  - `public/hero/signature.svg`, built from an OFL script font: "Damian" with a long rising underline, as a single stroked path or a stroke-ordered mask; the font name and licence go in `CREDITS.md`;
  - the signature component.
- Modify: the hero exit (`lib/heroExit.js`, `useHeroExit`), About's layout (room for the square), and the removal of the flying block and the `ddc:handoff` wiring that only served it.
- Test: `e2e/hero.spec.js` (the handoff tests are replaced), `e2e/home.spec.js`, `e2e/deeplink.spec.js`, and unit tests for the scroll-to-state mapping.

**Steps:**
1. Never open or use Damian's real signature file. Pick a script font (OFL), set "Damian", and turn it into a path:
   - draw the underline flourish as its own rising stroke;
   - keep it clearly a typeface signature, not a handwriting copy;
   - make it legible at the square card's size.
2. Write tests:
   - scrolling from the top to About moves the photo from its hero box to a square card beside About (aspect 1:1 ±0.02);
   - the signature's draw progress follows scroll and reverses on the way back up;
   - no electric block flies;
   - reduced motion and no-JS show the final square with the full signature;
   - deep links to `#about` and below, reloads and Back all land correctly.
3. Implement, with transforms and clip only on scroll (no layout reads after writes). The headset hides or fades as the photo leaves.
4. Take screenshots and a frame sheet of the exit (desktop and mobile), and view them.
5. Commit: `feat(v5): hero eases into a square with a drawn signature`.

### Task R5: The cursor mist site-wide

**Files:**
- Create: `components/CursorMist.jsx` (a 2D canvas, about half the hero mist's strength, fading trail).
- Modify: the site layout (mount it once).
- Test: `e2e/cursor.spec.js` (new).

**Steps:**
1. Tests:
   - the mist canvas exists on `/services`, `/portfolio`, `/work/*` and `/privacy`;
   - no WebGL context or three chunk is loaded on `/privacy`;
   - it's absent with reduced motion, on touch (a `hasTouch` context) and in forced colours;
   - its rAF loop idles when the pointer has stopped (frames stop after the fade);
   - it doesn't stack over the hero's 3D trail while the hero is on screen.
2. Implement it with pointer events, one rAF loop that idles, a DPR cap and no layout reads.
3. Take screenshots with the pointer moved across a page, and view them.
4. Commit: `feat(v5): subtle cursor mist on every page`.

### Task R6: Selected Work cards at 16:10, about three in view

**Files:**
- Modify: `components/work/SelectedWork.jsx`, `components/work/ArcScene.jsx`, `components/work/ArcDeck.jsx`, `lib/arc.js` (card size, aspect, radius and step so about three cards sit on the arc on desktop) and the textures (16:10 crops).
- Test: `e2e/arc.spec.js`, `tests/unit/arc.test.js`.

**Steps:**
1. Tests:
   - the card aspect is 1.6 (±0.02) in arc, deck and static modes;
   - on desktop the centre card's width is 55–60% of today's;
   - about three cards are visible within the viewport at rest (2.5–3.5 by projected rects);
   - the pin length and `LayoutAnchor` still land.
2. Implement.
3. Take screenshots and view them.
4. Commit: `feat(v5): smaller 16:10 work cards on the arc`.

### Task R7: Lens: a pinned horizontal strip on a curve

**Files:**
- Modify:
  - `lib/collage.js` (a horizontal curve layout replaces the depth fly-through);
  - `components/lens/LensCollage.jsx`, `CollageScene.jsx` and `collageMaterial.js` (keep the halftone develop and `focusMix` where they still apply);
  - the lite and phone layouts (a flat horizontal strip);
  - reduced motion and no-JS (a static horizontal strip).
- Test: `tests/unit/collage.test.js`, `e2e/lens.spec.js`, `e2e/lens-gallery.spec.js`, `e2e/lens-viewer.spec.js`.

**Steps:**
1. Unit tests:
   - `curveLayout(frames)` places frames along x with z = f(|x|), deepest at the edges and nearest at the centre (monotonic);
   - `stripOffset(progress)` moves from the first frame centred to the last frame centred.
2. E2e:
   - scrolling through the pin moves `[data-caption="01"]` left and brings later captions to the centre;
   - the centre frame's projected size is larger than an edge frame's;
   - clicking a frame opens the Viewer, and keyboard access still works;
   - there's no horizontal page scroll;
   - lite, reduced motion and no-JS show a horizontal strip.
3. Implement.
4. Take screenshots (the start, middle and end of the strip, desktop and mobile) and view them.
5. Commit: `feat(v5): Lens as a horizontal strip on a curve`.

### Task R8: Case studies: no text over images, framed mosaic, Visit live pill, new Interact screen

**Files:**
- Modify:
  - `components/case/CaseHero.jsx` (title above or beside the shot, with no overlap);
  - `components/case/Mosaic.jsx` (a browser frame per screen: three dots and the page's address);
  - `components/case/CaseBrief.jsx` and `CaseMedia.jsx` (the filled electric "VISIT LIVE ↗" pill, repeated at the end of the media run);
  - `lib/caseStudies.js` and `scripts/capture-projects.mjs` (swap the Interact "District news" page for a cleaner page of the live site that isn't already in the mosaic);
  - `public/projects/interact-district-3220/page-N.webp`.
- Test: `e2e/work.spec.js`.

**Steps:**
1. Tests:
   - on every `/work/*` page at 1440, 1024 and 390 px, the `h1` box doesn't intersect any `img` box;
   - each mosaic screen has a frame bar showing an address;
   - "Visit live" is a filled electric pill (computed background equal to the electric token) and appears twice;
   - Interact's mosaic no longer includes the news page.
2. Re-capture the one Interact page and check its metadata is stripped.
3. Implement.
4. Take screenshots (Aloys, Interact and ai-studio; desktop and mobile) and view them.
5. Commit: `feat(v5): case-study framing and Visit live`.

### Task R9: /services Recent Work: overlap fix and hover tilt

**Files:**
- Modify: `components/services/RecentWork.jsx`, `WorkRow.jsx` and the related CSS.
- Test: `e2e/services.spec.js`.

**Steps:**
1. Reproduce the overlap at 1440, 1024 and 390 px while scrolling, and find the root cause. Write an e2e that fails on it: no two rows' boxes, and no row and neighbouring section, intersect at any scroll step.
2. Fix the overlap.
3. Make the framed site shots smaller: one row's shot must not fill the page (at most about 55% of the viewport's height at 1440×900). Then add:
   - a hover tilt toward the cursor (max about 6°) with a lift, using transforms only;
   - still states with reduced motion and on touch;
   - "Visit" as an electric pill.
4. Take screenshots (including a hover) and view them.
5. Commit: `fix(v5): services recent work spacing, hover tilt, Visit pill`.

### Task R11: /services offers as grouped cards; How it works as a step band; Lens link box

**Files:**
- Modify:
  - `components/Services.jsx` and the offer card component (grouped 3-column compact cards: BUILD 01–04, SEARCH & AI 05–07; hover lift with an electric edge; staggered rise of 110 ms; the text appears with its card);
  - `components/services/HowItWorks.jsx` (the four-column step band with one electric line drawn on scroll; phones stack with a vertical line; still state fully drawn);
  - the Lens note card's Instagram link (a bigger hit area and a pill box);
  - the related CSS.
- Test: `e2e/services.spec.js`, `e2e/lens.spec.js` (the link box).

**Steps:**
1. Tests:
   - 7 offer cards in two groups (4 + 3) under the two headings;
   - prices and copy still match `lib/services.js`;
   - on desktop, three cards share one row and each card's height is under 60% of the viewport (1440×900); on phones each card's height is under 75% of the viewport;
   - How it works shows four steps in one row on desktop (equal tops ±4 px), with no sticky counter;
   - the line's drawn length grows while scrolling in, and is full under reduced motion;
   - the Lens Instagram link's box is at least 44×44 CSS px (or 44 px tall with padding).
2. Implement.
3. Take screenshots (desktop and mobile, light and dark) and view them.
4. Commit: `feat(v5): services offers as cards, how-it-works step band`.

### Task R10: Visual check and copy pack refresh

1. Re-run `docs/v3/perf-probes/visual-check.mjs` (main vs `v5`, all configs).
2. View every sheet.
3. Fix small breaks, and list the rest.
4. Refresh `docs/v5/copy-review.md` with new or removed drafts and the design calls:
   - the signature for Damian's approval;
   - the removed Home Contact;
   - the new crop.
5. Commit: `chore(v5): revisions visual check and copy pack`.
