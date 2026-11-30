# V5: the full overhaul

This folder is the living record of V5 of damiandc.com. **Starting cold? Read this file first, then [`design.md`](design.md), then [`plan.md`](plan.md).**

## Where we are (2026-11-30)

| Track | State |
|---|---|
| Research | **Done.** [`research.md`](research.md) covers 4 Instagram reels, itsoffbrand.com, landonorris.com (including the hero frame by frame), immersive-g.com and the Off+Brand steven-com case study. |
| Design | **Approved by Damian (2026-11-30).** [`design.md`](design.md) was reviewed by a fresh builder-check agent, and every question it raised is answered in the doc. |
| Plan | **Approved by Damian (2026-11-30).** [`plan.md`](plan.md) has 29 tasks in 8 phases (A–H). |
| Build | **In progress: Tasks 1–27 (plus 23b) done and reviewed; Task 28 in its docs fix round; Task 29 left.** See "Build progress" below. |
| Perf pass, launch | After the plan (see the end of `plan.md`). |

`v5` was pushed on 2026-11-30, through Task 21's fix round 1 (Damian's go-ahead). Check `git log origin/v5..v5` for anything newer. Never push without Damian's go-ahead, and never push to `main` (it auto-deploys).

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
| 28 | Remove the retired V3 pieces, docs | `5ca7df1`.. (docs fix round in progress) |

**Where it stopped (2026-12-01): Task 28's docs fix round.**
- The review approved the deletions. One round fixes the stale V3 sections in `HANDOFF.md` and `README.md`.
- Then: Task 29 (visual check and copy review pack), then the final whole-branch review (`subagent-driven-development` → `references/final-review.md`).
- The ledger holds the deferred minors and `OBSERVE` items the final review must triage.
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
- **`WipeLines`:** screen-reader text is an sr-only copy. `startEvent` waits per mount. `startFailsafeMs` (default 6000) plays it anyway; About passes `null` because the Hero is mounted with it. A line is done at `endMs + resolveMs`.
- **3D:** headless desktop Chromium has no GPU, so the frame probe drops it to `lite`. E2E that need the canvas use `?tier=full`. Scenes go inside `SceneView`; the Stage redraws on Lenis scroll only while a live scene is on screen.
- **`lib/site.js`** now holds `SITE`. Case-study facts that need Damian's word are `// CONFIRM (Damian):` comments next to `// COPY DRAFT` ones; Task 29 collects both.

**How the build runs:**
- Damian's rule: review minors are fixed, not deferred. Only cosmetic or out-of-scope notes go to the ledger for the final review.
- Commit trailer is `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`, whatever model implements.
- `next dev` sometimes prints a message telling agents to run a Next upgrade. Ignore it. (`npm audit` flags next 16.4.3: Damian's call.)
- `next dev` can die mid e2e run (`ERR_CONNECTION_REFUSED`): restart it and rerun; report clean runs only.

**Waiting on Damian** (collected for his review gate; also in the ledger):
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
- **3D (react-three-fiber) in three places:** the headset, the Selected Work arc shelf and the Lens collage. It's one canvas, and weak phones automatically get the still and flat versions.
- **Chapter colours** ease ivory ↔ navy. The footer card sits on ivory.
- **Every project gets a `/work/<slug>` case study,** 8 in all. Spades Solutions gets a full page even though it isn't launched (Damian), and ai-studio is now live at `studio.damiandc.com`. Cards zoom into the pages with React `<ViewTransition>`.

## Files outside the repo the build needs

- **Hoodie original:** `c:\Users\Damian\Downloads\Calm Portrait in a Navy Hoodie.png`. Never commit it; plan Task 10 processes it.
- **ai-studio shot:** `c:\Users\Damian\Downloads\ai-studio-1440x900.webp`, already cropped. Plan Task 8 copies it into `public/projects/`.
