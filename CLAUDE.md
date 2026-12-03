# CLAUDE.md

Project guidance for Claude Code. See `README.md` for setup/customize and `HANDOFF.md` for full architecture, design rules, and server/infra notes.

## ⚠️ This is a PUBLIC repository — no personal information

The GitHub repo (`DDC-endpoint/personal-portfolio`) and the `main` branch are public. Anything committed — **including anything in git history** — is world-readable forever. Before committing, make sure none of the following ever lands in a tracked file:

**Never commit:**
- **The full CV/résumé** — it contains home address, date of birth, personal email, and third-party referees' phone numbers/emails. The real PDF lives in `assets/private/` (gitignored). The site's Résumé section uses a `mailto:` "Request CV" button instead of serving a file. If a résumé must be published, publish only a **sanitized** version (no address, no DOB, no referee contact details).
- **Raw photo originals** — phone photos carry **GPS EXIF** (exact coordinates) and camera serials. Keep originals in `assets/` (gitignored); only commit the EXIF-stripped, optimized copies in `public/photography/` (produced by `npm run optimize-photos`). Verify new images have no EXIF/GPS before committing.
- **Server / infrastructure details** — the VPS IP address, SSH config, `deploy.sh`, or any file naming the host. `deploy.sh` lives on the server only, never in the repo.
- **Secrets** — API keys, tokens, passwords, private keys, `.env*` files.
- **Machine/session state** — e.g. `.claude/scheduled_tasks.lock` and other local-only artifacts.

**Deliberately public (do NOT scrub):** the business contact email and WhatsApp number in `lib/site.js`, and the social links in `SOCIALS`. These are intentional public contact info for a freelance site — leave them as-is.

**Before any commit or push to a public branch:** scan the staged diff for the categories above (IPs, emails beyond the intended contact address, phone numbers, addresses, EXIF-bearing images, secrets). If personal data has already reached history, sanitizing the working tree is not enough — the history must be rewritten (e.g. `git filter-repo`) and force-pushed.

The `.gitignore` already excludes `assets/private/`, `assets/photography-originals/`, `.env*.local`, and `.claude/scheduled_tasks.lock` — keep those rules intact.

## V3 redesign

The V3 redesign (Phases 1–6) is merged to `main` (PR #4, `da83fc0`, 2026-10-28), and `v3` sits at the same commit; both are pushed. **Resuming V3 work (the open gate questions)? Start at `docs/v3/README.md`**: it holds the status, the next step, the testing procedure and how Damian likes to work. Remaining V3 work branches off `v3`, merges into `v3`, and reaches `main` by PR.

## Performance and mobile pass (done, live)

Merged to `main` by PR #7 (`2c7556f`, 2026-10-30) and deployed; the live site was smoke-tested after the deploy. The full record, the measurements and the probe scripts are in `docs/v3/perf-2026-10-29.md` and `docs/v3/perf-probes/`. Carry its rule into later perf work: a lag-only fix must not change the design or the animations, and "looks the same" is proven with frame-matched screenshots or pixel diffs, not by reasoning. The probes' `headed` mode opens a visible browser window on the user's screen, so ask before using it.

## Where new work starts: branch `v5`

**New development starts on `v5`**, branched off `main` at the PR #7 merge (`2c7556f`), pushed (2026-10-30). A push to `main` auto-deploys the live site, so work reaches `main` by PR only, after the e2e comparison with `main` and the visual checks (`docs/v3/perf-probes/visual-check.mjs`).

**Keep `v5` level with `main`.** After any PR merges to `main` (including a small fix from its own branch), fast-forward `v5` to `main` and push both. `v5` commits that aren't on `main` yet, docs included, go to `main` by PR, not by resetting `v5`. Since the V5 launch (PR #14, 2026-12-03) the rule is back on: `v5` and `main` are the same commit.

## V5 overhaul (live since 2026-12-03, PR #14): start at `docs/v5/README.md`

As of 2026-11-30, the V5 redesign is designed and planned, and both are approved by Damian: [`docs/v5/design.md`](docs/v5/design.md) and [`docs/v5/plan.md`](docs/v5/plan.md), 29 tasks. The build is complete (2026-12-01): Tasks 1–29, the added 23b, and the final whole-branch review with its fix wave. Damian then asked for revisions: **round 1 is built** (R1–R11 and its whole-branch review, 2026-12-01; spec `docs/v5/revisions-2026-12-01.md`, plan `docs/v5/plan-revisions.md`). **Round 2 is built** (Q1–Q9 plus Q4b and its whole-branch review, 2026-12-01; spec `docs/v5/revisions-2026-12-01-round2.md`, plan `docs/v5/plan-round2.md`, ledger `.superpowers/sdd/plan-round2/progress.md`). On 2026-12-02 Damian's post-round-2 fixes were built (signature removed, CRT theme switch, desktop has no hover ghost, /portfolio and Lens fixes, dev port 4224). The perf pass followed (record `docs/v5/perf-2026-12.md`: Lighthouse desktop 95-99, 60 fps scrolling on the Redmi and a 4× desktop; the phone theme switch's restyle and the phone deck zooms are accepted limits), then `npm run contributions`, Next 16.5.0 and the dependency updates. **V5 launched on 2026-12-03: PR #14, merged to `main` and deployed.** For what's open after launch, read the README's latest "Where it stopped". Since 2026-12-02 the About card has no signature (Damian removed it, with `lib/signature.js` and its draw); never commit his signature's source photo, and never pass it to an agent.

