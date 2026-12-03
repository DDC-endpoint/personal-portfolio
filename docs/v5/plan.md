# V5 Overhaul Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild damiandc.com as V5. The new pieces:
- a hero with the hoodie portrait, a 3D wireframe headset and visor, and a game HUD;
- the cursor-wipe motion language and chapter colours;
- a 3D arc shelf and a 3D Lens collage;
- `/work/<slug>` case studies reached by a shared-element zoom;
- a new `/portfolio`, nav, menu and footer.

**Architecture:**
- **3D:** one react-three-fiber `<Canvas>`, fixed above the page with `pointer-events: none`, draws three scenes through drei `View`s. Each scene is tracked by a DOM element and has a DOM fallback. A device tier sends weak phones to the fallbacks.
- **Pure logic** (wipe timing, chapters, arc and collage layout, trail, hero arrival and exit, tier) lives in `lib/` with Vitest tests.
- **Components** are verified with Playwright e2e and headless screenshots.
- **Page transitions:** the existing curtain handles normal links. React 19.3's `<ViewTransition>` handles card → project zooms.

**Tech Stack:** Next.js 16.4 (App Router, Turbopack), React 19.3, Tailwind 4.3, framer-motion 14.6, GSAP 3.15, Lenis 1.3, sharp; new: `three`, `@react-three/fiber`, `@react-three/drei`.

**Spec:** [`docs/v5/design.md`](design.md) (approved by Damian 2026-11-30). Research: [`docs/v5/research.md`](research.md). Read the spec section named in each task before starting it.

## Global Constraints

- **Branch:** work on `v5` only, one commit per task. Never push without Damian's go-ahead; a push to `main` auto-deploys.
- **Next 16 has breaking changes.** Read the relevant guide in `node_modules/next/dist/docs/` before writing route, metadata, `Link` or view-transition code.
- **Never run `npm run build` while `next dev` is running.**
- **Public repo:**
  - Commit only processed images with their metadata stripped (sharp strips by default). Originals stay in `c:\Users\Damian\Downloads\`.
  - Commit no secrets and no server details.
  - Before each commit, scan the staged diff for IPs, emails other than `hello@damiandc.com`, and phone numbers other than `WHATSAPP` in `lib/site.js`.
- **Glyph noise is for text only:** headings, labels, the FAQ answers and the 404 number. Images and cards never decode.
- **Colours:** ivory `#F6F6F1`, navy `#0B1F3A`, electric `#2563EB` (dark theme `#3B82F6`), deep navy for dark-theme navy chapters `#06142A`. No new hues; the RGB rings and the visor use electric blue and white only.
- **Fonts:** Instrument Serif (display), JetBrains Mono (labels and HUD), Manrope (body).
- **Reduced motion:** every animation has a still state, and the 3D canvas isn't mounted at all.
- **No JS:** all text, links and images are in the server HTML. Start states are hidden only under the `js:` Tailwind variant.
- **Testing:** unit tests cover pure `lib/` modules only (`tests/unit/*.test.js`, Vitest, node environment). Components are covered by Playwright (`e2e/*.spec.js`, desktop 1440×900 and mobile 390×844 projects, against `next dev`).
- **UI tasks are done only after headless screenshots** (desktop and mobile; dark theme when colours change) have been saved to the scratchpad and viewed with Read.
- **Share images stay static files.** No `opengraph-image` routes.
- **Copy drafts** (manifesto, hero lede, case studies) are marked `// COPY DRAFT — Damian approves`. Task 29 collects them for his review.
- **Commit trailer:** `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Back after a zoom when the arc has moved, or in a browser without view transitions.** Back must land on the right card, or play the curtain, with no blank frame. Tested in Task 25.
2. **Resize or orientation change while a pinned 3D section or the hero is on screen.** The headset re-fits, pins recompute, and nothing is left offset. Tested in Tasks 12 and 18.
3. **Keyboard and screen-reader users.** The menu traps focus. The arc and the collage are reachable through their DOM lists, and focusing an arc item turns the arc. Tested in Tasks 6, 18 and 21.
4. **No WebGL, a lost WebGL context, or the lite tier.** Every scene shows its fallback with no console errors. Tested in Task 1 (tier and context loss) and Tasks 12, 18 and 21 (`?tier=lite`).
5. **Dark theme inside navy chapters, including toggling the theme mid-scroll.** Text stays readable (deep-navy chapters) and the backdrop doesn't flash. Tested in Task 4.

---

## Phase A — Foundation

### Task 1: 3D stage, device tier, scene views

**Files:**
- Modify: `package.json` (add `three`, `@react-three/fiber`, `@react-three/drei`; pick the versions that declare React 19 support)
- Create: `lib/deviceTier.js`, `components/three/TierProvider.jsx`, `components/three/Stage.jsx`, `components/three/SceneView.jsx`
- Modify: `app/(site)/layout.jsx` (mount `TierProvider` around the children, and `Stage` after `PageTransitions`)
- Test: `tests/unit/deviceTier.test.js`, `e2e/stage.spec.js`

**Interfaces:**
- Produces:
  - `TIER_LIMITS = { minMemoryGb: 4, minCores: 4, maxFrameMs: 24 }` (starting values; the perf pass tunes them).
  - `tierOverride(search: string) -> "full"|"lite"|null`, read from `?tier=`.
  - `tierFromSignals({ memoryGb?: number, cores?: number, frameMs?: number, reduced: boolean, webgl: boolean }) -> "full"|"lite"|"none"`.
  - `useTier() -> "pending"|"full"|"lite"|"none"`.
  - `<SceneView className fallback={ReactNode} label={string}>{three children}</SceneView>`: renders a tracked `div[data-scene]`. While the tier is `pending`, `lite` or `none` it renders only the fallback; on `full` it renders the fallback until the scene's first frame, then hides it.
  - The `Stage` canvas carries `data-stage`, has `eventSource={document.body}` and `eventPrefix="client"`, and uses `frameloop="demand"`.

- [ ] **Step 1: Write failing unit tests.**
  - `tierFromSignals({reduced:true, webgl:true})` → `"none"`.
  - `{reduced:false, webgl:false}` → `"none"`.
  - `{memoryGb:2, cores:8, reduced:false, webgl:true}` → `"lite"`.
  - `{memoryGb:8, cores:2, …}` → `"lite"`.
  - `{frameMs:40, …capable}` → `"lite"`.
  - Missing memory and cores with `frameMs:12` → `"full"`.
  - `tierOverride("?tier=lite")` → `"lite"`; `tierOverride("")` → `null`.
- [ ] **Step 2:** Run `npx vitest run tests/unit/deviceTier.test.js`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement the tier.**
  - `lib/deviceTier.js` holds the pure rules.
  - `TierProvider` reads the signals after mount: `navigator.deviceMemory`, `hardwareConcurrency`, a WebGL probe, and `useReducedMotion`. It honours `tierOverride(location.search)`. It times the first 60 frames of the Stage and drops to `lite` if the median is over `maxFrameMs`.
- [ ] **Step 4: Implement the Stage.**
  - Load `Stage` through `next/dynamic` with `ssr: false`, and only after `whenRevealed()` from `lib/motion.js`.
  - Canvas style: `position:fixed; inset:0; z-index:30; pointer-events:none`, transparent.
  - Pixel ratio: `dpr={[1, isPhone ? 1.5 : 2]}`.
  - Render `<View.Port />`.
  - On `webglcontextlost`, set the tier to `"lite"`.
- [ ] **Step 5:** Run `npx vitest run tests/unit/deviceTier.test.js`. Expected: PASS.
- [ ] **Step 6: Write `e2e/stage.spec.js`.**
  - Desktop `/`: `[data-stage] canvas` exists after the curtain is idle.
  - With `reducedMotion: "reduce"`, there's no `[data-stage]`.
  - `/?tier=lite`: no canvas, and `trackErrors` is empty.
  - Context loss: run `page.evaluate` with `WEBGL_lose_context.loseContext()` on the stage canvas. The canvas is removed, any `[data-scene]` shows its fallback, and there are no page errors.
- [ ] **Step 7:** Run `npx playwright test e2e/stage.spec.js`. Expected: PASS on both projects.
- [ ] **Step 8:** Commit: `feat(v5): single 3D stage, device tier and scene views`.

### Task 2: Cursor-wipe timing (pure)

**Files:**
- Create: `lib/wipe.js`
- Test: `tests/unit/wipe.test.js`

**Interfaces:**
- Produces:
  - `WIPE = { charMs: 22, resolveMs: 300, lineStaggerMs: 120 }`.
  - `lineTiming(lineLengths: number[], opts = WIPE) -> Array<{ startMs: number, endMs: number }>`. Line *i* starts at `i * lineStaggerMs`, and its block crosses at `charMs` per character.
  - `wipeState(len: number, elapsedMs: number, opts = WIPE) -> { block: number, revealed: number, resolved: number }`, counted in characters from the line's own start.
  - `wipeText(text: string, state, rand = Math.random) -> string`. The length equals `state.revealed`. Indices below `resolved` are the real characters; the rest up to `revealed` are `noiseChar(rand)` from `lib/decode.js`; whitespace stays whitespace.

- [ ] **Step 1: Write failing tests.**
  - `lineTiming([10,4])[1].startMs === 120`.
  - `wipeState(10, 0).revealed === 0`.
  - `wipeState(10, 220).revealed === 10`.
  - `wipeState(10, 220 + 300).resolved === 10`.
  - Mid-way, `resolved <= revealed`.
  - `wipeText("ab cd", {revealed:5, resolved:5, block:5}) === "ab cd"`.
  - With `resolved:0`, character index 2 is `" "` and the others come from `NOISE`.
- [ ] **Step 2:** Run `npx vitest run tests/unit/wipe.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement `lib/wipe.js`. A character resolves `resolveMs` after the block passes it.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(v5): cursor-wipe timing`.

### Task 3: `WipeLines` component

**Files:**
- Create: `components/WipeLines.jsx`
- Test: `e2e/wipe.spec.js`

**Interfaces:**
- Consumes: `lineTiming`, `wipeState`, `wipeText` (Task 2); the line measuring in `components/SplitLines.jsx`. Extract its `tokenize` and measure helpers into `components/splitMeasure.js` if that keeps `SplitLines` unchanged in behaviour.
- Produces:
  - `<WipeLines as="h2" className delay={0} startEvent={string|undefined}>`. Children are the same as for `SplitLines` (text with styled spans).
  - It plays once on entering the viewport (`VIEWPORT` from `lib/motion.js`). If `startEvent` is given, it waits for `window` to dispatch that event.
  - Each line has an electric block (`bg-electric`, 0.6 em wide, cap height) riding at `wipeState().block`.
  - The root carries `data-wipe="idle|running|done"`.

- [ ] **Step 1: Write the failing e2e.**
  - A test page isn't needed; use `/privacy`'s `h1` once Task 27 swaps it, or add `data-testid="wipe-probe"` to the About heading in Task 16. For now, assert on a component rendered in `/privacy` by temporarily wrapping its `h1`.
  - The server HTML (`page.request.get`) contains the full heading text.
  - After scrolling into view, `data-wipe` becomes `done` within 3 s and `textContent` equals the source.
  - With reduced motion, `data-wipe="done"` immediately and no block element is visible.
- [ ] **Step 2:** Run `npx playwright test e2e/wipe.spec.js`. Expected: FAIL.
- [ ] **Step 3: Implement it.**
  - Render real text in the server HTML. The `js:` start state hides the unrevealed characters through spans: a per-line span whose text is swapped each animation frame.
  - The screen-reader text is always the real text (`aria-label` on the root, `aria-hidden` on the animated spans).
- [ ] **Step 4:** Run the e2e again. Expected: PASS on both projects.
- [ ] **Step 5:** Screenshot the heading mid-wipe and done; view both with Read.
- [ ] **Step 6:** Commit: `feat(v5): WipeLines cursor-wipe component`.

### Task 4: Chapter colours

**Files:**
- Create: `lib/chapters.js`, `components/ChapterBackdrop.jsx`
- Modify: `app/(site)/globals.css` (token remap for `[data-chapter="navy"]` and `.dark [data-chapter="navy"]`)
- Test: `tests/unit/chapters.test.js`, `e2e/chapters.spec.js`

**Interfaces:**
- Produces:
  - `CHAPTER_RGB = { ivory: [246,246,241], navy: [11,31,58], deep: [6,20,42] }`.
  - `chapterAt(sections: Array<{ top: number, bottom: number, chapter: "ivory"|"navy" }>, probeY: number) -> "ivory"|"navy"`. The probe is the middle of the viewport; above the first section it returns `"ivory"`.
  - `backdropRgb(chapter, dark: boolean) -> [r,g,b]`: ivory+light → ivory; navy+light → navy; ivory+dark → navy; navy+dark → deep.
  - `<ChapterBackdrop />`: a fixed `z-index:-1` layer that eases `background-color` over 600 ms to `backdropRgb(chapterAt(...))` and sets `data-chapter-now` on `<html>`.
  - Sections opt in with `data-chapter="navy"` (ivory is the default).

- [ ] **Step 1: Write failing unit tests.** Cover each `backdropRgb` combination; `chapterAt` inside, between and above sections.
- [ ] **Step 2:** Run `npx vitest run tests/unit/chapters.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement. In CSS, a navy chapter remaps the `--c-*` tokens to the `.dark` values. In dark mode the navy chapter uses `--c-ivory: 6 20 42` and keeps the dark text tokens.
- [ ] **Step 4:** Run the unit tests. Expected: PASS.
- [ ] **Step 5: Write `e2e/chapters.spec.js`.** It uses a temporary pair of sections on `/privacy`, which is replaced once Home has real chapters in Task 16 (move the test there).
  - Scrolling a navy section to mid-viewport makes `html[data-chapter-now="navy"]` true, and the backdrop's computed colour is `rgb(11, 31, 58)`.
  - In dark mode it's `rgb(6, 20, 42)`.
  - Toggling the theme while in a navy chapter flips straight to the other value without passing through ivory: sample 5 frames, and none has R > 100.
