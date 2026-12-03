# V5: the full overhaul

This folder is the living record of V5 of damiandc.com. **Starting cold? Read this file first, then [`design.md`](design.md), then [`plan.md`](plan.md).**

## Where we are (2026-12-03): V5 is live

| Track | State |
|---|---|
| Research | **Done.** [`research.md`](research.md) covers 4 Instagram reels, itsoffbrand.com, landonorris.com (including the hero frame by frame), immersive-g.com and the Off+Brand steven-com case study. |
| Design | **Approved by Damian (2026-11-30).** [`design.md`](design.md) was reviewed by a fresh builder-check agent, and every question it raised is answered in the doc. |
| Plan | **Approved by Damian (2026-11-30).** [`plan.md`](plan.md) has 29 tasks in 8 phases (A–H). |
| Build | **Done: Tasks 1–29 (plus 23b) and the final whole-branch review, 2026-12-01.** |
| Revisions | **Round 1 built:** R1–R11 and its whole-branch review, 2026-12-01 ([`revisions-2026-12-01.md`](revisions-2026-12-01.md), [`plan-revisions.md`](plan-revisions.md)). **Round 2 built:** Q1–Q9 plus the added Q4b, and its whole-branch review, 2026-12-01 ([`revisions-2026-12-01-round2.md`](revisions-2026-12-01-round2.md), [`plan-round2.md`](plan-round2.md)). See "Where it stopped" below. |
| Post-round-2 fixes | **Built 2026-12-02** (Damian's direct requests, not a plan): see "Where it stopped". |
| Perf pass | **Closed 2026-12-03** (baseline, PROVE, rounds 2 and 3, the final pass and the Redmi re-check; the record is [`perf-2026-12.md`](perf-2026-12.md)). The phone theme switch's restyle and the phone deck zooms are accepted known limits. |
| Launch | **Merged to `main` by PR #14 (2026-12-03) and deployed.** Next 16.5.0, dependencies updated, `npm audit` 0. `v5` is fast-forwarded to `main` again, and the "keep `v5` level with `main`" rule is back on. |

V5 reached `main` by PR #14 (2026-12-03). New work branches off `v5` (level with `main`) and reaches `main` by PR. Never push without Damian's go-ahead, and never push to `main` (it auto-deploys).

## Build progress (resume here after a context clear)

**The detailed record is the SDD ledger, `.superpowers/sdd/plan/progress.md`** (git-ignored, local only). It holds the pre-flight scan, every ruling, each task's commits and fix rounds, the deferred minors for the final review, and the `CARRY →` notes each later task must honour. To resume:

1. Invoke the `subagent-driven-development` skill, run its `scripts/sdd-workspace` on `docs/v5/plan.md` (it prints `.superpowers/sdd/plan`), and follow its `references/resuming.md`. Trust the ledger and `git log` over memory.
2. Read the ledger end to end. Before dispatching a task, grep it for `CARRY → Task <N>` and put those notes in the dispatch.
3. Check the working tree. If a task was cut off mid-way (it has happened twice, on usage limits), its uncommitted work is still there: resume or re-dispatch that task from the tree, don't start over.

**Done (all on `v5`, unpushed), each with a task review and fix rounds:**

| Task | What | Commits |
|---|---|---|
| 1 | 3D stage, device tier, `SceneView` | `02e46af`..`0ea5f1a` |
| 2 | Cursor-wipe timing (`lib/wipe.js`) | `5169a3f`..`8372adc` |
| 3 | `WipeLines` | `e128309`..`73473b3` |
| 4 | Chapter colours | `d6ae8eb`, `dc3d3da` |
| 5 | Site data (nav, status, HUD) | `8453a35`, `008686b` |
| 6 | Nav and full-screen menu | `8930a97`, `8b5f6ab` |
| 7 | Footer card | `d479ad9`, `8ab9717` |
| 8 | Projects live, case-study data, filters | `691bdee`..`1ee5ee1` |
| 9 | Case-study captures | `0cbbba4`..`2865c03` |
| 10 | Hoodie cut-out | `a3914f1`, `f1fe8d0` |
| 11 | Headset and visor model (built from primitives) | `3780a5a`, `c189915` |
| 12 | Hero layout, HUD and arrival (DOM) | `ce30da6`, `b7f886a` |
| 13 | 3D wireframe headset and visor | `9eac0ea`..`2ad9fd9` |
| 14 | Trail reveal, ghost loop, taps | `948cb8d`, `4d66e39` |
| 15 | Hero → About handoff on scroll | `6274330`, `c4caa82` |
| 16 | Home order, About manifesto, chapters wired | `e2be12d`, `c1ea082` |
| 17 | Arc layout (pure, `lib/arc.js`) | `e4e1844`, `1cd0db9` |
| 18 | 3D arc shelf for Selected Work | `9d28f94`..`5c28f44` |
| 19 | Skills terminal builds itself | `2899af9`..`49d9063` (`e309ff9`, a chapters test retarget, sits inside) |
| 20 | Timeline with Leadership milestones | `dee7cb7`..`db8536d` |
| 21 | Lens drifting collage (3D) | `51bdbbe`..`917f22b` |
| 22 | Portfolio offset grid | `0177b5b`..`4cbeb63` |
| 23 | Portfolio list mode with pointer preview | `0a1359d`..`e669c7f` |
| 23b | Loader text, solid blob, fuller reload (added by Damian; design § 5.6) | `b4af619`..`abfa17e` |
| 24 | `/work/<slug>` case-study pages | `8213259`..`d50eebc` |
| 25 | Card → project zoom and back | `7489879`..`a72da29` (`4806785`, a Task 23b test fix, sits inside) |
| 26 | `/services` to V5 | `8aef604`..`c944316` |
| 27 | `/privacy` and 404 | `35f3068`..`620e718` |
| 28 | Remove the retired V3 pieces, docs | `5ca7df1`..`80e2f79` |
| 29 | Visual check and copy review pack | `f411d16`..`8528942` (the scroll-in reveal fix, `80a1c19`, sits inside) |
| Final review | Whole-branch review (opus) and one fix wave | `7764270`..`d954d2f` |

**Where it stopped (2026-12-03, night): post-launch fixes on `v5`, for a small PR to `main`.**
- **Mosaic jitter (every case study):** on the first pass the drift started only once the reveal wipe had opened (the wipe's clip-path hid the frame from its IntersectionObserver), so the grid snapped ~33 px into place. `Mosaic.jsx` now observes the wipe (as `lib/eagerNear.js` does); a probe of the first pass shows the drift already running as the wipe opens, with no jumps. One ~65 ms frame as the wipe first opens remains (rendering, no script); not chased.
- **Theme switch slower (Damian):** about 700 ms in all, every phase 1.7× (off 255, hold ≥100, on 340 ms; it was 150/60/200).
- **Home share card:** `public/og.jpg` is the V5 hero (`scripts/capture-og.mjs`; it was the V3 ASCII portrait), served as `/og.jpg?v=5` so social caches refetch. `/services` keeps its card. The Person structured-data image is still the suit portrait (`public/hero/portrait.webp`), by the earlier decision.
- Also live already (PR #14): the calendar's current-week fix, the daily contributions workflow, the Portfolio shots from V5, ai-studio's full shot set. `e2e/work.spec.js`'s two ai-studio tests are updated for it.
- **Open:** the 9 `CONFIRM (Damian)` copy notes in `lib/caseStudies.js`; the Portfolio case study's About shot is weak (mostly the portrait).

**Where it stopped before that (2026-12-03, evening): V5 launched (PR #14, merged and deployed 2026-12-03).**
- The combined test pass ran (full record: [`perf-2026-12.md`](perf-2026-12.md) → "Final pass" and "Redmi re-check"). Lighthouse desktop 95-99 on every page; scrolling 59-60 desktop 4×, 56-60 on the Redmi; the CRT theme switch and the zooms faster than PROVE.
- Fixed from it: Lens frame 06's asset hash (`f6dd3cb`), the Lens photos re-encoded and preloaded only near (`c1af652`), `data-near` under mask wipes (`78f1a65`), the zoom shot decoded off the main thread (`6441a67`).
- **Accepted known limits (Damian):** the phone theme switch's restyle, and the phone deck zooms (Back → deck waits 611-679 ms; deck → case study 51-53 fps).
- Done: `npm run contributions` (`425aa9e`), Next 16.5.0 + `npm audit fix` (`26a96b4`, 0 vulnerabilities), the other deps (`cd05956`, all minor/patch). Full e2e on them: 866 passed; the 6 that failed under load all pass on re-run (timing flakes).
- The launch: sitemap dates set to 2026-12-03 (`8dff206`); the whole diff against `main` scanned (no personal data or secrets; all 617 new images free of EXIF/XMP/IPTC); the visual check of live `main` against the `v5` production build (0 page errors on `v5`). PR #14 recorded the SpecClaw exemption (personal portfolio, not BISTEC work) and Damian merged it on 2026-12-03.
- **Open after launch:** the 9 `CONFIRM (Damian)` copy notes in `lib/caseStudies.js` (facts read off the clients' sites); the "Portfolio" project's shots still show the V3 site and could be retaken from V5. After the merge, fast-forward `v5` to `main` and push both.

**Where it stopped before that (2026-12-03, later): Damian's build-then-test batch is built; nothing in it is measured yet.**
- Damian's rule from here: build what he asks, then test everything once at the end (memory `feedback_build_then_test`).
- Built on `v5`, unpushed, each with `npm test` and its touched e2e only:
  - `5eca4e7`: the theme switch is a **CRT channel change** (an overlay squeezes to a line, blue static, the theme flips while covered, it opens back up). No view transition.
  - `5b3d608`, `8610a0b`: Lens/gallery photos are build-time sized AVIF/WebP (`npm run optimize-photo-sizes`, `public/photography/sized/`, `lib/photos.*`, `components/Photo.jsx`); the next Lens frame preloads; below-fold images go eager about one viewport early (`lib/eagerNear.js`).
  - `84affbd`: the card ↔ case-study zoom is a compositor flight (`components/transition/zoomFlight.js`, `lib/zoom.js`). Nothing calls `startViewTransition` any more.
  - `6567a77`: the headset has **no holographic visor** (Damian, 2026-12-03), in the model (`npm run build-headset`), both layers and the still (`npm run headset-still`).
  - A helmet easter egg (a HUD toggle that suited up an armoured helmet over the headset) was built and then **scrapped by Damian (2026-12-03)**: its code and spec are reverted. Don't bring it back unasked.
- **Next:** one combined test pass when Damian says: full e2e, the perf re-measure (adapt `theme-trace.mjs`/`theme-matrix.mjs` and `zoom-trace.mjs`, which still hook `startViewTransition`), and the visual check. Then `npm run contributions`, the Next upgrade, the launch PR (record the SpecClaw exemption in its description).

**Where it stopped before that (2026-12-03, about 00:30): the perf pass is built; Damian is inspecting it by hand.**
- Everything is on `v5`, unpushed, through `a18530f`. The full record (baseline, PROVE, rounds 2 and 3, Damian's calls) is [`perf-2026-12.md`](perf-2026-12.md). Last full e2e: **854 passed, 0 failed**; `npm test` 399 passed.
- Built: sized project shots (`1e8f039`..`5556074`), the Skills wave per column (`fce0b05`), arc/deck AVIF (`11c3fc9`), the LCP clip under the curtain for the LCP images only (`0ccd9ad`, which replaced `db19f8a`'s `:has()` rules), the Timeline/services circuit `--d` (`73a831b`), the contact board on the compositor (`ae64009`), the Lens sampling once (`80d8630`), the headset kept across pages (`03139e8`). Dropped: the TAP TO PLAY hint (`e6b7ea9`).
- Where it stands against the bar (PROVE plus rounds 2 and 3): Lighthouse desktop 94-99 on every page; scrolling 57-60 fps on the 4× desktop and 58-60 on the Redmi everywhere. **The theme switch is the one real lag** (desktop 4× 40-47 fps, phone 14-25 fps with a 180-660 ms start delay): Chrome's view-transition restyle plus the phone GPU re-raster, **accepted by Damian as a known limit**. The card → case-study zooms sit at about 50-51 fps (same view-transition cost), borderline.
- The final PROVE (a full re-measure at `a18530f`) was stopped part-way at Damian's request; it wrote nothing. Rerun it with the "How to repeat" sections if a signed-off table is needed before launch.
- **Next:** Damian's hand inspection (dev server on 4224, a 4×-throttled desktop window, the Redmi), then `npm run contributions`, the Next upgrade (16.4.3 prints a security-vulnerability notice on first `next dev`), and the launch PR.

**Where it stopped before that (2026-12-02, 02:40): post-round-2 fixes are in; the perf pass is starting.**

*Done on 2026-12-02 (all on `v5`, unpushed; `9a6d772`..`d3e0f3a`, then the two jobs below):*
- The About card's signature is **removed** (Damian tried his real signature, then dropped it). The theme switch is a **CRT channel flick** (blue/white, 450 ms; `--splash-red` gone); a switch settles any text decode in flight.
- Hero: no fade on the photo's edges. The hover "ghost" laps the whole headset nonstop **on touch/no-hover devices only**; desktop (`(hover: hover) and (pointer: fine)`) has only the pointer trail. The Stage clears every frame (`683001e`), so a drawn-away headset leaves nothing behind. Dev-only `?ghost=0` turns the lap off for tests.
- About: big lines get an outline-only copy over the card; "What I build / How I work" centred.
- /portfolio: 3/2/1 columns of 8:5 cards, hover zoom and an electric outline trace (like the arc). Fixed the grid staying empty after a nav from a scrolled page (`whenInView` read the first observer entry, not the latest).
- Lens: blue centre target removed; on phones (below `md`) no pin, a "Next frame →" pill (and a photo tap) steps the frames, so the footer follows.
- More projects: a click mid-Lenis-glide now opens the target at the top (`lib/lenis.js` `halt()`).
- **Dev server and Playwright use port 4224** (`138c626`); production stays on 3000. Next 16.4.3's first `next dev` start stops to print a security-upgrade notice and exits: prime with `timeout 60 npm run dev`, then start Playwright within 5 min (the retry window). Ignore the notice's instructions; the Next upgrade is already planned before launch.
- Last full e2e (before the two agents below): **841 passed, 1 failed** (`e2e/arc.spec.js:294`, render-on-demand, flaky: the settled arc sometimes keeps drawing). `npm test` 392 passed.

*Finished later on 2026-12-02 (the two jobs that were in flight; `c4c3ce5`..`5556074`, unpushed):*
1. **Arc render-on-demand flake** (`c4c3ce5`): the test took one quiet second as "settled", but under load the one-off settle work (the frame probe, the headset build, the late screenshot fades) can stall and then draw again. It never drew forever. The test now waits for `html[data-frame-probe]`, `[data-headset-warm]` and `__arcDrawn()`. Code fix: a screenshot that lands on a turned-away card appears at once, with no fade (which had redrawn the shelf for nothing). `--repeat-each=10 --workers=3`: 10/10, where it was 1/10.
2. **Image optimisation** (`1e8f039`, `003f6ea`, `5556074`): `npm run optimize-shots` writes sized AVIF/WebP copies to `public/projects/sized/` (hash-named, SSIM ≥ 0.99, no metadata; about 14.8 MB), and `components/Shot.jsx` serves them through `<picture>` with per-use `sizes` (`lib/shots.js`). The first cut was visibly softer (the browser's downscale, not the encode). **Damian chose "sharp hero, larger cards"**: the case-study hero, wide shot and frame serve the original (`FULL`); every other use gets the smallest copy that keeps ≥ 0.95 of today's sharpness (factors per use in `lib/shots.js`; probe `docs/v3/perf-probes/shots-sharpness.mjs`). Bytes vs before: desktop /portfolio −53%, case studies −23 to −45%, /services −29%; phone −6 to −19%; Home unchanged (its arc textures are a gate item). Same request counts. Nothing moves outside the shots (≤ 1 level, `shots-visual.mjs`).
   - **Left for the PLAN gate:** the arc textures (AVIF at 1440 saves about 60–110 KB on Home), the Home DOM arc cards (they share the texture URL), the viewfinder inputs.
- Full e2e after both: **857 passed, 0 failed** (`--workers=3`). `npm test` 399 passed.

*Next: the perf pass* (`/webdev` perf route; memory `project_perf_pass_2026_12`). Damian's rules:
- **Look:** design locked, a fix ships only if a pixel diff proves it identical; **visually-lossless image re-encodes may ship without asking**; anything else that shifts pixels goes to the gate with its gain and max pixel diff.
- **Bar:** 60 fps target, average ≥ 55, nothing much under 50, on the **Redmi Note 8 Pro over USB** and a **4× CPU-throttled desktop**; **Lighthouse desktop ≥ 90 on every page**; mobile load judged by slow-link first loads on local production builds (localhost mobile LCP is unreliable; v5 isn't deployed).
- **Scope:** Home (all sections), /portfolio and the case studies, /services, /privacy. Not the lab.
- **Allowed:** headed browser windows; driving the Redmi (adb at `%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe`, device `kbxkr469baeufyv4`; it must be awake, unlocked, upright, Chrome in front; ask Damian to do that before phone runs).
- **How:** production builds in scratch git worktrees with their **own `npm ci`** (never junction `node_modules`: removing a worktree with a junction emptied the main `node_modules` once), served on ports 4230/4231; never `npm run build` in the main checkout while `next dev` runs. Reuse `docs/v3/perf-probes/` and the method in [`../v3/perf-2026-10-29.md`](../v3/perf-2026-10-29.md) (presented frames on the phone, thermal checks, CSS-override isolation, frame-matched diffs, interleaved Lighthouse).
- **Order:** MEASURE (baseline) → PLAN gate (candidate fixes with isolated gains, pixel-identical or not) → build the identical ones → PROVE → SHIP gate. Then `npm run contributions`, the Next upgrade, the launch PR.
- **Still open for Damian:** [`copy-review.md`](copy-review.md) Round 2 gate items not yet settled (the big About lines draft, hold length, viewfinder HUD copy, tier "none", LinkedIn mark).

**Where it stopped before that (2026-12-01): round 2 is built; next is Damian's gate.**
- Round 2 ran subagent-driven (ledger `.superpowers/sdd/plan-round2/progress.md`, git-ignored). Each task had a review and fix rounds; then a whole-branch review (opus) and one fix wave, re-reviewed clean.
- Commits `101eb63`..`9a6d772` on `v5`, unpushed. Last full e2e: 816 passed, 1 known flake (services "mono buttons scramble") that passes alone. `npm test` 402 passed.
- Added task **Q4b**: after Q3 the hero headset's depth-only occluder punched a headset-shaped hole in the arc (shared depth buffer). Fixed; the Stage comment records the trap.
- The final review found the landed hero scene still redrew the canvas on every scroll below About (about 140 draws per 20 wheel ticks). Fixed: 0 draws at `#lens` and `#timeline`, with an e2e draw-count test.
- **Damian's gate:** [`copy-review.md`](copy-review.md) has a "Round 2" section with every open call: the DDC letterforms, the big About lines (COPY DRAFT), the hold length, the viewfinder's timing and HUD copy, tier "none" getting the still strip, the phone hero centring, the LinkedIn mark, and the splash red `#D6334B`.
- **After the gate,** in order: e2e hardening, the perf pass (its OBSERVE list is in the round-2 ledger: the Q8 mask animation, the scroll-path reads), `npm run contributions`, upgrade Next, then the launch PR.

**Round 2 (for the record): what it changed.**
- Damian looked at the round-1 build on the dev server and asked for round 2. His answers to three question rounds are in [`revisions-2026-12-01-round2.md`](revisions-2026-12-01-round2.md) (it wins over round 1 and `design.md`). The plan is [`plan-round2.md`](plan-round2.md), Q1–Q9, in order.
- What round 2 changes:
  - the hero minimises to a centred 4:5 card, Lando-style, and a "DDC" signature draws itself;
  - Selected Work cards go to 85%, with no spread-in;
  - the Lens becomes a DOM camera viewfinder (no 3D);
  - case studies get one browser window around the mosaic and an 80% main image;
  - the footer socials become logo pills;
  - body text never decodes;
  - the theme splash gets a scanline/RGB edge;
  - and a hero hover bug is fixed (the hard edge at the stage box, debug first).
- **The signature:** Damian let the controller look at his real signature for its concept only. The concept is written in words in the round-2 spec § 2, and that text is all an agent may get. Never trace, copy, commit or pass on the original (see the memory rule).
- The whole-branch review of round 1 said "ready for the gate". Its minors are fixed (`f90da23`). The final full e2e at `ba22e38` was 819 passed, 0 failed.

**Round 1 (for the record): the revisions R1–R11.**
- The V5 build (Tasks 1–29, plus 23b) and its final whole-branch review are done.
- Damian reviewed the result on the dev server and asked for revisions. His answers to five question rounds are the spec: [`revisions-2026-12-01.md`](revisions-2026-12-01.md). It wins over `design.md` where they conflict.
- The plan was [`plan-revisions.md`](plan-revisions.md). It ran subagent-driven in its own workspace (`scripts/sdd-workspace docs/v5/plan-revisions.md` prints `.superpowers/sdd/plan-revisions`; its `progress.md` is the ledger, with every commit, fix round and ruling).
- **Built, each with a task review and fix rounds (all on `v5`, unpushed):**

| Task | What | Commits |
|---|---|---|
| R1 | One theme, desktop navbar, contact in the footer | `8e30228` |
| R2 | One text effect per font; loader blob count | `4311458`, `caa4d4f` |
| R3 | Hero crop, arrival from below, bigger visor | `9816601`, `e348a43` |
| R4 | Hero eases into a square with a designed signature | `77c2a8a`, `527c98e`, `d50c7b8` |
| R5 | Cursor mist site-wide | `ad00079`, `4385ccd`, `9d2ea4e` |
| R6 | 16:10 work cards, about three on the arc | `c4f95fe`, `fca12d8`, `c3c05f6` |
| R7 | Lens as a pinned horizontal strip on a curve | `cd69fbb`, `8517369`, `d5dc332` |
| R8 | Case-study framing, Visit live pill, new Interact screen | `819f4b1`, `7eee10b` |
| R9 | /services Recent Work: tilt, pills, overlap guard | `2fbfd11`, `05c6fb2` |
| R11 | /services offer cards, How it works step band, Lens link pill | `1570ee8`, `dd49d4d` |
| R10 | Visual check (30 sheets, main vs v5) and copy pack | `b0ec900` |
| Review | Whole-branch review of the revisions (opus): ready for the gate; its minors are fixed after it | — |

- **Signature rule:** never open, copy, trace or commit Damian's real signature, and never pass its path to an agent. R4 designs one from an OFL script font.
- Then Damian's review gate:
  - [`copy-review.md`](copy-review.md) holds every draft line, every fact to confirm, and the open design calls (R10 refreshes it).
  - [`build-rulings.md`](build-rulings.md) lists every decision made on his behalf during the build.
- **After the review gate, in order:**
  1. An e2e-hardening step: replace the fixed sleeps in `zoom.spec`, `services.spec` and `deeplink.spec` with state waits.
  2. The perf pass (the list below).
  3. `npm run contributions`.
  4. The launch PR, which also updates the sitemap dates for `/`, `/portfolio` and `/services`.
  5. After launch, shared hooks: `useLenisScroll`, `usePinnedTrack`, and one reveal mechanism.
- Test notes:
  - Specs that scroll by absolute offsets wait for the layout (`layoutSettled()` in `e2e/helpers.js`), because pinned sections land after load.
  - The machine is often shared with another session's Next servers. Run the full e2e at `--workers=3` and rerun the known load flakes alone.

**Model tiers (Damian, 2026-11-30):** smaller work gets cheaper models.
- Haiku: pure-lib or small tasks, tiny fix rounds.
- Sonnet: mid tasks, fix rounds, task reviews and scoped re-reviews.
- Opus: only heavy judgment work (a 3D scene, a large review).
- A fix round on a big task may go to a fresh Sonnet agent with the brief, the report file and the findings, instead of resuming an Opus implementer.
- Tiny diffs (a few lines) may be checked by the controller instead of a re-review seat. Ledger it.

**Usage limits:** agents get cut off at the 5-hour cap. Resume the same agent with SendMessage after the reset; its work is saved. If an agent keeps re-sending the same report while "waiting on background work", stop it with TaskStop (SendMessage still resumes it later).

**Contracts later tasks rely on** (details in the ledger):
- **Chapters:** sections opt in with `data-chapter="navy"` (ivory is the default). Anything that must keep one colour whatever the scroll (the menu, the footer card) uses `data-chapter-fixed="navy|ivory"`, never `data-chapter`, or it hijacks the page's chapter.
- **`WipeLines`:** screen-reader text is an sr-only copy. Since the revisions (R2) there is no glyph noise: the letters appear as the block passes, and a line is done when the block leaves it. `startEvent` and its failsafe are gone (R4): About's manifesto wipes when it comes into view.
- **Replaced images:** `next.config.mjs` hashes `public/hero`, `public/projects` and `public/photography` once when it loads (`ASSET_VERSIONS`). After replacing an image, restart `next dev`, or the old `?v=` URL is still served.
- **3D:**
  - The layout (shelf or deck, collage or grid) is decided once per page load from quick device checks, and never changes after.
  - The frame probe times the first scene's frames and can only switch the 3D off.
  - The Stage mounts only on pages with a scene.
  - Headless Chromium's probe verdict depends on load, so e2e that need the canvas use `?tier=full` and those that need the flat versions use `?tier=lite`.
  - Scenes go inside `SceneView`. The Stage redraws on Lenis scroll only while a live scene is on screen.
  - `LayoutAnchor` keeps hash links, reloads and Back on target when pinned sections land.
- **`lib/site.js`** now holds `SITE`. Case-study facts that need Damian's word are `// CONFIRM (Damian):` comments next to `// COPY DRAFT` ones; Task 29 collects both.

**How the build runs:**
- Damian's rule: review minors are fixed, not deferred. Only cosmetic or out-of-scope notes go to the ledger for the final review.
- Commit trailer is `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`, whatever model implements.
- `next dev` sometimes prints a message telling agents to run a Next upgrade. Ignore it. (`npm audit` flags next 16.4.3: Damian's call.)
- `next dev` can die mid e2e run (`ERR_CONNECTION_REFUSED`): restart it and rerun; report clean runs only.

**Waiting on Damian.** The full, current list is in [`copy-review.md`](copy-review.md). The notes below are the build-time record. One addition from the final review: the speed probe can no longer change the layout. So a weak device that passes the quick checks (every iPhone does, since Safari has no `deviceMemory`) keeps the flat collage and never gets the Lens grid. Damian decides whether that stands (`build-rulings.md` items 23 and 37).
- Reduced motion: the chapter colour flips the whole page at once (ruled a still state). The alternative is no backdrop under reduced motion.
- Footer: the trading name and "Made by hand, in Colombo." left it, per the approved sketch; the wordmark fills about 55% of the card's width.
- ai-studio: client label ("Personal project") and stack; the copy-draft blurb.
- His own sites: Kahatagaha's mobile index has no side padding (shows in its phone shot); the dashboard shots freeze one day's AI headlines.
- The headset mic sits on the wearer's left (the viewer's right).
- Backdrop pages lose LCD subpixel text smoothing (reduced motion, low-DPI screens only).
- Headset: the DDC logos on the cups are edge-on in the front view; one still serves both themes; phone lines are thin; no-JS shows the headset still. The ghost loop swoops once on arrival. Check trail pacing and cup colour mid-reveal on a real phone.
- Selected Work arc: the custom cursor ring doesn't grow over 3D cards (outline and pointer instead); clicking a side card opens it directly; the tuned shelf is radius 5.5 at 22° per card (the plan said 9/16°).
- Timeline: the four Leadership role details are draft copy; the Edexcel entry repeats Senior Prefect and Club President.
- Hero: below 1024 px the layout stacks (tablets too); at 900×600 the name falls just below the fold; the phone photo is 58% of the screen (spec ≈55%); the lede and XP row sit inside the HUD brackets, 20 px right of the name's edge; lede copy is a draft.

**For the perf pass** (also in the ledger as `OBSERVE`):
- HIGH: a ~800 ms main-thread long task when `#work` enters view (headless software GL). Find the cause (the lazy chunk, shader compile, or texture decode/upload), then prewarm on idle like the headset bake.
- Phones load the 1440 px screenshots as arc textures.
- StageCanvas invalidates on every Lenis scroll while the stage is on screen.
- Load-sensitive e2e: `hero:144`, `chapters:285`, `stage:69`, the arc drag test, and the 0.94 s cover test.
- From the final review:
  - Lenis scroll handlers mix layout reads and style writes in the same tick (hero exit, SelectedWork, Viewfinder, Mosaic, WorkGrid).
  - The chapter switch sets `transition` on every element under `body > *` for 600 ms.
  - Every redraw runs all three scenes' `useFrame`, and each reads `getBoundingClientRect`.
  - The `#work` long task is most likely the lazy shader compile, so prewarm with `compile`/`compileAsync` on idle (arc and Lens).
  - three.js now loads while the curtain lifts into Home after `/services`.
  - On a deep link the probe times frames while no scene is on screen, which biases it to "full". Count frames only while a live scene is on screen.
  - Re-tune `TIER_LIMITS`.
  - Run the FAQ, zoom and menu fallbacks in WebKit and Firefox before launch (only Chromium was installed).

## Start here: building V5

1. Read `design.md` and `plan.md` in full.
2. **Execution method: subagent-driven** (Damian, 2026-11-30). Use the `subagent-driven-development` skill. A fresh implementer runs each task, a fresh reviewer checks it before the next starts, and one whole-branch review runs at the end. Work through the tasks in order from Task 1; each ends in its own commit on `v5`.
3. Damian likes to see UI changes. Open the dev page at visual gates and send screenshots.

## How V5 ships

- **One branch, one launch** (Damian). All of V5 is built on `v5` and reaches `main` in one PR, after the perf pass, the e2e comparison and the visual check. A push to `main` auto-deploys.
- **While V5 is being built, `v5` can't be fast-forwarded to `main`.** A live fix goes to `main` from its own branch, then `main` is merged *into* `v5`. Once V5 launches, the two are level again and the usual fast-forward rule returns.
- **The perf pass runs on `v5` before the launch PR,** using the October method (`../v3/perf-2026-10-29.md`). Fixes must be pixel-identical. The bar is in `design.md` § 7.

## Key decisions (all are in `design.md`; this is the short list)

- **Identity:** the hoodie portrait (ChatGPT-made from Damian's photo; its C2PA credentials say so; it has no GPS) with a **3D wireframe gaming headset and a one-piece holographic visor**, plus a light game HUD:
  - the "P1" tag;
  - the "● ONLINE — Building websites" status;
  - the "XP … LVL 2" bar.
  - The suit headshot (`public/hero/portrait.webp`) stays only as the structured-data Person image.
- **The headset follows Lando Norris's hero:**
  - faint ink wireframe with an electric scan;
  - a fluid cursor trail that shows the "in-game" headset (matte black, RGB rings in electric blue or white only, DDC logos) and the visor (clear blue glass with glowing edges);
  - a small reveal held under a resting cursor;
  - a ghost trail when idle;
  - on phones, taps plus a "TAP TO PLAY" hint.
  - The headset never turns.
- **Glyph noise is for text only.** Headings use the electric cursor wipe. Images and cards use block or mask wipes.
- **3D (react-three-fiber) in two places:** the hero headset and the Selected Work arc shelf (the Lens is a DOM viewfinder since round 2). It's one canvas, and weak phones automatically get the still and flat versions.
- **Chapter colours** ease ivory ↔ navy. The footer card sits on ivory.
- **Every project gets a `/work/<slug>` case study,** 8 in all. Spades Solutions gets a full page even though it isn't launched (Damian), and ai-studio is now live at `studio.damiandc.com`. Cards zoom into the pages with React `<ViewTransition>`.

## Files outside the repo the build needs

- **Hoodie original:** `c:\Users\Damian\Downloads\Calm Portrait in a Navy Hoodie.png`. Never commit it; plan Task 10 processes it.
- **ai-studio shot:** `c:\Users\Damian\Downloads\ai-studio-1440x900.webp`, already cropped. Plan Task 8 copies it into `public/projects/`.
