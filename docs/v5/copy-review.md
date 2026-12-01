# V5 copy review pack

For Damian. Part 1 lists every draft string the site shows, exactly as it reads now, with where it lives. Part 2 lists the design calls that are waiting on you.

How to use it: say "ok" or give the new wording for each item. Lines marked **CONFIRM** are facts I read off the live sites or guessed; check that they are true.

Counts (refreshed after round 2, Q1–Q9): 20 `COPY DRAFT` markers, 9 `CONFIRM (Damian)` notes, in 8 files. Round 1 (R1–R11) added none. Against `91faa56`, `git diff` shows four markers added and two removed. The net is +2: the About big lines (new) and the Lens viewfinder's words (new). The other two added markers replace two removed ones: the Lens strip's name in `Lens.jsx` replaces the one in the deleted `LensCollage.jsx`, and the About manifesto's marker only moved (it is the same draft, re-indented when the section was rebuilt). Unmarked new wording is listed under "New wording from the revisions" in Part 1. Round 2's open calls are in Part 2, under "Round 2 (for your gate)".

---

## Part 1: Draft copy

### Home

**Hero lede** (`components/Hero.jsx`, the `Hud` `lede` prop)

> Creative technologist · Colombo

**Hero status line and HUD** (`lib/site.js:34-41`, not marked as a draft, but it is new in V5)

> Online · Building websites
> P1 · Level 2 · Year 2, BSc (Hons) Computer Science

**§ 01 About, manifesto** (`components/About.jsx`, the `WipeLines` manifesto)

> I’m Damian, a creative technologist and freelance web designer in Colombo, in my second year of BSc (Hons) Computer Science at the Informatics Institute of Technology.

**§ 01 About, the big lines** (`components/About.jsx`, the `LINES` array). Round 2 (Q3). They pass behind the minimised hero card as you scroll. Read top to bottom:

> Creative
> *technologist* (italic, electric)
> web designer
> in Colombo.

About holds for about 1.5 screens on desktop while they pass.

**§ 07 Lens, the viewfinder** (`components/lens/Viewfinder.jsx`, `AF`, `EXPOSURE`, `METER` and `label`). Round 2 (Q5). It replaces the R7 strip's labels, which are gone. The HUD words are decorative:

> AF (the autofocus mark, lit once the photo has developed)
> 01 / 10 (the counter, one per frame)
> −2 ·· −1 ·· 0 ·· +1 ·· +2 (the meter, resting on 0)
> EV ±0.0 (the exposure readout)

Under the photo, the shown frame's caption in the viewer's style: "Frame 01 · May 2026", then "Sigiriya, from Pidurangala". The ten captions and months are unchanged (`lib/lens.js`).

Screen readers hear the button's name, for example "Frame 01 of 10: Sigiriya, from Pidurangala, May 2026. Open viewer. Arrow keys step through the frames." A polite status line says "Frame 02 of 10: Small tenant" on each change.

**§ 07 Lens, the strip's name** (`components/Lens.jsx`, `LIST_LABEL`). Not seen on screen. It names the plain strip that no-JS visitors, reduced-motion visitors and devices with no WebGL get.

> Lens photographs

**§ 02 Selected Work, ai-studio card blurb** (`lib/projects.js:128`). It replaces "In the works · 2026".

> A studio where a team drafts marketing posts with AI, refines them in plain words and keeps them in a shared library.

**§ 05 Timeline, the four Leadership details** (`lib/timeline.js`)

- Senior Prefect, 2022–2023, St. Joseph's College, Colombo 10 (line 37-38):
  > Served as a Senior Prefect while sitting my A-Levels, helping to keep the student body organised.
- Club President, 2022–2023, St. Joseph's College · Interact Club (line 45-46):
  > Led the school's Interact Club, planning service projects for the community with Rotary's youth club.
- Assistant District Interact Secretary, 2023–2024, Interact · District 3220 (line 53-54):
  > Helped the district's Interact clubs run their projects and events, keeping the paperwork and communication in order.
