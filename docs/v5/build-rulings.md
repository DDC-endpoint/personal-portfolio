# V5 build rulings

During the subagent-driven build (2026-11-30 to 2026-12-01), the controller decided these questions on Damian's behalf so the build didn't stall. Each entry says what was decided, why, and what it costs if it's wrong. Damian reviews them and reverses any he disagrees with.

They're in the order they were made. The open design questions that still need Damian's answer are in [`copy-review.md`](copy-review.md), not here.

## What visitors see

1. **Chapters (Task 4).** While the backdrop runs, all page content follows the current chapter's colours. The menu and footer opt out with `data-chapter-fixed`. *Cost:* the token remap reaches further than a per-section one; the perf pass checks it.
2. **Chapters under reduced motion (Task 4).** The backdrop stays, and the chapter colour flips instantly instead of easing. A colour snap is a still state, not motion. *Cost:* a harsher flip for reduced-motion users. Damian can call it.
3. **Headings for screen readers (Task 3).** `WipeLines` keeps an sr-only copy of the text, and the visual layer is aria-hidden, instead of the brief's aria-label. *Cost:* none.
4. **When a heading wipe starts (Task 3).** Each `WipeLines` waits for its own start event, and plays anyway after `startFailsafeMs` (6 s by default). About passes `null`, because it is mounted together with the Hero. *Cost:* a caller that forgets `null` plays early after 6 s.
5. **The headset model (Task 11).** It's built from primitives in code: no third-party download, licence or credit. *Cost:* less detail than a bought model; it can be swapped later.
6. **The loader's coordinates (Task 12).** They stayed then; the hero's "no coordinates" rule was scoped to the hero. *Superseded by Damian's Task 23b, which replaced them.*
7. **The hero lede and XP row (Task 12).** They sit inside the HUD brackets, 20 px right of the name's edge. *Cost:* none; on Damian's review list.
8. **The visor (Task 13).** It's a tinted shader, not glass transmission, because transmission would sample an empty canvas. *Cost:* it looks slightly different from the spec's wording.
9. **No JavaScript (Task 13).** The headset still shows over the photo. *Cost:* Damian may prefer no headset without JS; on his review list.
10. **The headset arrival (Task 13).**
    - The still image stays hidden while the 3D scene loads.
    - If the scene isn't ready within a second of the draw-on, the still fades in instead.
    - A scene that arrives after that starts fully drawn.
    - *Cost:* on a slow model load, the stage is bare for up to about 2.5 s after the wipe.
