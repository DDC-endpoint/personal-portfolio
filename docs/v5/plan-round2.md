# V5 revisions round 2: implementation plan

**Spec:** [`revisions-2026-12-01-round2.md`](revisions-2026-12-01-round2.md). It wins over round 1 and `design.md` where they conflict.

**Method:** subagent-driven, as before. One implementer per task, then a task review and fix rounds, then one whole-branch review of the round. The ledger is `.superpowers/sdd/plan-round2/progress.md`. Tasks run in order, with no parallel implementers.

**Global Constraints:** the same as [`plan-revisions.md`](plan-revisions.md) "Global Constraints", plus the following:
- **The real signature:**
  - Never trace, vectorise, copy, commit or pass to an agent Damian's real signature.
  - Agents get only the written concept in spec § 2.
- **Tests and dev server:**
  - Every UI task saves screenshots (desktop 1440×900 and phone 390×844, light and dark) and views them.
  - e2e that describe retired behaviour are rewritten to describe the new behaviour.
  - `next dev` on :3000 stays up. Damian may be browsing it.
- **Model tiers:**
  - Q1, Q2, Q3 and Q5 use opus. The rest use sonnet.
  - Reviews use sonnet, except opus for Q3 and Q5.

---

### Q1: Hero hover: no box edge (debug first)
- **Files:** `components/hero/headsetMaterials.js`, `useTrailMask.js`, `HeadsetScene.jsx`, the stage glow in `Hero.jsx`/CSS.
- **Steps:**
  1. Reproduce it with spec § 8's sweep, and find the root cause with evidence (systematic debugging). Name which layer draws the hard edge: the 3D mist, the trail mask, the glow, or the in-game layer.
  2. Write a test that fails on it first: sample the pixels across the stage's left and right edges mid-trail; the step at the edge stays under a small threshold, in both themes.
  3. Fix it: a soft falloff inside the stage box (for example an edge vignette on the mask or mist), with no change to the effect at the centre.
  4. Screenshots before and after, then commit.

### Q2: The "DDC" signature
- **Files:** `scripts/build-signature.mjs`, `lib/signature.js`, `public/hero/signature.svg` (the reference), `CREDITS.md`, `components/hero/Signature.jsx` (viewBox and halo if needed).
- **Steps:**
  1. Pick an OFL single-stroke or script source.
  2. Set "DDC" toward the spec § 2 concept:
     - a tall first D whose stem drops below the baseline, with a hooked lead-in curl;
     - "DC" compressed and fast;
     - a long, straight, slightly rising underline from low left through the first letter's foot, past the end, drawn last.
  3. The strokes stay in pen order, as `lib/signature.js` path data with lengths.
  4. Unit tests: the strokes are in order; the underline is the last and longest stroke; it rises left to right.
  5. Render a sheet (light and dark, on the card) and view it.
  6. Commit.

### Q3: Hero minimises to the centre; the signature draws itself (replaces R4's exit)
- **Files:** `lib/heroExit.js`, `components/hero/useHeroExit.js`, `Hero.jsx`, `components/About.jsx`, `Signature.jsx`, `globals.css`, `e2e/hero.spec.js`, `e2e/home.spec.js`, `e2e/deeplink.spec.js`, `e2e/cursor.spec.js` (the exit-zone test).
- **Steps:**
  1. Tests first:
     - the card lands **centred** (its centre x within 2 px of the viewport centre) at 4:5 ±0.02;
     - it's held while the About lines pass behind it (a z-order check);
     - then it scrolls away and the manifesto is centred;
     - the signature isn't drawn while the card is moving, starts drawing by itself once the card settles, and is complete within about 1.4 s **with no further scroll**;
     - scrolling back to the hero clears it, and it draws again on the next landing;
     - reduced motion and no-JS show the final state;
     - `/#about`, reload and Back show the finished state with the full signature;
     - the R5 mist rule still holds.
  2. Implement it with transforms and clip only on scroll; the signature uses a time-based draw (WAAPI or CSS) triggered by state.
  3. Take a frame sheet of the exit (desktop and phone) and view it.
  4. Commit.