- District Interact Representative, 2024–2025, Rotary International · District 3220 (line 68-69):
  > Represented the district's Interact clubs within Rotary District 3220, carrying their projects to the wider district.

For comparison, the Edexcel entry (not a draft) already says: "Pearson Edexcel IAL in Mathematics, Physics and Chemistry, alongside serving as Senior Prefect and Interact Club President." The Head Prefect entry (not a draft) says: "Led the student body as Head Prefect in the year after my A-Levels."

### 404 page (`app/global-not-found.jsx`)

- Label (line 34-35):
  > Page not found
- Line under the big 404 (line 37-40):
  > That page doesn’t exist, or it has moved. These will get you somewhere.
- Links: Home, Work, Services (not drafts).

### Loader

The loader has no draft marker of its own. Its words come from the hero's status and HUD lines above (`lib/site.js`), and the 404's label and line above. Nothing else to review here.

### Case studies

All eight carry the `COPY DRAFT` marker in `lib/caseStudies.js`. Each has a client line, roles, a stack, a brief (the question in the pill), a statement line and two paragraphs. The project card blurbs in `lib/projects.js` are older, approved copy, except ai-studio's.

**1. Interact District 3220** (`/work/interact-district-3220`, line 28)

- Client: Interact District 3220
- Role: Design, Build
- Stack: Next.js
- Brief: How does a district of more than 100 school clubs explain itself in one place?
- Statement: One home for 3,500 students in two countries.
- Paragraph 1: Interact District 3220 has about 3,500 students in more than 100 school clubs across Sri Lanka and the Maldives. The site speaks to two readers at once: a school thinking about starting a club, and the Interactors and club officers who already run one.
- Paragraph 2: The home page leads with the projects the district is known for and its five avenues of service. The working side sits one click away: the calendar, admin documents, the newsletter, the council and an archive that goes back to 1988.
- **CONFIRM** (line 37): "five avenues of service" and "an archive that goes back to 1988". Both were read off the live site.

**2. Aloys Travels** (`/work/aloys-travels`, line 44)

