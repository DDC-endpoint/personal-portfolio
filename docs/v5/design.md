# V5 design: the full overhaul of damiandc.com

Status: draft for Damian's approval (2026-11-30). Research behind it: [`research.md`](research.md). V3's design, which V5 replaces section by section: [`../v3/design.md`](../v3/design.md).

## 1. Intent

V5 lifts damiandc.com to the level of the reference sites Damian picked: itsoffbrand.com, landonorris.com, and the Off+Brand case-study page `itsoffbrand.com/our-work/steven-com`. It also uses motion ideas from four Instagram reels, recorded in `research.md`.

The model is Lando Norris's site: **a person as the brand**. That site has one signature idea (a portrait wearing a wireframe helmet, plus a lime signature), big reveals, and transitions that carry you into the content instead of cutting to it. V5 does the same with Damian's own identity:

- **The portrait:** Damian in a navy hoodie, wearing a 3D wireframe **gaming headset** drawn in electric blue, with a light game HUD around him. It speaks to his love of PC games (the Timeline already has "2020 — Video games as a hobby").
- **The cursor:** an electric cursor-block that writes the headings, erases the hero and carries you into the next section.
- **The chapters:** the page eases between ivory and navy as you move through it.

Why: the site is Damian's shop window as a freelance web designer. Visitors judge his craft by the site itself. V3 is solid but reads as a well-made template. V5 should feel like a studio-built site.

**Success:** a visitor on a phone or laptop gets the "this person builds sites like the ones I admire" reaction within the hero, and the site still meets the October perf standard after the perf pass on `v5`.

## 2. Goals, non-goals, anti-goals

**Goals**
- A hero that is unmistakably Damian: the photo, the 3D headset, the HUD and the giant name, with a Lando-style hover reveal that plays by itself on phones.
- One motion language across the site: the electric cursor-block wipe for headings, and mask or block wipes for images and cards.
- Selected Work as a 3D arc shelf. Clicking a project zooms into its own case-study page (`/work/<slug>`).
- A new `/portfolio`, new project pages, and the V5 nav, menu and footer on every page.
- Works on phones as a first-class layout, not a squeezed desktop.

**Non-goals**
- No Immersive-Garden-style 3D world. 3D is used in exactly three places: the headset, the arc shelf and the Lens collage.
- No new colours or fonts: ivory, navy and electric `#2563EB`; Instrument Serif, JetBrains Mono and Manrope.
- No change to the lab subdomain (`lab.damiandc.com`), prices, services copy, or structured-data strategy beyond what this doc lists.

**Anti-goals** (it fails if any of these happen, even when everything technically works)
- **Clutter.** The hero carries only the face with the headset and the giant name. Everything else stays small.
- **Glyph reveals on images or cards.** Glyph noise is for text only (Damian, 2026-11-30).
- **A site that stutters on a mid-range Android phone.** The perf pass must be able to bring it to the October standard without redesigning.
- **Content hidden from search engines, keyboard users, or visitors without JS or WebGL.**

## 3. Constraints

- **Stack:** Next.js 16.4 (App Router, Turbopack), React 19.3, Tailwind 4.3, framer-motion 14.6, GSAP 3.15, Lenis 1.3. Next 16 has breaking changes, so read `node_modules/next/dist/docs/` before writing code.
- **New dependencies:** `three`, `@react-three/fiber` (the major version that supports React 19) and `@react-three/drei`. Check the exact versions against React 19.3 before installing.
- **Public repo.** The CLAUDE.md "never commit" rules hold:
  - The hoodie photo original stays in Damian's Downloads folder. Only the processed, metadata-free cut-out is committed.
  - Any future upcoming client work gets no page, no screenshots and no copy beyond its /portfolio card.
- **Static share images only** (HANDOFF rule 2). No `opengraph-image` routes; they gave 502s behind nginx.
- **Reduced motion everywhere.** Every animation has a still state.
- **Perf rules** (`docs/v3/perf-2026-10-29.md`) apply to the perf pass at the end. The guardrails in § 7 are designed in from the start so that pass doesn't turn into a rewrite.
- **Branching:** everything is built on `v5` and launched to `main` in one PR (see § 4). Never run `npm run build` while `next dev` is running. Ask before opening a headed browser.