**What V5 replaced (Task 28 removed the V3 leftovers):** the ASCII portrait and lens are now a 3D headset hero; the nav availability pill is the HUD status; the Selected Work card grid is a 3D arc shelf; Leadership is Timeline milestones; the Lens is a DOM camera viewfinder (round 2, Q5). Gone: `lib/portrait.js`, `lib/cursor.js`, `onCover`, `Availability.jsx`, `cardDecode`, `miniPortrait` and their scripts. `public/hero/portrait.webp` stays as the structured-data Person image.

**V5 commands and flags:** `npm run process-hoodie` (hero cut-out), `npm run build-headset`, `npm run headset-still` (runs `scripts/render-headset-still.mjs`). `?tier=full|lite` forces the device tier. The layout is decided once per page load from quick device checks; the frame probe can only switch the 3D off. Headless Chromium's probe verdict depends on load, so e2e that need the canvas use `?tier=full`.

**V5 shipped as one launch** (PR #14, 2026-12-03). The fast-forward rule, paused while V5 was built, is back on.

## GitHub username: `DDC-endpoint`

On 2026-10-31 the GitHub account was renamed from `EnderGuardian25` to **`DDC-endpoint`**: PR #8 (`4896c22`) moved every link to it. `github.com` redirects the old name, but GitHub Pages does not, so `enderguardian25.github.io/...` is a 404. Project links use `ddc-endpoint.github.io/...`, and the repo is `DDC-endpoint/personal-portfolio`. Don't reintroduce the old name.

## Build / verify

- Dev: `npm run dev` (http://localhost:4224; the dev port is pinned to 4224 since 2026-12-02, and Playwright uses it too). Use `lab.localhost:4224` to exercise the lab subdomain locally. Production (PM2, nginx) stays on 3000.
- Tests: `npm test` (Vitest, `tests/unit/`), `npm run e2e` (Playwright against `next dev`, `e2e/`).
- § 03's GitHub contribution card reads a committed snapshot, `lib/contributions.json`; the site never calls GitHub. Since 2026-12-03 it refreshes itself: `.github/workflows/contributions.yml` runs daily at 00:00 Sri Lanka time, commits the JSON to `main` when it changed, fast-forwards `v5` when `v5` has nothing `main` lacks, and dispatches the deploy. While `v5` is ahead of `main`, merge `main` into `v5` before its PR, and don't hand-edit the JSON on `v5`. `npm run contributions` still refreshes it locally (needs `GITHUB_TOKEN` or a `gh` login; the token is never written).
- Never run `npm run build` while `next dev` is running — they share `.next` and clobber each other.
- The lab is served at **lab.damiandc.com** via `proxy.js`; `damiandc.com/lab` returns a 404 by design. Don't "fix" that 404.

## UI self-verification

Before declaring a UI/visual change done, verify it visually rather than by code inspection alone: launch a headless browser (Playwright/Puppeteer) against the local dev server, screenshot the affected view(s) to disk, then use the Read tool on the screenshot file to inspect it — you're multimodal and can view images directly, the same way a person looking at a browser would. Do this for the golden path and any edited screens before reporting success.

## Discord conventions

Inbound messages arrive wrapped in `<channel source="discord" ...>BODY</channel>` envelopes — BODY is what the operator typed. Respond by calling `mcp__mcd__reply` with `{ text, reply_to? }`. Do NOT call `mcp__discord__reply`. Don't print transcript text outside the reply tool — Discord users only see what `mcp__mcd__reply` emits. Keep replies brief; for long output, post the highlights and offer to dig in.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