- Client: Aloys Travels
- Role: Design, Build
- Stack: Astro
- Brief: How do you make a booking site sell the journey?
- Statement: Every tour and every place, one booking form away.
- Paragraph 1: Aloy's Travel Services is a family-run Sri Lankan tour operator, in business since 1980. The site has a lot to carry: a dozen round tours, nearly thirty destinations, private drivers, honeymoons and travel styles.
- Paragraph 2: Each tour and each destination has its own page, written to be found in search, and every one of them leads to the same short booking form. The site also reads in 14 languages besides English.
- **CONFIRM** (line 52): "family-run" (from the site's meta description), and the spelling "Aloy's Travel Services" (the site's own name) next to the client line "Aloys Travels".
- **CONFIRM** (line 53): "since 1980", "a dozen round tours" (12 listed), "nearly thirty destinations" (29 listed) and "14 languages besides English". All read off the live site on 2026-11-30.

**3. Danella De Cruz** (`/work/danella-de-cruz`, line 68)

- Client: Danella De Cruz
- Role: Design, Build
- Stack: Next.js
- Brief: How does a cover artist get booked from one page?
- Statement: Her covers, her story and her stages, on one page.
- Paragraph 1: Danella De Cruz is a cover artist and vocalist in Colombo. She shares her covers on Instagram and TikTok and takes on a small number of collaborations and bookings each season.
- Paragraph 2: The site is one page, in the order someone decides to book her: featured covers that open on Instagram, her story in her own words, a record of recent performances around Colombo, then a way to get in touch. It stays quiet so the music leads.

**4. Spades Solutions** (`/work/spades-solutions`, line 83)

- Client: Spades Solutions
- Role: Design, Build
- Stack: HTML, CSS, JavaScript, GitHub Pages
- Brief: How do you sell T-shirts and event crews on the same site?
- Statement: Two services, each with its own way to a quote.
- Paragraph 1: Spades Solutions does two things in Colombo: custom apparel, printed or embroidered from a single piece, and event logistics, with sound, lighting, staging and crew. Clients book one, the other, or both.
- Paragraph 2: The design gives each service its own lane, with who books it and how long it takes, and ends each lane in its own quote button. It's a client design that hasn't launched yet; this build lives on GitHub Pages.

**5. Kahatagaha Graphite** (`/work/kahatagaha-graphite`, line 98)

- Client: Kahatagaha Graphite (concept)
- Role: Concept, Design, Build
- Stack: HTML, CSS, JavaScript, GitHub Pages
- Brief: What should a graphite mine with 150 years of history look like online?
- Statement: The same content in two visual languages.
- Paragraph 1: Kahatagaha Graphite Lanka Limited produces crystalline graphite in Sri Lanka. I built two homepage concepts for it on the same content and structure, eleven material grades included.
- Paragraph 2: One is dark and technical, like an instrument panel, with a purity chart plotting all eleven grades and a cross-section of the shaft. The other is light and editorial, on stone-coloured paper with an iron-oxide accent taken from the Kurunegala terrain, a 150-year timeline and grade cards. Neither is a live site.
- **CONFIRM** (line 100): the client line's wording, "Kahatagaha Graphite (concept)". It is a concept, not a commission.
- **CONFIRM** (line 104): "150 years of history" in the brief and the "150-year timeline" in paragraph 2. Both come from the editorial concept's timeline.

**6. This portfolio** (`/work/portfolio`, line 120)

- Client: Personal project
- Role: Design, Build
- Stack: Next.js, Tailwind CSS, Framer Motion, Three.js
- Brief: What does a portfolio look like when it's also the first piece in it?
- Statement: The site is the first piece of work you see.
- Paragraph 1: This is where I keep my work: client sites, concepts and my own tools, newest first. It's built with Next.js, Tailwind and Framer Motion, and I keep refining it as I go through university.
- Paragraph 2: Every animation respects reduced motion, and the first screen reads before any script runs. A change that only makes the site faster has to look the same, and I check that with frame-matched screenshots, not by eye.
- **CONFIRM** (line 124): "Three.js" is true only if V5 ships with its 3D scenes.
- **CONFIRM** (line 129): "Every animation respects reduced motion". True of V3; V5 must keep it.

**7. Personal Dashboard** (`/work/personal-dashboard`, line 137)

- Client: Personal project
- Role: Design, Build
- Stack: HTML, CSS, JavaScript, Python, GitHub Actions, GitHub Pages
- Brief: What do I want to read first every morning?
- Statement: A homepage that updates itself before I wake up.
- Paragraph 1: A static homepage I open every morning: daily AI news, a reading queue, and the tools and courses I'm working through, split into cybersecurity and design tracks.
- Paragraph 2: There's no server. Early each morning a GitHub Actions job runs a Python script that reads public RSS feeds, rewrites the news section and commits it, and GitHub Pages republishes the site.

**8. ai-studio** (`/work/ai-studio`, line 154)

- Client: Personal project
- Role: Design, Build
- Stack: Next.js, Claude API
- Brief: How does a team draft posts with AI and keep control of them?
- Statement: AI drafts the post, the team decides.
- Paragraph 1: ai-studio is a tool for writing marketing posts. A team member starts a post, the studio drafts it, and they refine it with plain instructions until it's right. Posts are kept in a shared library, grouped by project, with brand kits set up for each team.
- Paragraph 2: It sits behind a login, with users, teams and an admin side. Its Insights page tracks what happens to drafts across every team: how often a refine instruction is applied, which image styles and models get chosen, and where drafts fail.
- **CONFIRM** (line 156): "Personal project", or something neutral like "In-house tool"? The live site's meta names the team it's for; that name stays out of this repo.
- **CONFIRM** (line 159): the stack. Next.js is confirmed (`/_next/` assets on the login page). "Claude API" is inferred from the claude-haiku-4-5 verifier in the Insights shot.

### /services

No draft markers. Its sections and copy are settled.

### New wording from the revisions (not marked as drafts)

These strings are new in R1-R11. Say "ok" or give new wording, like the rest.

- **Footer** (`components/Footer.jsx`), the contact home now that Home § 08 is gone: the large wordmark "Damian De Cruz"; the links Home, Work, Services, Privacy; the "Request CV" button; the email and "WhatsApp" side by side; LinkedIn, GitHub, Instagram, Discord; "© 2026"; "v:05". Every "Let's talk" scrolls here.
- **Case-study pill** (`components/case/VisitLive.jsx`): "Visit live ↗".
- **/services, offer groups** (`components/Services.jsx`): the labels "BUILD" (01–04) and "SEARCH & AI" (05–07). The seven offers' own text is unchanged.
- **/services, How it works** (`components/services/HowItWorks.jsx`): the label "§ 02 — How it works". The four steps' wording is unchanged.
- **Lens note card** (`components/lens/NoteBody.jsx`): the Instagram link is now a pill showing the handle "@nothing._.ddc ↗".
- **Footer social pills** (round 2, Q7, `components/Footer.jsx`): LinkedIn, GitHub, Instagram and Discord are now pills with each brand's logo beside the name. The wording is the same.
- **Case studies** (round 2, Q6): the title and the window frame were reworked. No wording changed.
- **Loader**: the count inside the blob, `001` to `100`, replaces "LOADING NNN%". The name and status words are the hero's.

### Counts per page

| Page | COPY DRAFT | CONFIRM |
| --- | --- | --- |
| Home (hero, about, about big lines, lens viewfinder, lens strip name, selected work, timeline) | 10 (1 + 1 + 1 + 1 + 1 + 1 + 4) | 0 |
| 404 | 2 | 0 |
| Case studies, 8 | 8 | 9 |
| Loader, /services | 0 | 0 |

(The case-study CONFIRMs: Interact 1, Aloys 2, Kahatagaha 2, portfolio 2, ai-studio 2.)

---

## Part 2: Design calls for Damian

### New from the revisions (your approval)

- **The signature.** Replaced in round 2 (Q2, Q3). The round-1 "Damian" script on the About square is gone. See "Round 2 (for your gate)" below for the "DDC" signature.
- **The removed Home Contact.** Home § 08 "Got something in mind?" is gone. The footer card carries the email and WhatsApp, and every "Let's talk" scrolls to it. Is that enough, or should Home keep its own contact block?
- **The new hero crop.** Head and shoulders, cut at the chest, headset about 1.4× bigger, clean cut-out edge (a short fade only at the bottom). On desktop the name row sits beside the face because the shoulders are narrower at this crop. On phones there is about 120 px of headroom above the head, and a short straight cut at the bottom corners inside the fade. Keep, or adjust the crop?
- **Dark theme.** The page is `#06142A` with raised surfaces one step lighter. The dark footer card's links hover to electric `#3B82F6` on mist at 3.78:1 (hover only). Accept, or change the hover colour?
- **Dark-theme "Visit live" pill.** It uses navy text (`#06142A` on `#3B82F6`, 5.00:1) because white would be 3.68:1. The spec said white. Keep the navy text?
- **Cursor mist.** Strength is `MIST.alpha` 0.04 in `lib/mist.js`, set by measurement to about half the hero's trail. More, less, or as is? It also tints faintly over images and pinned frames.
- **Text effects.** One effect per font: serif wipes, mono decodes. Body text no longer decodes (round 2, Q7, which reverses ruling 56). The reload loader shows no count (the spec says the reload is otherwise unchanged). Fine?
- **Selected Work arc.** Settled in round 2 (Q4): the cards are 85% of the old size and the arc is tuned to match. See "Round 2".
- **Lens strip.** Replaced in round 2 (Q5) by the viewfinder. See "Round 2".
- **Case-study framing.** At 390 px the tilted mosaic's address pills show only an ellipsis (frames about 130 px wide). Personal-dashboard's two mosaic frames show the same address. Acceptable, or give them real anchors?
- **/services Recent Work.** Where did you see the overlap (page, width, scroll point)? It may have been the old navy chapter switch (gone with R1) or the old sticky "How it works" label (replaced in R11). Row 01 (This Portfolio) still uses the old V3 screenshot with the ASCII portrait, and so does its card on /portfolio. Re-shoot it?
- **/services offer cards.** Seven offers as 4 + 3 in a three-column grid leave card 04 alone on its row. Rebalance (for example 3 + 4, or two columns)? Does the Lens Instagram pill look right?
- **Service card text.** It appears with its card (staggered rise) and has no per-card wipe or decode, as you chose. Fine?
- **Next 16.4.3 security advisory.** `next dev` shows one; upgrade Next before launch. (A reminder, not a design call.)

### Round 2 (for your gate)

Built 2026-12-01, Q1–Q9. Screenshots of each task are in the build scratchpad (desktop 1440×900 and phone 390×844, light and dark). Each item says what to look at.

**The five round-1 items that are still open** (kept from "New from the revisions" above):

- **Recent Work overlap.** It was never reproduced. Where did you see it (page, width, scroll point)?
- **Row 01's screenshot.** /services row 01 (This Portfolio), and its card on /portfolio, still use the old V3 screenshot with the ASCII portrait. Re-shoot it?
- **Card 04 alone.** The seven /services offers sit as 4 + 3 in a three-column grid, so card 04 sits alone on its row. Rebalance?
- **The mist's strength.** `MIST.alpha` is 0.04 in `lib/mist.js`. More, less, or as is?
- **The dark-pill navy text.** The dark "Visit live" pill uses navy text, `#06142A` on `#3B82F6` at 5.00:1. The spec said white (3.68:1). Keep the navy?

**Q1, hero hover edge.**

- At the stage edge there is a faint dip of 0 to 2 levels where the 2D cursor mist meets the 3D mist's fade. Look at the cursor near the hero's edge. If you notice it, the fix is to let the 2D mist stamp inside the feather band at a complementary strength. Do you see it?

**Q2 and Q3, the "DDC" signature and the minimised hero.**

- **The mark.** It is designed, not yours: the letters D, D, C, drawn from EMS Allure (OFL). Your real signature was never opened, copied or traced. The first D overshoots to the left of its stem. Its foot loop is a thin teardrop. There is one pen lift, after the tall D. Approve it, or want a different hand?
- **Where it sits.** On the hoodie. It is not across the face, as on Lando's site. Keep it on the hoodie?
- **The hero's exit.** The hero shrinks to a centred card, and the signature draws itself on it as you scroll. Does the hand-off feel right?
- **The big lines** behind the card are a draft (Part 1): "Creative / technologist / web designer / in Colombo." About holds for about 1.5 screens on desktop while they pass. Too long? The gaps (`gap-y-[12svh]`) and the end padding (`pb-[45svh]`) can be shortened.

**Q4 and Q4b, Selected Work.**

- The cards are 85% of the old size, with no spread-in: they sit on the arc from the first frame. The arc is tighter (12° per card, radius 13.5). Keep these values?
- Bug fixed, nothing to decide: after Q3 the hero headset's depth-only occluder punched a headset-shaped hole in the arc. It is gone.

**Q5, the Lens viewfinder** (DOM only, no 3D; you confirmed it).

- One photo at a time in a camera HUD. The section pins while you scroll. Each step clicks a shutter (a blink), then the photo develops from its halftone print.
- The develop runs on a clock of about 750 ms after each blink. It is not tied to the scroll. Keep that?
- The HUD words are decorative drafts (Part 1): AF, EV ±0.0 and the meter.
- A fast scroll lands on the stop frame with one blink, not one per frame.
- Devices with no WebGL (tier "none") that allow motion still get the plain strip, not the viewfinder. Fine?
- Phones get the viewfinder too, with the photo at most 76% of the width.

**Q6, case studies.**

- The window frame was reworked and the hero image is smaller. It is centred on phones and right-aligned on desktop. Keep the split?

**Q7, the footer and body text.**

- The footer's social links are pills with brand marks from Simple Icons (CC0). LinkedIn's mark comes from simple-icons 13.21.0, because the brand asked for it to be dropped from v16. The marks are named in `CREDITS.md`. Fine?
- Body text never decodes. FAQ answers rise in instead. This reverses ruling 56. Confirm?

**Q8, the theme splash.**

- The flood's edge now has scanlines and a split of 1.75 px, red on one side and electric on the other. It fades over 650 ms. The red is `--splash-red: #D6334B`, used only here. It is a new hue, so it is your pick: keep `#D6334B`, change it, or drop the red?

**One check from Q8.** In one splash frame the hero name looked cut off at its bottom edge. I checked the resting hero (after arrival) at 1440×900 and 390×844, in light and dark. "DAMIAN DE CRUZ." is whole in all four, and its box is not clipped. The cut-off was only mid-arrival. Nothing to fix.

### Hero

- Below 1024 px the hero stacks, so tablets get the phone layout. Keep that, or move the break lower?
- At a 900×600 window the name falls just below the fold. Fine, or tighten the layout for short screens?
- On phones the lede sits above the XP bar, and the lede and XP row sit inside the HUD brackets, 20 px right of the name's edge. The photo now rises in from below the screen on arrival. Keep all of this, or adjust?
- The hero lede wording is a draft (Part 1).

### Headset (the 3D scene)

- The DDC logos on the cups are edge-on in the front view, so they are hard to see. One still image serves both light and dark themes. Fine, or do you want a logo you can read from the front?
- The phone lines are thin (about 0.67 CSS px). Keep, or thicken?
- With no JavaScript, the hero shows the headset still. Fine?
- The mic sits on the wearer's left (the viewer's right). Fine, or flip it?
- The ghost loop swoops once on arrival. Check trail pacing and cup colour mid-reveal on a real phone.

