# V5 copy review pack

For Damian. Part 1 lists every draft string the site shows, exactly as it reads now, with where it lives. Part 2 lists the design calls that are waiting on you.

How to use it: say "ok" or give the new wording for each item. Lines marked **CONFIRM** are facts I read off the live sites or guessed; check that they are true.

Counts: 18 `COPY DRAFT` markers, 9 `CONFIRM (Damian)` notes, in 7 files.

---

## Part 1: Draft copy

### Home

**Hero lede** (`components/Hero.jsx:150`)

> Creative technologist · Colombo

**Hero status line and HUD** (`lib/site.js:37-44`, not marked as a draft, but it is new in V5)

> Online · Building websites
> P1 · Level 2 · Year 2, BSc (Hons) Computer Science

**§ 01 About, manifesto** (`components/About.jsx:31`)

> I’m Damian, a creative technologist and freelance web designer in Colombo, in my second year of BSc (Hons) Computer Science at the Informatics Institute of Technology.

**§ 03 Lens, screen-reader names** (`components/lens/LensCollage.jsx:14`). Not seen on screen; read out by screen readers.

> Photographs drifting at different depths
> Lens photographs

The first names the 3D scene, the second the list of frames.

**§ 04 Selected Work, ai-studio card blurb** (`lib/projects.js:124`). It replaces "In the works · 2026".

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

### Counts per page

| Page | COPY DRAFT | CONFIRM |
| --- | --- | --- |
| Home (hero, about, lens, selected work, timeline) | 8 (1 + 1 + 1 + 1 + 4) | 0 |
| 404 | 2 | 0 |
| Case studies, 8 | 8 | 9 |
| Loader, /services | 0 | 0 |

(The case-study CONFIRMs: Interact 1, Aloys 2, Kahatagaha 2, portfolio 2, ai-studio 2.)

---

## Part 2: Design calls for Damian

### Hero

- Below 1024 px the hero stacks, so tablets get the phone layout. Keep that, or move the break lower?
- At a 900×600 window the name falls just below the fold. Fine, or tighten the layout for short screens?
- The phone photo fills 58% of the screen (the spec said about 55%). On phones the lede sits above the XP bar. The lede and XP row sit inside the HUD brackets, 20 px right of the name's edge. Keep all of this, or adjust?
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
- The tuned shelf is radius 5.5 at 22° per card (the plan said 9 and 16°). Keep the tuned values?
- On weak phones (the lite tier), card clicks use the curtain, not the zoom. Fine?
- Weak devices and the Lens (updated after the final review). The layout is now decided once per page load from quick device checks (memory, cores, width, reduced motion, WebGL); the speed probe can only switch the 3D off. So a weak device that passes the quick checks keeps the flat collage and never gets the photo grid. That includes every iPhone, since Safari reports no memory figure. The design said weak devices get the grid. Options:
  - (a) keep it as it is;
  - (b) swap to the grid while the Lens is still off screen;
  - (c) run the speed probe under the first-load curtain, so it can still choose the layout.

### Timeline

- The four Leadership role details are draft copy (Part 1).
- The Edexcel entry repeats Senior Prefect and Club President, which also have their own entries. Trim the Edexcel line, or leave it?

### Lens

- Phones show 6 photos while the note card says "10 frames". Change the card's wording, or show all 10 on phones?

### Portfolio and case studies

- The case-study title overlaps the hero shot: the lower part of the letters sits on the photo with an ivory glow. Add a stronger scrim, or keep it?
- ai-studio: confirm the client label ("Personal project") and the stack, and the card blurb.
- Your own sites: Kahatagaha's mobile index has no side padding (you can see it in its phone shot). The dashboard shots freeze one day's AI headlines. Fix the sites, or re-shoot later?

### Footer

- The footer dropped "Trading as DDC Web Services" and "Made by hand, in Colombo.", following the approved sketch. The trading name is still on /services, /privacy and in the site's search data. The wordmark fills about 55% of the card's width. Is that "giant" enough, and do you want either line back?

### Loader

- No open call. Its status words are the hero's (Part 1).

### Other

- Reduced motion: the chapter colour flips the whole page at once, treated as a still state. The alternative is no backdrop under reduced motion. Which do you want?
- Backdrop pages lose LCD sub-pixel text smoothing. This shows only with reduced motion on low-DPI screens. Accept?
- Custom cursor: see "Selected Work arc".