- [ ] **Step 6:** Run `npx playwright test e2e/chapters.spec.js`. Expected: PASS.
- [ ] **Step 7:** Commit: `feat(v5): chapter colours`.

### Task 5: Site data for nav, status and links

**Files:**
- Modify: `lib/site.js`
- Test: `tests/unit/site.test.js`

**Interfaces:**
- Produces:
  - `NAV_PRIMARY = [{href:"/portfolio",label:"Work"},{href:"/services",label:"Services"}]`.
  - `TALK = { href: "/#contact", label: "Let's talk" }`.
  - `NAV_LINKS` labels become `Home`, `Work`, `Services`, `Privacy`; the hrefs are unchanged.
  - `STATUS = { label: "Online", activity: "Building websites" }`.
  - `HUD = { player: "P1", level: 2, levelNote: "Year 2, BSc (Hons) Computer Science", xp: 0.7 }`.
  - `VERSION = "v:05"`.
  - `AVAILABILITY` stays exported until Task 28 removes its last user.

- [ ] **Step 1: Write failing tests.**
  - `NAV_PRIMARY` hrefs are `["/portfolio","/services"]`.
  - `NAV_LINKS.map(l=>l.label)` equals `["Home","Work","Services","Privacy"]`.
  - `HUD.level === 2`.
  - `VERSION === "v:05"`.
- [ ] **Step 2:** Run `npx vitest run tests/unit/site.test.js`. Expected: FAIL.
- [ ] **Step 3:** Add the exports.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(v5): nav, status and HUD data`.

### Task 6: Nav and full-screen menu

**Files:**
- Modify: `components/Nav.jsx` (rewrite)
- Create: `components/nav/Menu.jsx`
- Modify: `components/ThemeToggle.jsx` (only if needed to render inside the menu)
- Test: `e2e/nav.spec.js` (rewrite)

**Interfaces:**
- Consumes: `NAV_PRIMARY`, `TALK`, `NAV_LINKS`, `SOCIALS`, `EMAIL` (Task 5); `WipeLines` (Task 3); `lockScroll`/`unlockScroll` (`lib/scrollLock.js`).
- Produces:
  - `<Nav />` (same default export, used by every page): "DDC" on the left; `NAV_PRIMARY` (desktop only), the `TALK` pill and the menu button on the right.
  - The menu button has `aria-expanded` and `aria-controls="site-menu"`, and its label switches between "Menu" and "Close".
  - `<Menu open onClose />`: `#site-menu`, `role="dialog"`, `aria-modal="true"`, on the navy chapter. It contains `NAV_LINKS` as large `WipeLines` links, `SOCIALS`, `EMAIL` and `ThemeToggle`.
  - The `Availability` pill is no longer rendered.

- [ ] **Step 1: Write the failing e2e.**
  - Desktop shows "Work" and "Services" links and the "Let's talk" pill.
  - Mobile hides Work and Services but shows the pill.
  - The menu button opens `#site-menu`, focus moves inside it, and Tab cycles within it (focus trap).
  - Esc closes the menu and focus returns to the button.
  - The theme toggle inside the menu flips `html.dark`.
  - No `[data-availability]` is rendered.
- [ ] **Step 2:** Run `npx playwright test e2e/nav.spec.js`. Expected: FAIL.
- [ ] **Step 3:** Implement. The menu's links close it before navigating (the curtain plays), and the scroll is locked while it's open.
- [ ] **Step 4:** Run the e2e. Expected: PASS on both projects.
- [ ] **Step 5:** Screenshot the nav on desktop and mobile, and the open menu in light and dark; view them.
- [ ] **Step 6:** Commit: `feat(v5): nav and full-screen menu`.

### Task 7: Footer card

**Files:**
- Modify: `components/Footer.jsx` (rewrite)
- Test: `e2e/footer.spec.js`