### Selected Work arc

- The custom cursor ring does not grow over the 3D cards; the cards get an outline and a pointer instead. Keep that?
- Clicking a side card opens it directly. Keep that, or should the first click bring it to the centre?
- (Superseded by round 2, Q4: radius 13.5 at 12° per card. See "Round 2".)
- On weak phones (the lite tier), card clicks use the curtain, not the zoom. Fine?
- Weak devices (updated after the final review). The layout is decided once per page load from quick device checks (memory, cores, width, reduced motion, WebGL); the speed probe can only switch the 3D off. A weak device that passes the quick checks therefore keeps the 3D layouts (the arc and the Lens curve), and that includes every iPhone, since Safari reports no memory figure. The design said weak devices get the flat versions. Options:
  - (a) keep it as it is;
  - (b) swap to the flat version while the section is still off screen;
  - (c) run the speed probe under the first-load curtain, so it can still choose the layout.

### Timeline

- The four Leadership role details are draft copy (Part 1).
- The Edexcel entry repeats Senior Prefect and Club President, which also have their own entries. Trim the Edexcel line, or leave it?

### Lens

- (Closed by R7: phones now get the same ten photos as a flat strip, so the note card's "10 frames" is true everywhere.)

### Portfolio and case studies

- R8 re-framed the case-study title and hero shot (in the visual checks the title now sits above the shot). Does the new framing read right to you?
- ai-studio: confirm the client label ("Personal project") and the stack, and the card blurb.
- Your own sites: Kahatagaha's mobile index has no side padding (you can see it in its phone shot). The dashboard shots freeze one day's AI headlines. Fix the sites, or re-shoot later?

### Footer

- The footer now follows the light/dark toggle and carries the contact links and WhatsApp. It has no "Trading as DDC Web Services" or "Made by hand, in Colombo." (the trading name is still on /services, /privacy and in the site's search data). The wordmark fills about 55% of the card's width. Is that "giant" enough, and do you want either line back?

### Loader

- No open call. Its status words are the hero's (Part 1).

### Other

- (Closed by R1: the chapter colour switching and its backdrop are gone, so the reduced-motion and sub-pixel-smoothing questions no longer apply.)
- Custom cursor: see "Selected Work arc".