## 4. Approaches considered

1. **Phased rebuild, each phase to `main` by its own PR.** Problems surface early and the live site improves every few days. It means a mixed site for a while, e.g. the new nav over old sections.
2. **One branch, one launch.** All of V5 is built on `v5` and merged once. Visitors never see a half-V5 site. The cost: a long-lived branch, one big review, and perf problems found late.
3. **Add react-three-fiber for real 3D** instead of CSS 3D. Real depth, lighting and bending, at a cost of roughly 150 KB+ of JS and WebGL on phones.

**Damian picked 2 + 3:** one branch, one launch, with react-three-fiber. The perf pass runs on `v5` before the launch PR.

**Consequences:**
- **Live fixes during the build:** CLAUDE.md's "keep `v5` level with `main`" can't be a fast-forward while V5 is in progress. Any live fix goes to `main` from its own branch, and `main` is then *merged into* `v5`. After launch, `v5` and `main` are level again.
- **3D covers the headset, the arc shelf and the Lens collage** (Damian chose option c). Everything else stays DOM/CSS.

## 5. Global systems

### 5.1 The motion language

| Thing | Reveal |
|---|---|
| Headings and statement lines | **Cursor wipe.** An electric block (about cap height × 0.6 em) travels left to right along each line. Characters behind it land as noise glyphs and resolve to the real letters within about 300 ms. Lines stagger about 120 ms apart. Plays once on entering the viewport. |
| Mono labels | The existing `DecodeLabel` (text, so glyphs are fine). |
| Images, cards, panels | **Block or mask wipe, no glyphs.** An electric block sweeps across and leaves the image behind it, or the image rises behind a mask edge. Staggered in groups. |
| Page changes | The flat curtain stays for normal links. Card → project page uses a shared-element zoom (§ 5.4). |

**Building it:**
- The cursor wipe is one primitive, `WipeLines`, built from the existing `SplitLines` and `lib/decode.js`.
- The real text is in the server HTML. The start state is hidden only under the `js:` variant, so no-JS visitors and crawlers see the text.
- With reduced motion, the text is simply shown.

**Removed from V3:**
- The project-card decode: `useCardDecode`, `lib/cardDecode.js` and the hand-traced `skeletons.jsx`.
- The ASCII hero portrait: `HeroPortrait`, `portraitRenderer`, `portrait.worker`, `lib/portrait.js` and the `mini-portrait` script.
- Delete their tests along with them.

The Lens halftone "develop" stays. It is a dot screen, not glyphs, and Damian approved keeping it.

### 5.2 Chapter colours

The page eases between ivory and navy as you scroll:

| Chapter | Colour |
|---|---|
| Hero, About | ivory |
| Selected Work, Skills, Timeline | navy |
| Lens | ivory |
| Contact | navy |
| Footer | ivory under it, so the navy footer card reads (my call) |

- Sections carry `data-chapter="ivory|navy"`. A fixed backdrop eases its colour across each boundary as it crosses the middle of the viewport.
- Text tokens switch with a scoped class that remaps the `--c-*` tokens, the same way `.dark` does today. Text and rules change colour at the same time as the backdrop.
- **Dark theme (my call):** the base is already navy. "Navy" chapters use a deeper ink, about `#06142A`, with the same electric accents, so the chapter shift still reads without flashing bright.
- **Other pages:** chapters exist on Home only. `/portfolio` and `/work/*` use them per section, as noted below.

### 5.3 Nav and menu

```
DDC                                  Work · Services   [Let's talk →]   ☰
```
- **Desktop nav:** "DDC" on the left. On the right, "Work" (→ `/portfolio`), "Services" (→ `/services`), a "Let's talk →" pill (→ `/#contact`), and a menu button.
- **Phones:** "Work · Services" move into the menu. The bar keeps DDC, the pill and the menu button.
- **The menu:** a full-screen navy overlay. Its large links (Home, Work, Services, Privacy) wipe in with the cursor wipe. Below them: socials, the business email, and the theme toggle with its ink-flood transition (my call, so the nav stays clean).
- **The menu's behaviour:** it traps focus and closes on Esc, and the button's label changes to "Close".
- **Retired from the nav:** the `Availability` pill. The hero's "● ONLINE" status replaces it.
- **Kept:** the scroll-progress bar.