**Interfaces:**
- Consumes:
  - `NAV_LINKS`, `SOCIALS`, `EMAIL`, `VERSION` (Task 5).
  - The "Request CV" `mailto:` builder currently in `components/Resume.jsx`. Move its href construction into `lib/contact.js` as `cvRequestHref() -> string` if it isn't there already, and keep `Resume.jsx` using it until Task 16 removes the section.
- Produces: `<Footer />`, a rounded navy card (`data-chapter="navy"` styling inside the card only) on an ivory surround. It contains:
  - the "Damian De Cruz" wordmark rising behind a line mask;
  - the page links, socials, email and Request CV;
  - `© {YEAR}` and `VERSION`;
  - an optional `credit` line (filled by Task 11 if the model's licence needs it).

- [ ] **Step 1: Write the failing e2e.**
  - On `/`, `/portfolio`, `/services` and `/privacy`: the footer has 4 page links, the 4 socials, a link whose href starts with `mailto:` and has the text "Request CV", and the text `v:05`.
  - The footer's parent background is ivory: the computed colour of the `footer` wrapper is `rgb(246, 246, 241)` in light mode.
- [ ] **Step 2:** Run `npx playwright test e2e/footer.spec.js`. Expected: FAIL.
- [ ] **Step 3:** Implement it, plus `cvRequestHref` with a unit assertion added to `tests/unit/contact.test.js` (it starts with `mailto:hello@damiandc.com`).
- [ ] **Step 4:** Run the e2e and `npx vitest run tests/unit/contact.test.js`. Expected: PASS.
- [ ] **Step 5:** Screenshot desktop and mobile; view them.
- [ ] **Step 6:** Commit: `feat(v5): footer card`.

## Phase B — Data and assets

### Task 8: Projects to V5: ai-studio live, case-study data, filters

**Files:**
- Modify: `lib/projects.js`, `lib/portfolio.js`
- Create: `lib/caseStudies.js`, `public/projects/ai-studio.webp` (copied from `c:\Users\Damian\Downloads\ai-studio-1440x900.webp`, already 1440×900 with metadata stripped; re-encode it through sharp to be sure. It's the DevTools 1440×900 viewport cropped from `Screenshot 2026-11-30 022804.png`, which was shown at 95% and scaled back up)
- Test: `tests/unit/projects.test.js`, `tests/unit/caseStudies.test.js`

**Interfaces:**
- Produces:
  - `PROJECTS` has 8 live projects. `ai-studio` becomes `live({ slug: "ai-studio", href: "https://studio.damiandc.com/", domain: "studio.damiandc.com", … })` and its `cats` lose `"upcoming"`. Its other fields stay.
  - `visibleFilters() -> FILTERS minus any whose countFor(id) === 0`.
  - `CASE_STUDIES: Record<slug, { client: string, role: string[], stack: string[], brief: string, statement: string, paragraphs: [string, string], pages: string[], phone: boolean }>`.
    - `pages` lists the extra paths the capture script shoots for the mosaic. `ai-studio` has `pages: []` and `phone: false`.
    - Every entry carries `// COPY DRAFT — Damian approves`. Draft it from `docs/v3/copy.md` and each live site.
  - `caseStudyFor(slug) -> object|undefined`.
  - `moreProjects(slug) -> [Project, Project]`: the next two in `PROJECTS` order, wrapping round.
  - `shotsFor(slug) -> { hero: string, phone: string|null, mosaic: string[] }`, URLs through `asset()`, under `/projects/<slug>/` (Task 9 makes them). The hero falls back to `/projects/<slug>.webp`.

- [ ] **Step 1: Write failing tests.**
  - Every `PROJECTS` entry has `status === "live"`.
  - `visibleFilters().map(f=>f.id)` doesn't include `"upcoming"`.
  - Every live slug has a case study whose `brief`, `statement` and both paragraphs are non-empty and whose `role` and `stack` are non-empty.
  - `moreProjects(PROJECTS.at(-1).slug)` returns `[PROJECTS[0], PROJECTS[1]]`.
  - `shotsFor("ai-studio").phone === null` and `.mosaic` is empty.
  - The spades-solutions entry's tags still include `"Client design · not launched"`.
- [ ] **Step 2:** Run `npx vitest run tests/unit/projects.test.js tests/unit/caseStudies.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement. Update the `lib/projects.js` header comment (none are upcoming now; the upcoming path stays for the future), and add the ai-studio shot and the skeleton-free card.
- [ ] **Step 4:** Run the tests. Expected: PASS (fix any old tests that asserted an upcoming count).
- [ ] **Step 5:** Commit: `feat(v5): all projects live, case-study data, visible filters`.

### Task 9: Capture desktop, phone and mosaic shots

**Files:**
- Modify: `scripts/capture-projects.mjs`
- Create: `public/projects/<slug>/{hero,phone,page-1…n}.webp` for every slug except `ai-studio`. For ai-studio, copy `ai-studio.webp` to `public/projects/ai-studio/hero.webp`.

**Interfaces:**
- Consumes: `CASE_STUDIES[slug].pages` and `.phone` (Task 8).
- Produces: the files that `shotsFor` (Task 8) points to.
  - hero: 1440×900;
  - phone: 390×844 at DPR 2, saved at 780×1688;
  - mosaic pages: 1440×900 tops of each path.

- [ ] **Step 1:** Extend the script with an `--all-shots` mode that writes the folder per slug. Keep the existing per-site `PREP`, the `CAPTURE_RESOLVE` support, and the warning against committing a Cloudflare 1034 page. Skip `ai-studio`, which is behind a login.
- [ ] **Step 2:** Run `npm run dev` in the background, then `node scripts/capture-projects.mjs --all-shots`. Expected: one folder per slug, logged.
- [ ] **Step 3:** Look at every image with Read. Reject any that shows an error page, a cookie banner or an IP address, and re-run those slugs.
- [ ] **Step 4:** Check the metadata: `node -e "…sharp(f).metadata()…"` over the new files shows no `exif` and no `icc`.
- [ ] **Step 5:** Commit: `feat(v5): case-study captures`.

### Task 10: Hoodie cut-out

**Files:**
- Create: `scripts/process-hoodie.mjs`, `public/hero/hoodie@1000.webp`, `public/hero/hoodie@640.webp`
- Modify: `package.json` (add a `process-hoodie` script)
- Test: `tests/unit/hoodieAsset.test.js`

**Interfaces:**
- Produces: WebP files with alpha, 4:5, the subject's head and shoulders, the background keyed out, no metadata. Widths 1000 and 640.

- [ ] **Step 1: Write the failing test** (reads the files with sharp).
  - Both exist with `hasAlpha === true`.
  - Widths are 1000 and 640, at a 4:5 ratio.
  - `exif` and `icc` are undefined.
  - The top-left 20×20 pixel block is fully transparent.
- [ ] **Step 2:** Run `npx vitest run tests/unit/hoodieAsset.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement the script.**
  - Usage: `node scripts/process-hoodie.mjs "c:\Users\Damian\Downloads\Calm Portrait in a Navy Hoodie.png"`.
  - Key the light-grey background with a border-connected flood fill and a soft alpha ramp, following the keying in `scripts/process-portrait.mjs`.
  - Crop to 4:5 with the shoulders at the bottom edge.
  - If the hair edge looks poor at Step 5, stop and ask Damian before trying any external background-removal service. His photo must not be uploaded without his OK.
- [ ] **Step 4:** Run the script, then the test. Expected: PASS.
- [ ] **Step 5:** Composite both files onto ivory and onto navy, save the results to the scratchpad and view them. Check the hair edge for halos.
- [ ] **Step 6:** Commit: `feat(v5): hoodie portrait cut-out`. The original is not committed.

### Task 11: Headset and visor model

**Files:**
- Create: `public/models/headset.glb`, `public/models/CREDITS.md`
- Create (only if built from primitives): `scripts/build-headset.mjs`
- Test: `tests/unit/headsetModel.test.js`

**Interfaces:**
- Produces: a glTF with these named nodes:
  - `band`, `cupL`, `cupR`, `ringL`, `ringR`, `logoL`, `logoR`, `mic`, `visor`;
  - `headProxy`, an ellipsoid of the head used only for depth.
  - Under 300 KB.
  - Origin at the centre of the head, +Y up, facing +Z.

- [ ] **Step 1: Write the failing test.** Parse the GLB JSON chunk with `fs`: it contains all the node names above, and the file is under 300 KB.
- [ ] **Step 2:** Run `npx vitest run tests/unit/headsetModel.test.js`. Expected: FAIL.
- [ ] **Step 3: Source or build the model.**
  - Prefer a CC0 or CC-BY over-ear headset with a boom mic (Poly Pizza, Sketchfab and similar). Record the source, author and licence in `CREDITS.md`.
  - Add the visor as a slim one-piece band in front of the eyes, plus the `headProxy`.
  - Run gltf-transform via `npx` to rename nodes and compress. Or, if there's no clean model, build the whole thing from primitives in `scripts/build-headset.mjs` using three's `GLTFExporter`.
- [ ] **Step 4:** Run the test. Expected: PASS.
- [ ] **Step 5:** If the licence requires credit, pass `credit` to the Footer (Task 7). Commit: `feat(v5): headset and visor model`.

## Phase C — Hero

### Task 12: Hero layout, HUD and arrival (DOM)

**Files:**
- Modify: `components/Hero.jsx` (rewrite)
- Create: `components/hero/Hud.jsx`, `lib/heroArrival.js`
- Modify: `app/(site)/page.jsx` (swap the `portrait.webp` preload for the hoodie image preload, `fetchpriority="high"`)
- Delete:
  - `components/HeroPortrait.jsx`, `lib/portrait.js`, `lib/portrait.worker.js`, `lib/portraitRenderer.js`;
  - `components/useHeroDrift.js`, `lib/heroDrift.js`;
  - `tests/unit/portrait.test.js`, `tests/unit/heroDrift.test.js`, `e2e/portrait.spec.js`.
- Test: `tests/unit/heroArrival.test.js`, `e2e/hero.spec.js` (rewrite)

**Interfaces:**
- Consumes: `STATUS`, `HUD` (Task 5); `onReveal`, `EASE` (`lib/motion.js`); the hoodie files (Task 10).
- Produces:
  - `ARRIVAL = { brackets: [0, 0.3], wipe: [0.15, 0.75], name: [0.4, 1.4], draw: [0.9, 1.5], hud: [1.2, 1.8] }`, in seconds.
  - `arrivalAt(t: number) -> { brackets, wipe, name, draw, hud }`, each eased progress in 0..1.
  - The hero DOM hooks, used by Tasks 13–15:
    - `#top[data-hero]`, the hero section;
    - `[data-hero-stage]`, the 4:5 photo stage; the headset `SceneView` mounts inside it;
    - `[data-hero-photo]`, the `<img>`;
    - `[data-hero-name]`, the h1;
    - `[data-hud]`, the HUD root, with `[data-hud-xp]`.
  - It dispatches `window` event `"ddc:hero-drawn"` when `ARRIVAL.draw` starts.

- [ ] **Step 1: Write failing unit tests.**
  - `arrivalAt(0)` has every value 0.
  - `arrivalAt(1.8)` has every value 1.
  - `arrivalAt(0.45).wipe` is strictly between 0 and 1.
  - `arrivalAt(0.2).name === 0`.
- [ ] **Step 2:** Run `npx vitest run tests/unit/heroArrival.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement `lib/heroArrival.js`.
- [ ] **Step 4: Write the failing e2e.**
  - The server HTML has `h1` text "Damian De Cruz." and an `img[data-hero-photo]` with a `srcset` naming `hoodie@640.webp` and `hoodie@1000.webp`.
  - The HUD shows "P1", "Online", "Building websites" and "LVL 2", and `[data-hud-xp]` has `aria-label` containing "Year 2".
  - No coordinates text "N 6.9271°" is present.
  - Mobile: the photo's box is above the h1's box.
  - Desktop: the photo's box overlaps the h1's box.
  - Resize from 1440 to 390 and back: the photo and h1 boxes return to the same desktop positions within 2 px.
- [ ] **Step 5: Implement the hero** per spec § 6.1, with the elements listed there and nothing else.
  - The photo paints under the curtain. The arrival's block wipe only uncovers it, using an ivory cover plus an electric block, both transforms.
  - The `TAP TO PLAY` hint is part of `Hud`, shown only on `(hover: none)`. Task 14 hides it after the first tap.
- [ ] **Step 6:** Run `npx playwright test e2e/hero.spec.js` and the unit tests. Expected: PASS.
- [ ] **Step 7:** Screenshot desktop, mobile, dark and reduced motion at rest; view them. Check against the spec's sketches and the clutter anti-goal.
- [ ] **Step 8:** Commit: `feat(v5): hero layout, HUD and arrival`.

### Task 13: Headset scene (wireframe, scan, in-game layer)

**Files:**
- Create: `components/hero/HeadsetScene.jsx`, `components/hero/headsetMaterials.js`, `lib/headsetFit.js`, `public/hero/headset-still.webp`
- Modify: `components/Hero.jsx` (mount `<SceneView fallback={<img src="/hero/headset-still.webp">}>` in `[data-hero-stage]`)
- Test: `tests/unit/headsetFit.test.js`, `e2e/hero.spec.js` (extend)

**Interfaces:**
- Consumes: `SceneView`, `useTier` (Task 1); `headset.glb` (Task 11); the hero hooks and `"ddc:hero-drawn"` (Task 12).
- Produces:
  - `HEADSET_FIT = { desktop: { position: [x,y,z], scale, rotation: [x,y,z] }, phone: {…} }`. The values are tuned visually in this task.
  - `fitFor(stageWidthPx) -> fit`: phone below 768 px.
  - The shader uniforms read by Task 14: `uDraw` (0..1), `uScan` (time), `uTrail` (sampler2D mask, screen space), `uStage` (vec4 stage rect).
  - The wireframe: `EdgesGeometry` line segments of every visible node except `headProxy`, ink `rgb(90 107 130)` at 0.25 alpha, revealed along `uDraw`.
  - The scan: a band period of 3 s that lifts the line alpha towards electric.
  - The in-game layer, drawn only where `uTrail > 0`:
    - band, cups and mic: matte black (`#111418`), studio-lit;
    - rings: electric `#2563EB` with a white core;
    - logos: a "DDC" decal, white;
    - visor: transmission glass tinted electric at about 18% opacity, with an edge glow.
  - `headProxy` writes depth only.

- [ ] **Step 1: Write failing unit tests.** `fitFor(1440)` returns `HEADSET_FIT.desktop`; `fitFor(390)` returns `.phone`.
- [ ] **Step 2:** Run `npx vitest run tests/unit/headsetFit.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement the scene.**
  - Tune `HEADSET_FIT` by screenshotting the hero at 1440×900 and 390×844 until the band sits on the hair, the cups over the ears and the mic towards the mouth.
  - Re-fit on resize via `fitFor`.
  - Render on demand: invalidate only while `uDraw < 1`, while the scan is running, or while the trail is non-empty.
  - Stop the scan when the stage is off-screen (`IntersectionObserver`).
- [ ] **Step 4: Make the still.**
  - Add the query `?still=1`, which hides the photo and the HUD and sets the trail empty.
  - `page.screenshot({ omitBackground: true, clip: stage })` at 1000 px stage width, saved as `public/hero/headset-still.webp`.
  - Commit the script for it as `scripts/render-headset-still.mjs`.
- [ ] **Step 5: Extend the e2e.**
  - Desktop: `[data-hero-stage] [data-scene]` exists and the canvas has drawn. Sample `canvas` pixels inside the stage: some non-transparent.
  - `?tier=lite`: the fallback `img[src*="headset-still"]` is visible.
  - Resize 1440→390→1440: no page errors.
- [ ] **Step 6:** Run the unit tests and `npx playwright test e2e/hero.spec.js`. Expected: PASS.
- [ ] **Step 7:** Screenshot the scan mid-pass and at rest, on desktop and phone; view them.
- [ ] **Step 8:** Commit: `feat(v5): 3D wireframe headset and visor`.

### Task 14: Trail mask, ghost loop, taps

**Files:**
- Create: `lib/trail.js`, `components/hero/useTrailMask.js`
- Modify: `components/hero/HeadsetScene.jsx` (feed `uTrail`, draw the mist smear), `components/hero/Hud.jsx` (hide the hint after the first tap)
- Test: `tests/unit/trail.test.js`, `e2e/hero.spec.js` (extend)

**Interfaces:**
- Consumes: the uniforms from Task 13.
- Produces:
  - `TRAIL = { lifeS: 0.5, minR: 28, maxR: 90, restR: 70, spacingPx: 8, idleS: 3, swoopS: 2, restS: 5, mistAlpha: 0.08 }`.
  - `stampsBetween(a:{x,y}, b:{x,y}, spacing = TRAIL.spacingPx) -> Array<{x,y}>`: evenly spaced and including `b`.
  - `radiusForSpeed(pxPerS) -> number`: clamped between `minR` and `maxR`, rising with speed.
  - `fade(ageS) -> number`: 1 at age 0, 0 at `lifeS` or later.
  - `ghostPoint(t: number, box: {x,y,w,h}) -> {x,y} | null`: `null` during the rest part of each `swoopS + restS` cycle. During the swoop it follows cup → mic → band → off-stage.
  - `useTrailMask({ stageRef, enabled }) -> { texture, invalidate }`: a 256² offscreen mask. It decays each frame and is stamped from pointer moves, a resting pointer (`restR`, held while the pointer is over the stage), the ghost loop (after `idleS` without pointer movement, or with the pointer off the stage) and taps (a burst at the tap point, with no drag capture).

- [ ] **Step 1: Write failing unit tests.**
  - `stampsBetween({x:0,y:0},{x:20,y:0},8)` ends at `{x:20,y:0}`, and its points are at most 8 px apart.
  - `radiusForSpeed(0) === 28`.
  - `radiusForSpeed(1e6) === 90`.
  - `fade(0) === 1`.
  - `fade(0.5) === 0`.
  - `ghostPoint(2.5, box) === null` (during the rest).
  - `ghostPoint(0.5, box)` lies inside or near the box.
- [ ] **Step 2:** Run `npx vitest run tests/unit/trail.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement `lib/trail.js`.
- [ ] **Step 4:** Implement the hook and wire it in. The mist smear draws the mask outside the headset at `mistAlpha` in electric. Pause everything when the hero is off-screen.
- [ ] **Step 5: Extend the e2e.**
  - Desktop: move the mouse across the stage, and canvas pixels inside the stage change versus before. Rest for 1 s, and the pixels under the pointer stay different from the empty state (the held reveal).
  - Mobile: tapping the stage hides the `TAP TO PLAY` hint.
  - Reduced motion: no canvas and no hint.
- [ ] **Step 6:** Run the unit tests and the hero e2e. Expected: PASS.
- [ ] **Step 7:** Record 3 s of video at 1440 (a sweep, a rest, then the ghost loop) and at 390 (the ghost loop and a tap). Save contact sheets to the scratchpad and view them next to `research.md`'s Lando notes.
- [ ] **Step 8:** Commit: `feat(v5): headset trail reveal, ghost loop and taps`.

### Task 15: Hero → About handoff on scroll

**Files:**
- Create: `lib/heroExit.js`, `components/hero/useHeroExit.js`
- Modify: `components/Hero.jsx`
- Test: `tests/unit/heroExit.test.js`, `e2e/hero.spec.js` (extend)

**Interfaces:**
- Consumes: the hero hooks (Task 12); `uDraw` (Task 13); `getLenis` (`lib/lenis.js`).
- Produces:
  - `exitAt(p: number) -> { hud: number, draw: number, nameY: number, cover: number, blockX: number, handoff: boolean }`. `p` is the share of the hero scrolled past.
    - `hud` goes from 1 to 0 over p 0–0.1;
    - `draw` from 1 to 0 over 0.05–0.3;
    - `nameY` from 0 to 1 (line heights sunk) over 0.1–0.45;
    - `cover` from 0 to 1 over 0.3–0.8, with `blockX === cover`;
    - `handoff` is true when p ≥ 0.85.
  - When `handoff` first becomes true, it dispatches `window` event `"ddc:handoff"`. Task 16's first About `WipeLines` uses `startEvent="ddc:handoff"`.
  - The block's flight to About's first line is a transform-only move.
  - Scrolling back up reverses every value. The handoff doesn't re-fire once About has played.

- [ ] **Step 1: Write failing unit tests.**
  - `exitAt(0)` has `hud` 1, `draw` 1, `cover` 0 and `handoff` false.
  - `exitAt(0.1).hud === 0`.
  - `exitAt(0.55).cover` is strictly between 0 and 1.
  - `exitAt(0.9).handoff === true`.
  - `exitAt` is monotonic in `cover` over 0..1.
- [ ] **Step 2:** Run `npx vitest run tests/unit/heroExit.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement it with transforms and opacity only: the ivory cover is scaled with `scaleX` from the left, and the block is translated. Drive it with ScrollTimeline where supported, else from Lenis's scroll.
- [ ] **Step 4: Extend the e2e.**
  - Scroll to 50% of the hero height and `[data-hud]` opacity is under 0.05.
  - Scroll to the About section and About's first `[data-wipe]` reaches `done`.
  - Scroll back to the top: `[data-hud]` opacity is 1 and the photo is uncovered.
- [ ] **Step 5:** Run the unit tests and the hero e2e. Expected: PASS.
- [ ] **Step 6:** Screenshot scroll stops at p 0, 0.2, 0.5, 0.8 and 0.95 on desktop and mobile; view them.
- [ ] **Step 7:** Commit: `feat(v5): hero to About handoff`.

## Phase D — Home sections

### Task 16: Home order, About manifesto, chapters wired

**Files:**
- Modify: `app/(site)/page.jsx`, `components/About.jsx`, `components/Contact.jsx` (headline → `WipeLines`, plus `data-chapter="navy"`)
- Modify: `e2e/home.spec.js`, `e2e/chapters.spec.js` (move the chapter test onto Home's real sections)
- Delete: `components/Resume.jsx` and its e2e coverage (the CV link now lives in the footer)

**Interfaces:**
- Consumes: `WipeLines` (Task 3), `ChapterBackdrop` (Task 4), `"ddc:handoff"` (Task 15).
- Produces:
  - Home order: `Hero, About, SelectedWork, Skills, Timeline, Lens, Contact, Footer`.
  - Section ids: `#about`, `#work`, `#skills`, `#timeline`, `#lens`, `#contact`.
  - Navy chapters: `#work`, `#skills`, `#timeline`, `#contact`.
  - `SelectedWork` is a placeholder export from `components/work/SelectedWork.jsx` that renders the current `Projects` until Task 18 replaces it.
  - About: the manifesto in one `WipeLines` (`startEvent="ddc:handoff"`, `// COPY DRAFT — Damian approves`), with "What I build / How I work" underneath with their existing copy.

- [ ] **Step 1: Write the failing e2e.**
  - The order of the ids on `/` matches the list above.
  - There's no `#leadership` or `#resume`.
  - Scrolling `#work` to mid-viewport gives `html[data-chapter-now="navy"]`.
  - `#lens` gives `"ivory"`.
- [ ] **Step 2:** Run `npx playwright test e2e/home.spec.js e2e/chapters.spec.js`. Expected: FAIL.
- [ ] **Step 3:** Implement. Mount `<ChapterBackdrop />` on Home, `/portfolio` and `/work/*`.
- [ ] **Step 4:** Run the e2e. Expected: PASS.
- [ ] **Step 5:** Take full-page screenshots on desktop and mobile in light and dark; view them.
- [ ] **Step 6:** Commit: `feat(v5): home order, manifesto and chapters`.

### Task 17: Arc layout (pure)

**Files:**
- Create: `lib/arc.js`
- Test: `tests/unit/arc.test.js`

**Interfaces:**
- Produces:
  - `ARC = { radius: 9, stepDeg: 16, centreScale: 1.35, sideScale: 0.8, maxBend: 0.35, pinVhPerCard: 100 }`.
  - `arcPose(index: number, rotation: number, opts = ARC) -> { x, y, z, rotY, rotZ, scale }`. `rotation` is in card units; the card where `index === rotation` sits at the front centre with `rotY === 0` and `scale === centreScale`.
  - `deckPose(index: number, count: number) -> pose`: a stacked deck at the centre with a slight offset per index.
  - `mixPose(a, b, t) -> pose`.
  - `rotationForProgress(p: number, count: number) -> number`: 0..count-1.
  - `centreIndex(rotation: number, count: number) -> int`: rounded and clamped.
  - `bendFor(velocity: number) -> number`: clamped to ±`maxBend`.

- [ ] **Step 1: Write failing tests.**
  - `arcPose(2, 2)` has `x≈0`, `rotY≈0` and `scale === 1.35`.
  - `arcPose(3, 2).x > 0`.
  - `arcPose(1, 2).x < 0`, with `z` less than the centre card's `z`.
  - `rotationForProgress(1, 6) === 5`.
  - `centreIndex(2.6, 6) === 3`.
  - `centreIndex(-1, 6) === 0`.
  - `bendFor(1e4) === 0.35`.
  - `mixPose(a, b, 0)` deep-equals `a`.
- [ ] **Step 2:** Run `npx vitest run tests/unit/arc.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement. Poses sit on a circle in the XZ plane of radius `radius`, at angle `(index - rotation) * stepDeg`.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(v5): arc shelf layout`.

### Task 18: Arc shelf section and scene

**Files:**
- Create: `components/work/SelectedWork.jsx` (replace the placeholder), `components/work/ArcScene.jsx`, `components/work/arcMaterial.js`, `components/work/ArcDeck.jsx` (the phone deck)
- Delete: `components/Projects.jsx`, `components/projects/*` (except `BrowserFrame.jsx` and `EndCard.jsx`, which are reused), `lib/strip.js`, `tests/unit/strip.test.js`, `e2e/projects.spec.js`, `e2e/projectCard.spec.js`, `e2e/projectsHelpers.js`
- Test: `e2e/arc.spec.js`

**Interfaces:**
- Consumes: `arcPose`, `deckPose`, `mixPose`, `rotationForProgress`, `centreIndex`, `bendFor`, `ARC` (Task 17); `homeStrip()` and `END_CARD` (`lib/projects.js`); `SceneView` (Task 1); `WipeLines` (Task 3).
- Produces:
  - `#work` with `[data-arc]`. Desktop pins it for `count × ARC.pinVhPerCard` vh, and scroll drives `rotationForProgress`.
  - `[data-arc-label]`: number, title, year and tags of `centreIndex`, re-wiped on change.
  - `ol[data-arc-list]`: visually hidden but focusable links, one per card (`href` `/work/<slug>`; the end card links to `END_CARD.href`). Focusing an item scrolls or turns the arc to it, and ArrowLeft/ArrowRight move between items.
  - Each card exposes `data-arc-card="<slug>"` through the list, and `onCardActivate(slug, screenRect)` is used by Task 25.
  - On arrival, the cards go from `deckPose` to `arcPose` over 1.2 s when the section enters.
  - Hover traces an electric outline around the card.
  - Bending: the vertex shader curves each plane by `bendFor(scrollVelocity)`.
  - Phone (`< 768` px) or `?tier=lite`: `ArcDeck`, a horizontal swipe deck with inertia and an "01 / 06" counter. On `full` the deck is WebGL with bend; on `lite` it's DOM cards. Either way the cards are links.
  - No JS: the `ol` shows as a visible row of DOM cards.

- [ ] **Step 1: Write the failing e2e.**
  - Desktop: `[data-arc-list] a` count is 6, and the first href is `/work/aloys-travels`.
  - Scrolling through `#work` changes `[data-arc-label]` from "Aloys Travels" to the second strip project.
  - Tab into the list, then ArrowRight, and the label shows the second project.
  - Mobile: `ArcDeck` is visible and swiping left changes the counter to "02 / 06".
  - `?tier=lite` on desktop: DOM cards are visible and there are no page errors.
  - Resizing 1440→900 while pinned mid-section leaves no horizontal page scroll (`scrollWidth <= innerWidth`), and the label still matches the centre card.
- [ ] **Step 2:** Run `npx playwright test e2e/arc.spec.js`. Expected: FAIL.
- [ ] **Step 3:** Implement per spec § 6.3. Textures load when `#work` is within one viewport.
- [ ] **Step 4:** Run the e2e. Expected: PASS on both projects.
- [ ] **Step 5:** Screenshot the deck, the fanned arc and mid-rotation on desktop, and the deck on mobile; view them.
- [ ] **Step 6:** Commit: `feat(v5): 3D arc shelf for Selected Work`.

### Task 19: Skills terminal builds itself

**Files:**
- Modify: `components/Skills.jsx`, `components/skills/Terminal.jsx`
- Test: `e2e/skills.spec.js` (extend)

**Interfaces:**
- Consumes: `WipeLines` (Task 3); the existing `typingSchedule` (`lib/skills.js`).
- Produces: the section heading uses `WipeLines`. The terminal gets `data-build="outline|fill|typing|done"`: its outline draws in 500 ms, the panel fills in 300 ms, then the existing typing schedule starts.

- [ ] **Step 1: Write the failing e2e.** After scrolling to `#skills`, `data-build` passes through `outline` and reaches `done`, and the typed output still matches today's text. With reduced motion it's `done` at once.
- [ ] **Step 2:** Run `npx playwright test e2e/skills.spec.js`. Expected: FAIL.
- [ ] **Step 3:** Implement. The outline is an SVG rect with a `stroke-dashoffset` animation.
- [ ] **Step 4:** Run the e2e. Expected: PASS. Also confirm `e2e/contributions.spec.js` still passes.
- [ ] **Step 5:** Screenshot it mid-build; view it.
- [ ] **Step 6:** Commit: `feat(v5): terminal builds from its outline`.

### Task 20: Timeline with Leadership milestones

**Files:**
- Modify: `lib/timeline.js`, `components/Timeline.jsx`
- Delete: `components/Leadership.jsx`, `e2e/leadership.spec.js`
- Test: `tests/unit/timeline.test.js`, `e2e/timeline.spec.js`

**Interfaces:**
- Produces: `ENTRIES` items may carry `badge: "Leadership"`.
  - Add the four roles from `Leadership.jsx`: District Interact Representative, Assistant District Interact Secretary, Senior Prefect and Club President. Take their years and places from that file, and keep the list oldest first.
  - Head Prefect gets `badge: "Leadership"` and isn't duplicated.
  - The existing exports (`litCount`, `circuitPoints`, `counterYear`, `padLabel`, …) are unchanged.

- [ ] **Step 1: Write failing unit tests.**
  - Exactly 5 entries have `badge === "Leadership"`.
  - Titles are unique.
  - Years are non-decreasing by `counterYear`.
- [ ] **Step 2:** Run `npx vitest run tests/unit/timeline.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement. The badge is a small mono pill next to the title, and the heading uses `WipeLines`.
- [ ] **Step 4:** Run the unit tests and `npx playwright test e2e/timeline.spec.js` (updated for the new count and badges). Expected: PASS.
- [ ] **Step 5:** Screenshot the timeline on desktop and mobile; view it.
- [ ] **Step 6:** Commit: `feat(v5): leadership roles as timeline milestones`.

### Task 21: Lens drifting collage

**Files:**
- Create: `lib/collage.js`, `components/lens/CollageScene.jsx`, `components/lens/collageMaterial.js`
- Modify: `components/Lens.jsx` (pinned stretch, DOM captions, note card; the existing grid of `LensTile`s becomes the `SceneView` fallback)
- Test: `tests/unit/collage.test.js`, `e2e/lens.spec.js` (rewrite), plus `e2e/lens-gallery.spec.js` and `e2e/lens-viewer.spec.js` (adapt)

**Interfaces:**
- Consumes: `FRAMES`, `LENS_NOTE` (`lib/lens.js`); `HALFTONE`, `developMix` (`lib/halftone.js`, ported to GLSL in `collageMaterial.js`); `Viewer` (`components/lens/Viewer.jsx`); `SceneView` (Task 1).
- Produces:
  - `PHONE_PICKS = ["01","04","05","07","09","10"]`.
  - `collageLayout(frames, { mobile: boolean }) -> Array<{ n, x, y, z, w }>`: deterministic, depths spread over `z ∈ [-12, -2]`, hero frames wider. On mobile only `PHONE_PICKS`, in a vertical spread.
  - `cameraZ(progress: number, layout) -> number`: moves from 0 to just past the farthest frame.
  - `focusMix(distance: number) -> number`: 0 (sharp) when within 2 units, rising to 1 at 8.
  - `#lens[data-collage]` is pinned on desktop.
  - Captions `[data-caption="<n>"]` are DOM elements positioned at each frame's projection.
  - Clicking a frame opens `Viewer` at that index. The note card closes the stretch.
  - Keyboard: a hidden, focusable button per frame opens the Viewer.

- [ ] **Step 1: Write failing unit tests.**
  - `collageLayout(FRAMES,{mobile:false}).length === 10`.
  - `{mobile:true}` gives 6 frames whose `n` values equal `PHONE_PICKS`.
  - Two calls deep-equal each other.
  - Every `z` is in [-12, -2].
  - `focusMix(1) === 0`.
  - `focusMix(8) === 1`.
- [ ] **Step 2:** Run `npx vitest run tests/unit/collage.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement. Halftone develop: the photo starts as dots and develops as `cameraZ` nears it. Hover traces an electric outline. Far frames blend in a pre-blurred mip by `focusMix`.
- [ ] **Step 4: Rewrite and adapt the e2e.**
  - Desktop: scrolling through `#lens` moves `[data-caption="01"]`'s screen position.
  - Clicking frame 01 opens the Viewer with its caption.
  - Pressing Tab to a frame button and then Enter opens the Viewer.
  - Mobile: 6 captions.
  - `?tier=lite`: the 10-tile grid is visible.
  - Resizing while pinned leaves no horizontal page scroll.
- [ ] **Step 5:** Run the unit tests and `npx playwright test e2e/lens*.spec.js`. Expected: PASS.
- [ ] **Step 6:** Screenshot the start, middle and end of the stretch on desktop and mobile; view them.
- [ ] **Step 7:** Commit: `feat(v5): 3D drifting Lens collage`.

## Phase E — `/portfolio`

### Task 22: Portfolio grid

**Files:**
- Modify: `components/portfolio/Portfolio.jsx`, `components/portfolio/PortfolioHero.jsx`, `components/portfolio/WorkGrid.jsx`, `components/portfolio/WorkCard.jsx`, `lib/portfolio.js`
- Test: `tests/unit/portfolio.test.js`, `e2e/portfolio.spec.js` (rewrite)

**Interfaces:**
- Consumes: `visibleFilters`, `filterProjects` (Task 8); `WipeLines` (Task 3).
- Produces:
  - `columnShift(progress: number, column: 0|1, vh: number) -> number`: px. Column 0 returns 0; column 1 returns `-progress * 0.18 * vh`.
  - The heading reads "Work" with the count of the current filter in brackets, as `(08)`.
  - Filter chips come from `visibleFilters()`.
  - Grid mode: two columns. The right column is translated by `columnShift` while scrolling. Cards are tall full-bleed shots (`shotsFor(slug).hero`) showing the title, categories and a "+" corner. Cards rise through a staggered mask wipe (`ENTRANCE.staggerMs` reused). Phones get one column with no shift.
  - Each card's shot carries `data-zoom="<slug>"` and links to `/work/<slug>` (Task 25 adds the transition).

- [ ] **Step 1: Write failing unit tests.** `columnShift(0.5, 1, 1000) === -90` and `columnShift(0.5, 0, 1000) === 0`.
- [ ] **Step 2:** Run `npx vitest run tests/unit/portfolio.test.js`. Expected: FAIL.
- [ ] **Step 3: Write the failing e2e.**
  - The heading text contains "Work" and "(08)".
  - There's no "In progress" chip.
  - The "Client" chip changes the count to the client total.
  - 8 card links point to `/work/*`.
  - Desktop has two columns, and the right column's transform changes after scrolling.
  - Mobile has one column.
- [ ] **Step 4:** Implement. Keep the `UpcomingBuild` component file, unused while there are no upcoming projects.
- [ ] **Step 5:** Run the unit tests and `npx playwright test e2e/portfolio.spec.js`. Expected: PASS.
- [ ] **Step 6:** Screenshot desktop and mobile; view them.
- [ ] **Step 7:** Commit: `feat(v5): portfolio offset grid`.

### Task 23: Portfolio list mode with pointer preview

**Files:**
- Create: `components/portfolio/WorkList.jsx`
- Modify: `components/portfolio/Portfolio.jsx` (the Grid/List toggle)
- Test: `e2e/portfolio.spec.js` (extend)

**Interfaces:**
- Produces:
  - `[data-view="grid|list"]` on the portfolio root.
  - List rows `[data-row="<slug>"]` show the number, title, categories and year, divided by hairlines. Each row links to `/work/<slug>`.
  - On desktop with hover, a preview `[data-preview]` follows the pointer, showing the hovered row's shot. It's hidden on phones.

- [ ] **Step 1: Write the failing e2e.**
  - Clicking "List" gives `data-view="list"` and 8 rows.
  - Desktop: hovering row 2 makes `[data-preview] img` src contain row 2's slug.
  - Mobile: no `[data-preview]` is visible.
- [ ] **Step 2:** Run `npx playwright test e2e/portfolio.spec.js`. Expected: FAIL.
- [ ] **Step 3:** Implement. The preview follows the pointer with a lerp on transforms only.
- [ ] **Step 4:** Run the e2e. Expected: PASS.
- [ ] **Step 5:** Screenshot list mode with the preview; view it.
- [ ] **Step 6:** Commit: `feat(v5): portfolio list mode`.

### Task 23b: Loader text, solid blob and a fuller reload

Added by Damian on 2026-11-30. The spec is `design.md` § 5.6. This is a small task: one component, its CSS, and its tests.

**Files:**
- Modify: `components/MorphLoader.jsx`, `app/(site)/globals.css` (the `.morph-loader` rules), `lib/loader.js` (remove `decodeText` and `splitParts` if nothing else uses them; keep the count logic)
- Test: `tests/unit/loader.test.js`, `e2e/loader.spec.js`

**Not touched:**
- the curtain (`lib/curtain.js`, `components/transition/`) and its page-name labels;
- the count's readiness rules (`LOAD`, `stepCount`, `firstPaintCount`): the curtain still holds until 100.
- Check that the lab's loader entry (`components/lab/registry.jsx`) still renders.

**Interfaces:**
- Produces:
  - `[data-blob]` has a 100% electric fill: `fill-electric`, the theme token. `[data-ghost]` and `[data-ring]` are unchanged.
  - The blob has no count inside it.
  - The progress line: on a full load, `[data-progress]` sits under the status and reads `LOADING NNN%`, zero-padded to 3 digits, in mono. It's driven by the same count the curtain waits on. The server HTML's first-paint count (`firstPaintCount`) writes into it.
  - The text:
    - `[data-name]` is "DAMIAN DE CRUZ".
    - `[data-status]` (replacing `[data-coords]`) is built from `HUD.player` and `STATUS` in `lib/site.js`, for example `P1 · ONLINE — BUILDING WEBSITES`.
    - No coordinates.
  - The effect: the name, then the status, arrive with the electric cursor wipe, reusing the `lib/wipe.js` timing and the `WipeLines` block geometry. No glyph noise in the loader.
  - The reload (`data-kind="short"`) shows the solid blob as well; it settles in about 0.8 s while the name and status wipe in. There is no progress line on the reload.
  - Still states: reduced motion, forced colours and no JS show the final text with no motion, as today. Screen readers still skip the loader; the hero carries the name.
  - On narrow panels, the name and status still stack without crossing the curtain's panel seams.

- [ ] **Step 1: Update the unit tests.**
  - Drop the `decodeText` and `splitParts` cases if those functions go.
  - Keep the count tests.
  - Add a test for the progress label: a pure `progressLabel(74)` returns `"LOADING 074%"`, and `progressLabel(100)` returns `"LOADING 100%"`.
- [ ] **Step 2: Write the failing e2e.**
  - Full load:
    - `[data-blob]`'s computed fill opacity is 1.
    - No digits inside `[data-orb]`.
    - `[data-progress]` matches `/^LOADING \d{3}%$/` and reaches `LOADING 100%` before the curtain lifts.
    - `[data-status]` contains "ONLINE".
    - No `°` in the loader.
  - Reload in the same tab: `[data-orb]` is visible and `[data-progress]` isn't.
  - Reduced motion: the final text with no animation.
- [ ] **Step 3:** Run `npx vitest run tests/unit/loader.test.js` and `npx playwright test e2e/loader.spec.js`. Expected: FAIL.
- [ ] **Step 4:** Implement.
- [ ] **Step 5:** Run them again, plus `e2e/hero.spec.js` and `e2e/stage.spec.js`; the hero waits on the curtain. Expected: PASS.
- [ ] **Step 6: Screenshots, viewed.** The full load mid-count and at 100, and the reload mid-settle: on desktop and mobile, in light and dark.
- [ ] **Step 7:** Commit: `feat(v5): loader text, solid blob, fuller reload`.

## Phase F — Project pages and the zoom

### Task 24: `/work/[slug]` case-study pages

**Files:**
- Create:
  - `app/(site)/work/[slug]/page.jsx`;
  - `components/case/CaseHero.jsx`, `components/case/CaseBrief.jsx`, `components/case/CaseMedia.jsx`, `components/case/PhoneFrame.jsx`, `components/case/Mosaic.jsx`, `components/case/MoreProjects.jsx`.
- Modify: `app/sitemap.js`, `lib/pageTransition.js` (`pageOf` accepts `/work/<known slug>`)
- Test: `tests/unit/pageTransition.test.js`, `e2e/work.spec.js`

**Interfaces:**
- Consumes: `PROJECTS`; `caseStudyFor`, `moreProjects`, `shotsFor` (Task 8); `BrowserFrame`; `WipeLines`; `ChapterBackdrop`.
- Produces:
  - `generateStaticParams()` returns all 8 slugs, and `dynamicParams = false`.
  - `generateMetadata` gives the title `"<Title> — Case study · Damian De Cruz"`, the project's blurb as the description, canonical `/work/<slug>`, and `openGraph.images` set to `shotsFor(slug).hero` (a static file).
  - Page sections, per spec § 9:
    - `CaseHero` (`h1` title overlapping the shot, `img[data-zoom-target="<slug>"]`, and the meta column: Client, Role, Stack, Year, plus the tags, which include Spades' "not launched" tag);
    - `CaseBrief` (a "The brief" pill, the statement as `WipeLines`, a paragraph, and "Visit live ↗" → `href`, `target="_blank"`);
    - `CaseMedia` (a full-width hero shot, paragraph 2, `BrowserFrame` with `PhoneFrame` when `phone` exists, and `Mosaic` when `mosaic.length`);
    - `MoreProjects` (two cards from `moreProjects`).
  - Chapters: the media run is `data-chapter="navy"`.
  - `pageOf("/work/aloys-travels") === "/work/aloys-travels"`; `pageOf("/work/nope") === null`.

- [ ] **Step 1: Write failing unit tests** for `pageOf` with a known slug, an unknown slug and a trailing slash.
- [ ] **Step 2:** Run `npx vitest run tests/unit/pageTransition.test.js`. Expected: FAIL.
- [ ] **Step 3: Write the failing e2e.** For every slug:
  - status 200;
  - `h1` equals the title;
  - a "Visit live" link with the project's `href`;
  - 2 "More projects" links, the last project wrapping round to the first two.
  - `/work/nope` returns 404.
  - `/sitemap.xml` lists 8 `/work/` URLs.
  - `/work/ai-studio` has no mosaic and no phone frame.
  - `/work/spades-solutions` shows "not launched".
- [ ] **Step 4:** Implement. The mosaic is a CSS 3D rotated grid drifting on scroll, using transforms only.
- [ ] **Step 5:** Run the unit tests and `npx playwright test e2e/work.spec.js`. Expected: PASS.
- [ ] **Step 6:** Screenshot one full case study on desktop and mobile, and ai-studio's page; view them.
- [ ] **Step 7:** Commit: `feat(v5): case-study pages`.

### Task 25: Card → project zoom and back

**Files:**
- Create: `components/transition/ZoomLink.jsx`, `lib/zoom.js`
- Modify:
  - `components/transition/PageTransitions.jsx` (skip the curtain for zoom navigations);
  - `components/portfolio/WorkCard.jsx`, `components/portfolio/WorkList.jsx`;
  - `components/work/SelectedWork.jsx` (the DOM image bridge over the WebGL card);
  - `components/case/CaseHero.jsx`, `components/case/MoreProjects.jsx`.
- Test: `tests/unit/zoom.test.js`, `e2e/zoom.spec.js`

**Interfaces:**
- Consumes: `intercept` (`lib/pageTransition.js`); `onCardActivate` (Task 18); `data-zoom` and `data-zoom-target` (Tasks 22 and 24).
- Produces:
  - `zoomName(slug) -> "project-" + slug`.
  - `rememberArc(slug)` and `recallArc() -> slug|null`, through `sessionStorage` key `"ddc:arc"`, wrapped in try/catch.
  - `<ZoomLink slug href>{img}</ZoomLink>` wraps the image in React's `<ViewTransition name={zoomName(slug)}>` and navigates with `transitionTypes={["zoom"]}`.
  - Links with `data-zoom` are passed over by `intercept`, which returns null for them, so the curtain doesn't play.
  - In browsers without `document.startViewTransition`, a `ZoomLink` navigates through the curtain instead.
  - The arc bridge: on activation, place a fixed `<img>` with the card's shot at its screen rect, hide the plane, call `rememberArc(slug)` and navigate. On Home mount, `recallArc()` turns the arc to that card before the back transition plays.

- [ ] **Step 1: Write failing unit tests.**
  - `zoomName("aloys-travels") === "project-aloys-travels"`.
  - `rememberArc` then `recallArc` returns the slug, using a stubbed `sessionStorage`.
  - When `sessionStorage` throws, `recallArc() === null`.
- [ ] **Step 2:** Run `npx vitest run tests/unit/zoom.test.js`. Expected: FAIL.
- [ ] **Step 3: Write the failing e2e.**
  - From `/portfolio`, clicking card 1 lands on `/work/<slug>`, and `[data-curtain]` never leaves `idle`.
  - `page.goBack()` returns to `/portfolio` with no blank frame: screenshots every 50 ms for 600 ms all show non-ivory pixels in the card area.
  - From Home, after scrolling the arc to card 3 and clicking it, going back shows `[data-arc-label]` with card 3's title.
  - With `document.startViewTransition` deleted by an init script, clicking a card plays the curtain (`data-curtain` passes `covering`) and lands on the page.
  - From a "More projects" card, it zooms to that project.
- [ ] **Step 4:** Implement. Read `node_modules/next/dist/docs/01-app/02-guides/view-transitions.md` and the `Link` `transitionTypes` docs first. Check that `ThemeToggle`'s `document.startViewTransition` still works while a React view transition isn't running (`e2e/theme-ink.spec.js` must pass).
- [ ] **Step 5:** Run the unit tests, `npx playwright test e2e/zoom.spec.js` and `e2e/theme-ink.spec.js`. Expected: PASS.
- [ ] **Step 6:** Record a video of the zoom and back on desktop and mobile, make contact sheets, and view them.
- [ ] **Step 7:** Commit: `feat(v5): shared-element zoom into case studies`.

## Phase G — Services, privacy, 404, cleanup

### Task 26: `/services` to V5

**Files:**
- Modify: `components/Services.jsx`, `components/services/RecentWork.jsx`, `components/services/WorkRow.jsx`, `app/(site)/services/page.jsx`
- Test: `e2e/services.spec.js` (update)

**Interfaces:**
- Consumes: `WipeLines`; `ZoomLink` (Task 25); `shotsFor` (Task 8); `scrambleText` (`lib/decode.js`) for the FAQ answers.
- Produces:
  - Headings use `WipeLines`.
  - The price cards rise in a staggered mask wipe (110 ms apart).
  - `WorkRow`'s screenshot is a plain image with no decode, wrapped in `ZoomLink` to `/work/<slug>`.
  - FAQ: `details[data-faq]` opens with a smooth height change (`interpolate-size` where supported, else a measured height), and the answer text decodes over 400 ms.
  - The stitched thread (`HowItWorks`), `StartCard` and the services structured data are unchanged.

- [ ] **Step 1: Write the failing e2e.**
  - Every Recent Work shot links to `/work/<slug>`.
  - No element with `data-decode` remains in Recent Work.
  - Opening FAQ 1: the answer's final text equals the source, and the `details` height grows over more than one frame.
  - The prices still match `lib/services.js`.
- [ ] **Step 2:** Run `npx playwright test e2e/services.spec.js`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the e2e. Expected: PASS.
- [ ] **Step 5:** Screenshot desktop and mobile; view them.
- [ ] **Step 6:** Commit: `feat(v5): services page to V5`.

### Task 27: `/privacy` and 404

**Files:**
- Modify: `app/(site)/privacy/page.jsx`, `app/global-not-found.jsx`
- Test: `e2e/notfound.spec.js` (update), `e2e/wipe.spec.js` (point it at the privacy `h1` and drop the temporary wrapper from Task 3)

**Interfaces:**
- Produces:
  - Privacy: `Nav` and `Footer` (V5), and its `h1`/`h2`s use `WipeLines`. The copy is unchanged.
  - 404: a big "404" that decodes through `scrambleText`, a short line, and links to `/`, `/portfolio` and `/services`. No `IsoBoard`.

- [ ] **Step 1: Write the failing e2e.**
  - `/nope` returns 404 with text "404" and 3 links.
  - There's no IsoBoard element (`[data-iso]` or its current selector).
  - The privacy `h1` reaches `data-wipe="done"`.
- [ ] **Step 2:** Run `npx playwright test e2e/notfound.spec.js e2e/wipe.spec.js`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the e2e. Expected: PASS.
- [ ] **Step 5:** Screenshot both pages; view them.
- [ ] **Step 6:** Commit: `feat(v5): privacy and 404`.

### Task 28: Remove the retired V3 pieces

**Files:**
- Delete (each only once nothing imports it):
  - `components/projects/useCardDecode.js`, `lib/cardDecode.js`, `components/projects/skeletons.jsx`;
  - `lib/miniPortrait.js`, `scripts/mini-portrait.mjs`, the `mini-portrait` npm script;
  - `components/Availability.jsx`, `AVAILABILITY` in `lib/site.js`.
  - Their tests: `tests/unit/cardDecode.test.js`, `tests/unit/miniPortrait.test.js`, and any e2e still referencing them (`e2e/scramble.spec.js`, `e2e/gate-fixes.spec.js`, `e2e/copy.spec.js`: update or remove the affected cases).
- Modify: `HANDOFF.md`, `README.md`, `CLAUDE.md` (V5 status: what replaced what, the new commands `process-hoodie` and `render-headset-still`, and the tier query `?tier=`)

- [ ] **Step 1:** Run `npx vitest run` and `npx playwright test`. Record the failures that come from removed features.
- [ ] **Step 2:** Delete the files. Run `grep -rn "useCardDecode\|cardDecode\|miniPortrait\|Availability\|HeroPortrait\|heroDrift" app components lib scripts e2e tests`. Expected: no hits.
- [ ] **Step 3:** Update or remove the failing specs so they describe V5 behaviour.
- [ ] **Step 4:** Run `npx vitest run` and `npx playwright test`. Expected: all pass on both projects.
- [ ] **Step 5:** Update the docs.
- [ ] **Step 6:** Commit: `chore(v5): remove retired V3 pieces and update docs`.

## Phase H — Pre-launch checks

### Task 29: Visual check and copy review pack

**Files:**
- Modify: `docs/v3/perf-probes/visual-check.mjs` (add `/work/aloys-travels` and `/work/ai-studio` to `PAGES`, and a `lite` config with `?tier=lite`)
- Create: `docs/v5/copy-review.md`

- [ ] **Step 1:** With `next dev` on port 3000, build `main` in a separate worktree and serve it on port 3100. Use `git worktree add`; don't share `.next`.
- [ ] **Step 2:** Run `node docs/v3/perf-probes/visual-check.mjs http://localhost:3100 http://localhost:3000 <scratchpad>/visual`. Expected: sheets for every page and config, with no page errors logged.
- [ ] **Step 3:** View every sheet. Fix any layout break and re-run until the sheets are clean.
- [ ] **Step 4:** Collect every `// COPY DRAFT — Damian approves` string (manifesto, hero lede, the 8 case studies) into `docs/v5/copy-review.md`, grouped by page.
- [ ] **Step 5:** Commit: `chore(v5): visual check pages and copy review pack`.

---

## After this plan (not tasks here)

1. **Damian's review gate:** he reviews the copy pack and the live dev site. Fix what he flags.
2. **Perf pass on `v5`:** run it through the webdev perf route, with the October method and rigs (`docs/v3/perf-2026-10-29.md`). Set the `TIER_LIMITS`. The bar is in spec § 7.
3. **Contributions snapshot:** `npm run contributions`, then commit.
4. **Launch:** one PR `v5` → `main`, after the e2e comparison and the visual check. It pauses for Damian. After the merge and deploy, smoke-test the live site, then fast-forward `v5` to `main`.