### Q4: Selected Work: 85% cards, no spread-in
- **Files:** `lib/arc.js`, `components/work/ArcScene.jsx`, `SelectedWork.jsx`, `ArcDeck.jsx`, `e2e/arc.spec.js`, `tests/unit/arc.test.js`.
- **Steps:**
  1. Tests: the centre card is 85% ±3% of the pre-R6 width (515.7 px at 1440×900); neighbours' projected rects don't intersect, and the gap between neighbours is under about 6% of the card width; there's no spread-in on arrival (the card rects at the first live frame equal the settled rects ±2 px).
  2. Implement, then take screenshots and commit.

### Q5: Lens as a camera viewfinder (replaces R7's strip)
- **Files:** `lib/collage.js` (retire the curve), `components/lens/*`, `components/Lens.jsx`, the Stage scene registration, `e2e/lens*.spec.js`, `e2e/viewer-backdrop.spec.js`, `e2e/gate-fixes.spec.js`, `e2e/deeplink.spec.js`, `e2e/stage.spec.js`, `tests/unit/collage.test.js`.
- **Ruling (controller):**
  - The viewfinder is DOM. It reuses the DOM halftone develop (`useDevelop`), and the Lens no longer mounts a 3D scene.
  - This makes the Lens clearly different from the arc and lighter. 3D stays in the hero and the arc.
  - *Cost:* the 3D halftone shader on the Lens goes.
- **Steps:**
  1. Tests:
     - one photo at a time, with the HUD (focus brackets, the exposure readout, the `NN / 10` counter);
     - the image is at most 60% of the viewport height on desktop;
     - each scroll step advances one frame with a shutter blink, and the counter follows;
     - the pin releases after frame 10;
     - captions are DOM;
     - the Viewer opens on click and Enter, and focus returns;
     - keyboard steps through the frames;
     - phones fit the screen;
     - reduced motion and no-JS show a static list of the photos with captions;
     - there's no horizontal page scroll;
     - `#lens`, reload mid-pin and Back land correctly;
     - no Stage canvas mounts for the Lens.
  2. The note card (the "10 frames" box with the Instagram pill) is a bit bigger and centred.
  3. Implement, take screenshots (several frames, mid-blink), and commit.

### Q6: Case studies: one window around the mosaic; a smaller main image
- **Files:** `components/case/Mosaic.jsx`, `CaseMedia.jsx`, `CaseHero.jsx`, `e2e/work.spec.js`.
- **Steps:**
  1. Tests: the mosaic has **one** frame bar (dots plus the address of the project's home) around the whole tilted grid, and none on the individual screenshots; the hero image's width is 80% ±3% of the pre-change width at 1440, 1024 and 390; the h1 still clears every image.
  2. Implement, take screenshots, and commit.

### Q7: Footer social pills; body text never decodes
- **Files:** `components/Footer.jsx`, an icons module (inline SVG, `currentColor`), every body-text decode (FAQ answers, the /services scope note; grep `scrambleText`, `ScrambleText`, `DecodeLabel` and `data-letters` on non-mono text), `e2e/footer.spec.js`, `e2e/scramble.spec.js`, `e2e/services.spec.js`.
- **Steps:**
  1. Tests:
     - each footer social is a pill with an `svg` logo and its name, visually distinct from the nav links (its own border box);
     - accessible names;
     - site-wide, no element whose computed font is the body font has decode attributes (extends R2's site-wide check).
  2. Implement, take screenshots, and commit.

### Q8: Theme splash: scanline and RGB edge
- **Files:** `components/ThemeToggle.jsx`, `lib/inkMask.js`, `globals.css` (`html.ink-switch`), `e2e/theme-ink.spec.js`.
- **Steps:**
  1. Tests: during the switch the flood's edge carries the scanline and split treatment (a pseudo-element or mask layer present and animating for about 0.6 s), it's cleaned up after, and reduced motion keeps the plain cross-fade.
  2. Implement, take a frame sheet (light to dark, dark to light), and commit.

### Q9: Visual check and copy pack
- Rerun `docs/v3/perf-probes/visual-check.mjs`: main from a scratchpad worktree on :3200 (not 31xx) against `v5` on :3000.
- View every sheet. Fix small breaks, and list the rest.
- Refresh `copy-review.md`: the DDC signature, the viewfinder, the reversed ruling 56, the splash's red edge, and the open round-1 items.
- Commit.