### 5.4 Page transitions

- **Normal links:** the curtain (`components/transition/`, `lib/curtain.js`) stays as it is.
- **Card → project page:** a shared-element zoom built on React 19.3's `<ViewTransition>` with a shared `name` (`project-<slug>`). In Next 16 navigations are transitions, so it needs no setup (`node_modules/next/dist/docs/01-app/02-guides/view-transitions.md`). This navigation skips the curtain.
- **Back:** the page shrinks back into the card.
- **Arc shelf cards are WebGL planes, not DOM.** On click, a DOM `<img>` of the same screenshot is placed exactly over the card's on-screen rectangle and the plane is hidden. That `<img>` carries the view-transition name. On Back, the shelf restores its rotation so the target card is in the centre before the transition runs.
- **`/portfolio` and Recent Work cards** are DOM, so they carry the name directly.
- **Fallback:** browsers without view transitions get the curtain.
- **ThemeToggle:** it already uses `document.startViewTransition`. It must keep working alongside React's `<ViewTransition>`; check that the two don't interfere.

### 5.5 Footer

```
╭─────────────────────────────────────────────────────────────╮
│  Damian De Cruz                     ← giant serif wordmark  │
│  Home · Work · Services · Privacy      LinkedIn · GitHub ·  │
│  [Request CV]  hello@damiandc.com      Instagram · Discord  │
│  © 2026                                            v:05     │
╰─────────────────────────────────────────────────────────────╯
```
- **The card:** a rounded navy card on ivory, used on every page.
- **The wordmark** rises behind a line mask.
- **Request CV** (the existing `mailto:` from `Resume.jsx`) moves here. The Résumé section leaves Home.
- **Contact details:** the email and socials come from `lib/site.js`.

### 5.6 The loader's text (Damian, 2026-11-30)

The curtain itself, and the page-name labels it shows on normal link clicks, stay as they are (§ 5.4). The change is limited to the morph loader on the first load and the reload.

- **The blob is solid.** Its fill goes from 7% to 100% electric (the theme token, so `#3B82F6` in the dark theme). The ghost outline and the settle ring stay.
- **No number in the blob.** Load progress moves to a small HUD line under the text, such as `LOADING 074%`, in JetBrains Mono. The curtain still waits for 100 before it lifts.
- **The words switch to the HUD voice.** The name stays. The coordinates make way for the hero's status, read from `lib/site.js` (`HUD.player`, `STATUS`), so the two never disagree. For example: `P1 · ONLINE — BUILDING WEBSITES`.
- **The electric wipe replaces the scramble.** The name and the status line arrive with the same cursor wipe the V5 headings use, not glyph noise.
- **The reload is fuller.** Later loads in the same tab show the solid blob as well. It settles quickly while the name and status wipe in, in about 0.8 s. The reload has no progress line.

## 6. Home

New order: Hero → About → Selected Work → Skills (+ GitHub card) → Timeline (with Leadership) → Lens → Contact → Footer. The `Leadership` and `Resume` sections are removed as standalone sections.

### 6.1 Hero

**Assets**
- **The photo:** "Calm Portrait in a Navy Hoodie.png", 1122×1402, in Damian's Downloads folder. It's front-on, both ears show and the background is plain light grey.
  - Its C2PA credentials say it was made with ChatGPT. It has no GPS.
  - Cut out the background and export WebP with alpha. Strip all metadata; `sharp` strips by default.
  - Two sizes, about 1000 px and about 640 px wide, at `public/hero/hoodie@{1000,640}.webp`. Extend `scripts/process-portrait.mjs`; the original stays outside the repo.
- **The suit headshot `public/hero/portrait.webp` stays** only as the Person image in `lib/structuredData.js`. It no longer appears on the page.
- **Swap the preload:** the old `<link rel="preload" … as="fetch">` for `portrait.webp` becomes an image preload for the hoodie cut-out.

