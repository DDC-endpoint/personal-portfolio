# V5: the full overhaul

This folder is the living record of V5 of damiandc.com. **Starting cold? Read this file first, then [`design.md`](design.md), then [`plan.md`](plan.md).**

## Where we are (2026-11-30)

| Track | State |
|---|---|
| Research | **Done.** [`research.md`](research.md) covers 4 Instagram reels, itsoffbrand.com, landonorris.com (including the hero frame by frame), immersive-g.com and the Off+Brand steven-com case study. |
| Design | **Approved by Damian (2026-11-30).** [`design.md`](design.md) was reviewed by a fresh builder-check agent, and every question it raised is answered in the doc. |
| Plan | **Approved by Damian (2026-11-30).** [`plan.md`](plan.md) has 29 tasks in 8 phases (A–H). |
| Build | **Not started.** Next step: Task 1. |
| Perf pass, launch | After the plan (see the end of `plan.md`). |

Branch `v5` holds the docs commits. On 2026-11-30 they were not yet pushed to `origin`, so check `git log origin/v5..v5`.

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