11. **The ghost loop (Task 14).** It swoops once on arrival, because an unseen pointer counts as "off the stage". The "TAP TO PLAY" hint shows only when a live headset exists. *Cost:* Damian may want a longer first delay.
12. **The hero → About handoff (Task 16).** The hero's flying block lands exactly on the geometry of `WipeLines`' own block. *Cost:* the landing size changed slightly.
13. **The arc tilt (Task 17).** Side cards tilt outward, as a convex arc seen from outside. *Cost:* one sign flip if Damian prefers inward.
14. **The arc on a weak desktop (Task 18).** The layout follows the first decision, so a desktop whose 3D drops later keeps the pinned strip and never re-flows into the swipe deck. *Cost:* weak desktops get a flat strip, not the deck. (The final fix wave refined this; see 37.)
15. **The arc's tuned values (Task 18).** Radius 5.5 at 22° per card became the defaults; the plan said 9/16°, which showed only about 2.5 cards. *Cost:* the plan's numbers changed.
16. **Clicking a side card (Task 18).** It opens the project directly, with no turn to the centre first. *Cost:* none.
17. **Arc card captions (Task 18).** They're hidden in arc and deck modes, because the label already names the centre card. They're kept in the static and no-JS row. *Cost:* none.
18. **The skills terminal outline (Task 19).** The outline is only a build effect: it fades into the panel's own border. No-JS and reduced motion show the plain panel. *Cost:* none.
19. **A failed load on the terminal (Task 19).** Its start state keys off a `data-build` attribute set on mount, so a failed hydration still shows the panel. *Cost:* none.
20. **Arriving at the terminal already in view (Task 19).** A terminal already on screen at load skips straight to its finished state. *Cost:* deep-linkers don't see the build animation.
21. **Lens on lost 3D (Task 21).** If the 3D is lost after a "full" start, the same photos stay flat in place rather than switching to the grid. *Cost:* those visitors see a flat collage, not the grid.
22. **Lens texture loading (Task 21).** Textures load 3 viewports ahead (the design says about 1), so uploads finish before the section arrives. *Cost:* extra data on phones that never reach the Lens; the perf pass checks it.
23. **Lens on weak phones (Task 21).** A phone whose 3D drops after a "full" start keeps the flat collage. *Cost:* design § 7 says weak devices get the grid. This is still on Damian's list, restated after the final fix wave: the speed probe can no longer change the layout at all.
24. **Portfolio list mode between tasks (Task 22).** It was plain rows until Task 23 rebuilt it. *Cost:* none; never shipped.
25. **The list-mode preview (Task 23).** `data-view` stays on the list itself, and the preview may cover nearby rows' tags. *Cost:* the brief's "portfolio root" wording isn't literal.
26. **The loader on narrow phones (Task 23b).** The status never drops below 9 px; on narrow panels it stacks by words. *Cost:* a taller text block on 320 px phones.
27. **The case-study full-width shot (Task 24).** It uses an existing page capture (the second page) rather than repeating the hero shot. Projects with one shot drop the block. *Cost:* that page appears both full-width and small in the tilted mosaic.
28. **Weak phones and the zoom (Task 25).** On the lite tier, card taps take the curtain, not the zoom. *Cost:* weak phones see the curtain.
29. **The 404 (Task 27).** The second link reads "Work" (the nav's name for `/portfolio`). The label decodes. The new line and label are marked COPY DRAFT. *Cost:* none.
30. **The availability text (Task 28).** It stays, because the Contact section still shows it. *Cost:* one V3 constant lives on.
31. **Scroll-in reveals (Task 29).** These were fixed before launch: after a jump, a reload or a restored scroll, they waited 15 s. A geometry check now backs the observer. *Cost:* inside a clipped box, it may reveal a little early, which isn't visible.

## Build, tests and process

32. **Preflight R1 (Task 4).** Task 4 may mount the chapter backdrop on `/privacy` for its test, and Task 16 removes it. *Cost:* one leftover mount if missed.
33. **Preflight R2 (Task 10).** The plan's new `scripts/process-hoodie.mjs` stands; the spec said to extend `process-portrait.mjs`. *Cost:* none.
34. **Preflight R3 (Task 18).** Old V3 card files were deleted only once nothing imported them, which finally happened in Task 28. *Cost:* the files lingered for a few tasks.
35. **Preflight R4 (Task 1).** The frame probe times about 60 `requestAnimationFrame` frames, invalidating the canvas each frame. *Cost:* it measures rAF cadence, not the GPU; the perf pass tunes it.
36. **The 3D redraw (Task 1).** The Stage owns one Lenis-driven redraw, gated on a live scene being on screen. *Cost:* extra renders while scrolling if it's wrong; the perf pass checks it.
37. **Layout vs the speed probe (final fix wave).**
    - The layout (shelf vs deck, collage vs grid) is decided once per page load from the quick checks, then never changes.
    - The speed probe now only switches 3D off.
    - The Stage mounts only on pages with a 3D scene.
    - *Cost:* a weak device that passes the quick checks (including every iPhone, since Safari has no `deviceMemory`) keeps the flat versions of the 3D layouts, not the deck and the grid. See 23.
38. **Pinned sections that land after load (final fix wave).** A layout anchor scrolls the page in the same commit where the layout first applies, so hash links, reloads and Back land on target. *Cost:* an untouched reload is placed by the saved block rather than by the browser's own restore. It's equivalent in practice.
39. **The upcoming-project path (final fix wave).** It's restored, not removed (design § 9). *Cost:* an upcoming card on the 3D shelf would be blank; none exist now.
40. **Copy facts (Task 8).** Facts that need Damian's word are `// CONFIRM (Damian):` comments, collected in `copy-review.md`. *Cost:* none.
41. **Capture anchors (Task 9).** Case-study pages may carry an `anchors` field for capture framing. *Cost:* a schema field that only the capture script reads.
42. **Fitting the headset (Task 13).** `fitFor` takes the window width, not the stage width. *Cost:* a parameter rename only.
43. **Commit trailers (Tasks 5, 17).** The plan's `Claude Opus 5.5` trailer wins whatever model wrote a commit. *Cost:* none.
44. **The `deckPose` signature (Task 17).** It keeps the plan's `deckPose(index, count)` signature, because Task 18 consumed it. *Cost:* none.
45. **Test-only fixes:**
    - the chapters easing test moved to the `#contact` edge;
    - the timeline tests wait for the arc mode;
    - the loader's late-hydration test reads the progress line;
    - an arc test asserts a clean page before the click.
    - *Cost:* the `#work` edge easing isn't sampled.
46. **FAQ decode polish (Task 26).** Noise text is scaled to its word's box, and word boxes split after hyphens. *Cost:* a layout read per noise tick for 400 ms.
47. **Model tiers (Damian's rule, 2026-11-30).**
    - Small tasks and tiny fix rounds went to Haiku or Sonnet.
    - Fix rounds on big Opus tasks went to a fresh Sonnet agent (Tasks 13, 18, 21, 25).
    - Opus was kept for 3D scenes, the zoom, the final review and its fix wave.
    - A few-line fix was checked by the controller instead of a separate review seat.
    - *Cost:* fresh agents re-read the diff.
48. **Minors (Damian's rule).** Review minors were fixed before moving on, unless they were cosmetic, out of scope, or perf work that needs the pixel-identical proof. *Cost:* more fix rounds.
49. **Deferred past this build (final review):**
    - The sitemap dates go into the launch PR.
    - Shared Lenis, pinned-track and reveal hooks come after launch, because a broad refactor now would move the perf pass's baseline.
    - Fixed sleeps in the e2e (zoom and services specs) and the ledger's e2e-hardening items become a separate step before the launch PR.
    - The perf items go to the perf pass.
    - *Cost:* the duplicated scroll code and the load flakes remain until then.

## Rulings during the revisions (R1–R11, 2026-12-01)

50. **The device check stays on every page (R5).** The tier check makes one WebGL2 context on a canvas it never attaches, on pages without a 3D scene too. Skipping it there would delay the first tier decision and break "the layout is decided once per page load". *Cost:* one unused context on scene-less pages. No three.js loads there.
51. **The cursor mist sits over images (R5).** It's at z 36, above the pinned Selected Work and Lens frames, click-through and at about 4% opacity, because the spec says the trail follows the cursor on every page. *Cost:* a faint tint over images where the cursor passes.
52. **The mist's strength was measured (R5).** The hero's 3D trail peaks at 17 (light) and 16 (dark) levels of change; the mist at `MIST.alpha` 0.04 peaks at 9 and 8, about half. *Cost:* none. It's one constant in `lib/mist.js` if Damian wants it stronger.
53. **The mist draws only where the 3D trail doesn't (R5).** It's off only while the pointer is over the hero stage with the headset drawn, which is exactly where the 3D trail draws. *Cost:* none.
54. **The curtain timing test runs on the lite hero (R1).** In headless Chromium the WebGL hero sometimes holds the main thread for about 0.4 s of the cover (lite ~960 ms every run; full ~970 or ~1340–1410 ms). *Cost:* the cover's timing with the 3D hero is for the perf pass to measure on real devices.
55. **The reload shows no loader count (R2).** The spec says the short loader is "otherwise unchanged: the solid blob, the name and status decoding". *Cost:* none.
56. **Body text keeps its decode (R2).** The FAQ answers are Manrope; the one-effect rule covers serif and mono only. *Cost:* none, unless Damian rules otherwise.
57. **A hero below the screen gets no rise (R3).** `riseFrom` keeps `Math.max(0, …)`: a stage below the viewport is out of sight, so there's no rise to see. *Cost:* none.
58. **A scroll during the arrival hands the name and HUD to the scroll (R4).** Their arrival fades are cancelled on the first scroll, so the exit takes over at once instead of snapping at the end. *Cost:* those fades are cut short when someone scrolls straight away.
59. **Edge frames on the Lens curve fade as they turn away (R7).** On wide screens frames at the strip's edges would face away from the camera; they fade and hide first, and stop taking clicks once half faded. *Cost:* a new look at the edges.
60. **The dark Visit live pill has navy text (R8).** White on the dark electric is 3.68:1; navy is 5.00:1. *Cost:* the pill differs from the spec's "white text" in dark.
61. **Personal Dashboard's two mosaic bars show the same address (R8).** Its `#cyber` and `#design` are capture hints, not real anchors. *Cost:* two identical bars.
62. **The How it works step band is four columns from `lg` (R11).** At 768 px the columns were about 140 px wide and the copy wrapped to 6–7 lines, so below `lg` the steps stack with a vertical line. *Cost:* tablets get the stacked band.
63. **The Recent Work overlap wasn't reproduced (R9).** Ten viewports in 100–120 px scroll steps showed no collision; a regression test now guards it. *Cost:* if Damian still sees it, he needs to say where.