**Layout, desktop**
```
DDC                       Work · Services   [Let's talk →]   ☰
 ┌ P1 · DAMIAN DE CRUZ                        ● ONLINE      ┐
                         ╭──────╮             Building websites
                        ╭┤ face ├╮   ← 3D headset
                        ╰┤      ├╯
   DAMIAN               ─┘hoodie└─              DE CRUZ.   ← giant serif behind
 └ XP ▓▓▓▓▓▓▓░░ LVL 2     Creative technologist · Colombo ┘    the shoulders
```

**Layout, phone (390 px)**
```
DDC                 [Let's talk] ☰
P1 · DAMIAN           ● ONLINE
        ╭──────╮
       ╭┤ face ├╮   photo ≈ 55% of the screen height
       ╰┤      ├╯
        ─┘    └─
DAMIAN
DE CRUZ.
XP ▓▓▓▓▓░░ LVL 2
```

**Elements, and only these**
- **The photo** cut-out, bottom-anchored and centred.
- **The giant name:** "Damian / *De* Cruz." in Instrument Serif uppercase, with "De" italic and electric as today. It is the `<h1>`. On desktop it spans the width behind the shoulders, so the photo overlaps it. On phones it stacks on two lines under the photo.
- **The 3D headset** (below).
- **The HUD**, in thin hairlines and JetBrains Mono at about 11 px, in muted ink:
  - corner brackets framing the stage;
  - the "P1 · DAMIAN DE CRUZ" tag, top left;
  - the "● ONLINE — Building websites" status, top right. The dot is the only HUD element in colour. It replaces the nav's Availability pill and reads from `lib/site.js`.
  - the "XP ▓▓▓░ LVL 2" bar, bottom left. It fills on arrival. "LVL 2" is year two of the degree, explained in its `title`/`aria-label`.
- **One short lede line**, bottom right (e.g. "Creative technologist · Colombo"). It's painted from the first frame, as V3's `EagerReveal replay={false}` is.
- **LCP:** the hoodie `<img>` will be the LCP element, not the lede, because it's far larger. V3's portrait was a canvas, which never counts. So the photo must be preloaded with `fetchpriority="high"`, sized with `srcset`, and present in the server HTML. The arrival's block wipe must not delay its first paint: the image paints under the curtain, and the wipe only uncovers it.
- **Removed:** the coordinates and index corners, the role kicker and the blue blobs. The HUD replaces them.

**The headset (3D)**

Modelled on Lando Norris's hero; the frame-by-frame analysis is in `research.md` → "Lando hero, frame by frame". Damian's picks are from 2026-11-30.

- **The model:** an over-ear gaming headset with a boom mic. Use a free-licence glTF model (credit it in the footer or the README if the licence asks), or build one from primitives if no good one exists.
- **Two renders of the same model, in exact register:**
  - **The wireframe (always shown):** thin edge lines in faint navy-grey ink, about 25% opacity. Edges, not a triangle wireframe, so it reads as clean lines. Colour is saved for the reveal (Damian).
  - **The "in-game" headset (shown only inside the trail):** a real product look. Matte black with soft studio shading, RGB rings on the ear cups, and a small DDC logo on each cup, playing the part of Lando's livery (Damian).
  - **The ring colour stays on brand** (Damian): electric blue with a white-hot core. No other colours and no rainbow cycle.
- **Holographic visor (Damian, 2026-11-30; removed by Damian 2026-12-03, `6567a77`):** a slim one-piece visor across both eyes, like an AR or game-HUD visor, on the same model as the headset. The headset has no visor now, in the model, both layers and the still.
  - **At rest** it's faint wireframe lines, like the headset.
  - **Inside the trail** it turns holographic: clear blue-tinted glass with a soft sheen and glowing electric edges, and nothing printed on it.
  - **Your eyes stay clearly visible** through it. Keep the tint light, about 15–20%.
  - **The idle scan** passes over it too.
- **The fit:** positioned and scaled by hand to sit on the head in the photo: the band over the hair, the cups over the ears, the mic towards the mouth. Tune it per breakpoint.
- **Hiding the back:** an invisible head-shaped stand-in writes depth only, so the back of the band hides behind the head.
- **The headset never moves.** The photo can't turn, so a turning headset would break the fit. Lando's helmet stays fixed too. Its life comes from the scan, the trail and the ghost loop.
- **The idle scan:** an electric light band sweeps over the wireframe about every 3 s, brightening the lines it crosses (dome → cups → fade). It's a shader uniform; nothing moves geometrically.
- **Arrival:** the edge lines draw on (a stroke-progress uniform) after the photo lands. The first scan follows.

**Hover (desktop): a fluid trail, not a circle**
- **The trail:** a soft, tapering ribbon follows the cursor with a little lag and fades in about 0.5 s. Faster movement makes it longer and wider.
  - **Building it:** a small offscreen mask texture. Each frame the pointer stamps soft blobs, interpolated between pointer samples so the ribbon is smooth, and the texture decays.
- **Where the trail crosses the headset,** the in-game headset shows through, inside the trail only.
- **Off the headset,** the trail leaves a faint electric-mist smear on the ivory (about 8% opacity) that fades with it.
- **A resting cursor holds a small reveal open** under it (about 70 px), per Damian's hover rule (memory: stationary hover). It shrinks away when the pointer leaves the hero.
- **The ghost trail:** when the pointer hasn't moved for about 3 s, or isn't over the hero, a scripted trail swoops across the headset (about 2 s: cup → mic → band → out), rests about 5 s, and repeats. It stops while you move the mouse, and whenever the hero is off-screen.
- **Removed from the earlier draft:** the reticle. The trail is the hover, and a reticle would be clutter.

**Phones**
- **The ghost loop** runs on its own.
- **Tapping the photo** fires a reveal burst at the tap point. Taps only, no drag, so vertical scrolling is never captured.
- ~~**A small HUD-style hint, "TAP TO PLAY",** sits in mono at the bottom right of the stage. It fades after the first tap (Damian).~~ **Dropped 2026-12-02 (Damian):** the ghost now laps the headset nonstop on phones, which already shows the photo is alive.
- **Off-screen,** the loop stops.

**Arrival** (after the curtain clears, on the existing `onReveal`)
1. The HUD corner brackets draw in.
2. The electric block sweeps across the stage and leaves the photo behind it.
3. The name rises behind its line masks, as in V3.
4. The headset edges draw on.
5. The P1 tag and the status decode (they're text), and the XP bar fills.

The whole arrival takes about 1.8 s.

**Hero → About on scroll** (replaces the V3 drift, and option A's glyph un-build)
1. The HUD fades out within the first ~10% of the scroll.
2. The headset edges retract (draw off).
3. The name sinks behind its line masks.
4. A full-height electric block sweeps across the photo and erases it. Building it: an ivory cover that scales from the left, with the block riding its edge. Both are transforms, so it stays on the compositor.
5. The block doesn't stop. It shrinks to cursor size and travels down to the start of About's first line, and About's first cursor wipe begins from it.

The sequence is scroll-linked and reverses on scroll up. With reduced motion, the hero simply scrolls away.

**Fallbacks**
- **No WebGL or reduced motion:** a pre-rendered still of the headset lines over the photo (PNG or SVG, made once from the 3D model).
- **No JS:** the photo, the name and the lede.

### 6.2 About

- **The manifesto:** one full-width statement in Instrument Serif, written line by line with the cursor wipe, with a few italic electric words. The copy is drafted from the current About text (`docs/v3/copy.md`), and Damian approves it.
- **Under it:** two small columns, "What I build" and "How I work", with their existing copy. They fade up.
- **Section label:** "§ 01 — About", in `DecodeLabel`.

### 6.3 Selected Work: the arc shelf (3D)

- **Cards:** the five `HOME_STRIP` projects plus the end card ("Your project next."). Each card is a WebGL plane textured with the project screenshot (`public/projects/<slug>.webp`).
- **Arrival:** the cards sit as a stacked deck, then fan out onto a curved arc. The fan-out is a block-free 3D move, with no glyphs.
- **Scrolling (desktop):** the section pins for about one viewport per card. Scroll rotates the arc.
  - **The centre card** is large, square to the camera, and catches a soft light.
  - **The others** recede and tilt along the curve.
  - **The cards bend** slightly with scroll speed (a vertex-shader curve), like the film strip in reel R2.
- **The label** for the centre card (number, title, year, tags) is DOM text beside the arc, updated as the arc turns. It wipes in on each change.
- **Hover:** an electric outline traces around the card. **Click:** zoom into `/work/<slug>` (§ 5.4). The end card links to `/#contact` instead.
- **Phones:** no pin. The cards form a swipeable deck, dragged with inertia, and they bend as they move. A small "01 / 06" counter sits under it.
- **Accessibility:** a real DOM list of links mirrors the cards. It's visually hidden but focusable, and focusing an item turns the arc to it. Arrow keys work while the shelf has focus.
- **No JS or no WebGL:** the DOM list shows as a plain row of cards.

### 6.4 Skills

- The navy terminal **builds itself**: its outline draws, the panel fills, then the typing starts (the existing `Terminal.jsx` schedule).
- The GitHub contribution card stays as it is.
- The heading uses the cursor wipe.

### 6.5 Timeline, with Leadership folded in

- The circuit thread and year counter stay.
- The Leadership roles from `Leadership.jsx` become milestones on the thread, each with a small "Leadership" badge:
  - District Interact Representative
  - Assistant District Interact Secretary
  - Senior Prefect
  - Club President
- Head Prefect is already a Timeline entry, so it's badged rather than duplicated. Years come from the current Leadership data.
- **Data:** move the roles into `lib/timeline.js` and delete the `Leadership` section.

### 6.6 Lens: the drifting collage (3D)

- **Photos:** the 10 photos in `lib/lens.js` become planes scattered through a pinned stretch at different depths and sizes.
- **Scrolling** moves the camera forward through them. Near photos pass faster than far ones, and far photos are softly out of focus.
  - Building the focus cheaply: blend between a sharp and a pre-blurred texture by depth. No depth-of-field post-processing.
- **Captions:** small mono captions ("Sigiriya, from Pidurangala · May 2026") are DOM labels placed at each photo's projected position.
- **Halftone develop:** each photo starts as a halftone dot screen and develops into the photo as it comes near. This moves the existing develop (`lib/halftone.js`, `useDevelop.js`) into a shader.
- **Hover:** the electric highlighter outline traces around the photo. **Click:** opens the existing `Viewer`.
- **The Lens note card** (count, range, Instagram handle) closes the stretch as a DOM card.
- **Phones:** 6 of the 10 photos, drifting vertically. Tap opens the viewer.
- **Accessibility and fallback:** a DOM grid of the same photos (with alt text) is the fallback and the keyboard path.

### 6.7 Contact

- The growing electric card stays (`useGrowCard`, `IsoBoard`).
- Its headline uses the cursor wipe.
- It's a navy chapter.

## 7. 3D architecture and guardrails

- **One WebGL context for the whole page.** One `<Canvas>`, with drei's `View` tracking the DOM box of each scene (hero headset, arc shelf, Lens). Phones cap how many contexts a page may open, and one context also shares textures and the render loop.
- **Layering (my call, from the builder check):** the canvas is fixed *above* the page content, with `pointer-events: none` and a transparent background, so the headset draws over the DOM photo. The DOM that must sit on top goes above it in z-order: the HUD, the Lens captions and note card, the arc label, the nav, the menu and the curtain. Each scene's DOM tracking element receives the pointer events and passes them to its scene.
- **Loading:** the 3D code loads after the hero's first paint, via a dynamic import with no SSR. Until it's ready the hero shows the still headset image, so LCP stays the text and photo.
- **Rendering:** `frameloop="demand"`. A scene renders only while something moves (scroll, pointer, an animation in progress). Scenes outside the viewport don't render.
- **Pixel density:** capped at 1.5 on phones and 2 on desktop. The perf pass may lower it.
- **Textures:** screenshots and photos at the size they are actually drawn, WebP, loaded when their scene is about one viewport away.
- **Scroll:** Lenis stays the scroll source. Scenes read its progress; they don't add their own listeners.
- **Reduced motion and no WebGL:** every scene has a DOM fallback (above). With reduced motion the canvas isn't mounted at all.
- **Device tier (Damian, 2026-11-30): weak phones get the fallbacks, decided automatically.**
  - **The check:** before mounting the canvas, read `navigator.deviceMemory` and `hardwareConcurrency` where available, then time the first ~1 s of hero rendering.
  - **The result:** a weak device gets the still headset image, the flat swipe deck and the Lens photo grid. Capable phones and desktops get full 3D.
  - **Thresholds** are set in the perf pass on the test phone.
  - **Visitors on the fallback still get** the HUD, the cursor wipes and every non-3D motion.
- **The perf bar for the launch PR:**
  - **Test phone** (Android 10, Mali GPU): about 59 fps while scrolling Home with 3D on, and no frame gap over 50 ms.
  - **Lighthouse:** mobile no worse than V3 (79–81, LCP ≈ 2.1 s); desktop 100.
  - **The pixel-identical rule** applies to every fix in the pass.
- **Shared rule:** HTML text never goes inside the canvas. Labels, captions and links stay DOM for SEO and accessibility.

## 8. `/portfolio`

```
WORK (08)                                   [All] [Client] [Concept] [Personal] [In progress]
                                                                        ▢ Grid  ☰ List
┌───────────────┐
│ tall card     │   ┌───────────────┐
│               │   │ tall card     │   ← two columns, the right one scrolls
│ Aloys Travels │   │               │     slower (offset)
│ Client · 2026 │+  │ Danella De C. │+
└───────────────┘   └───────────────┘
```
- **The heading:** a giant "Work (08)" (the count follows the filter), written with the cursor wipe. The filter chips are as today (`FILTERS`).
- **Grid mode:** a two-column offset grid where the columns scroll at different speeds. Cards are tall, full-bleed screenshots with the title, categories and a "+" corner.
  - **Arrival:** cards rise in through a staggered mask wipe.
  - **Click:** zoom to `/work/<slug>`.
  - **Upcoming cards** keep their build loop and have no link. None exist right now.
  - **Phones:** one column, with no speed offset.
- **List mode:** numbered hairline rows (number, title, categories, year). On desktop, a site preview follows the pointer over the rows.
- **The page sits on ivory.**

## 9. `/work/<slug>`: project pages

These are new routes for all 8 projects; all are live now. The pages are built statically from `lib/projects.js`.

**ai-studio is live** (Damian, 2026-11-30) at `https://studio.damiandc.com/`. It goes from upcoming to live in `lib/projects.js`.
- **Its screenshot** comes from the login screenshot Damian supplies, cropped to 1440×900 with metadata stripped. The capture script can't get past the login.
- **Its case study** uses that one shot, plus a phone frame if he supplies one, with no mosaic.
- **With nothing left in progress,** the "In progress" filter chip hides when its count is 0. `UpcomingBuild` stays in the code for the next upcoming project.

**Spades Solutions gets a full page now (Damian, 2026-11-30),** even though its design isn't launched. Its "Client design · not launched" tag shows in the meta column, and the captures come from its GitHub Pages build.

Model: the steven-com case study.

```
                         ┌────────────────────────────────┐
 ALOYS                   │                                │
 TRAVELS  ←overlaps──────│   large site shot (VT target)  │
                         │                                │
 Client   Aloys Travels  └────────────────────────────────┘
 Role     Design · Build
 Stack    Next.js · …
 Year     2026

 (THE BRIEF)  How do you make a booking site sell the journey?
 STATEMENT LINE, CURSOR-WIPED
 Paragraph …                                   [Visit live ↗]

 [ full-width desktop shot ]
 paragraph …
 [ desktop frame ]  [ phone frame ]
 [ tilted mosaic of page shots, drifting on scroll ]

 MORE PROJECTS
 [ next card ] [ card after ]      ← each zooms into its own page
```
- **Data:** each live project gains a `caseStudy` object:
  - `client`, `role[]`, `stack[]`;
  - `brief` (the pill question), `statement`, `paragraphs[2]`;
  - `pages[]`, the extra paths to capture for the mosaic.
  - Damian approves all copy. It's drafted from `docs/v3/copy.md` and the live sites.
- **Shots:** extend `scripts/capture-projects.mjs` to capture the full-width desktop shot, a 390×844 phone shot and 4–6 mosaic pages per project. Metadata is stripped as today, and the existing Cloudflare-error warning applies.
- **The hero:** the title is `<h1>`, overlapping the shot, which is the view-transition target. The meta column fades up line by line.
- **Mosaic and device frames:** the tilted mosaic is CSS 3D: a rotated grid drifting on scroll. It is not a fourth WebGL scene. The device frames reuse `BrowserFrame` plus a new phone frame.
- **More projects:** the next two projects in `PROJECTS` order, wrapping round.
- **Metadata:** per-page title, description and a canonical URL. The OG image is the project's static shot (an existing file, no OG route). Add the pages to `app/sitemap.js`.
- **Chapters:** the hero and brief are ivory; the media run is navy; More Projects is ivory.

## 10. `/services`, `/privacy`, 404

- **`/services`:**
  - The new nav and footer.
  - Headings use the cursor wipe, and the price cards arrive in a staggered mask wipe.
  - Recent Work (`RecentWork`, `WorkRow`) uses the new cards (no decode) and links to the project pages with the zoom.
  - FAQ answers open with a smooth height change while the answer text decodes.
  - The stitched thread (`HowItWorks`) and the Start card stay.
- **`/privacy`:** the new nav, footer and cursor-wipe headings. The copy is unchanged.
- **404** (`app/global-not-found.jsx`): a big "404" decoding from glyphs (text), a short line, and links to Home, Work and Services. `IsoBoard` is dropped from the 404 (my call; it stays in Contact and the Start card).

## 11. Testing and launch

- **Unit tests** (Vitest, `tests/unit/`) for the pure helpers:
  - arc layout (angle → position/tilt);
  - chapter colour interpolation;
  - cursor-wipe schedule;
  - collage layout and depth mapping;
  - the project `caseStudy` data (every live project has one; an upcoming one would have none).
- **E2E** (Playwright):
  - every route renders;
  - menu open/close and focus trap;
  - card → `/work/<slug>` and Back, from the arc, `/portfolio` and Recent Work;
  - no-WebGL and reduced-motion fallbacks show content;
  - the sitemap lists the project pages.
  - The V3 e2e specs for removed sections are rewritten, not left failing.
- **Visual checks:** headless screenshots at 1440×900 and 390×844 for every page and state, viewed before each step is called done (`docs/v3/perf-probes/visual-check.mjs`).
- **Perf pass on `v5`:** before the launch PR, run the October method: Android phone over USB, 4× throttled desktop, slow links. Fixes follow the pixel-identical rule.
- **Launch:** one PR `v5` → `main`. The SHIP gate pauses for Damian. A push to `main` auto-deploys; smoke-test the live site after the deploy.

**Suggested build order inside `v5`**, for the plan:
1. Foundation: `WipeLines`, chapters, nav and menu, footer, the 3D canvas shell.
2. Hero.
3. Home sections.
4. `/work/<slug>` and the zoom.
5. `/portfolio`.
6. Services, privacy, 404.
7. Perf pass.
8. Launch.

## 12. Left to the builder

- **The headset model:** source, licence and fit. If no free model looks clean as edge lines, build one from primitives.
- **Exact timings, easings, sizes and shader details,** within the numbers given here.
- **Implementation choices:**
  - how the chapter backdrop is driven (ScrollTimeline where available, else Lenis progress);
  - how the arc's rotation is restored on Back.
- **Copy drafts** for the manifesto, the hero lede and the project case studies. Damian approves them at the design gate.

## 13. Calls made in this doc (not yet confirmed by Damian)

- The footer sits on ivory, so the navy card reads under the navy Contact chapter.
- In the dark theme, navy chapters use a deeper ink (`#06142A`).
- The theme toggle moves into the menu. The nav's Availability pill is retired in favour of the hero status.
- `/portfolio` keeps its URL; "Work" in the nav points to it. Project pages live at `/work/<slug>`.
- "LVL 2" means year two of the degree.
- The tilted mosaic on project pages is CSS 3D, not WebGL.
- The phone collage shows 6 of the 10 photos.
- `IsoBoard` leaves the 404.
