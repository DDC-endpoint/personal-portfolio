# V5 revisions, round 2 (Damian, 2026-12-01)

Damian reviewed the built revisions (R1–R11) on the dev server and asked for these changes. His answers to three question rounds are below. This spec wins over `revisions-2026-12-01.md` and `design.md` where they conflict. Everything else from round 1 stays.

## 1. Hero exit: minimise to the centre (replaces R4's move to the left)

Reference: landonorris.com, recorded headless on 2026-12-01. There, the portrait shrinks to a small centred card. Huge text lines slide past behind it, and his signature draws itself over the card in lime. Then the card scrolls away and a centred manifesto follows.

- **Card:** as you scroll from the hero, the photo shrinks to a **small card in the centre of the screen**. The card is the photo's own **4:5** shape, so it's a pure shrink and nothing is cropped. It no longer travels to the left beside About.
- **Around it, Lando-style:**
  - The About lines pass **behind** the card as big serif type while it's held.
  - Then the card scrolls up and away.
  - The About manifesto follows, **centred**.
  - The rest of About adjusts around this.
- **Signature:** it **draws by itself** once the card lands, in about 1.2 s, in electric blue. It isn't tied to the scroll any more. Scrolling back up to the hero clears it, so it draws again next time.
- Reduced motion and no-JS: the hero as today, then the centred card with the full signature, then the manifesto.
- The headset still draws away as the photo leaves the hero.
- Deep links, reloads and Back below the hero land on the finished state.

## 2. The signature: a designed "DDC"

- The word is **"DDC"**, replacing "Damian".
- **Concept** (Damian allowed using his own signature as a guide for the concept, not the letters; the controller noted it in words, and no agent sees the original):
  - one quick, thin monoline pen stroke, leaning slightly right;
  - a **tall first capital** whose stem drops **below the baseline**, with a small **hooked curl** leading into its top;
  - the following letters run **compressed and fast**, close to a rhythmic wave rather than formal letters;
  - a **long, straight, slightly rising underline** that starts low at the left, **crosses through the foot of the first letter**, and runs well past the end of the word.
- **The letters must not match his signature's.** It's built from an openly licensed (OFL) single-stroke or script font, shaped toward the concept above, and its licence goes in `CREDITS.md`.
- It draws stroke by stroke in pen order, with the underline last.
- It goes to Damian's gate.
- Never trace, vectorise, copy or commit the original, and never pass it to an agent. See the memory rule.

## 3. Home Selected Work (adjusts R6)

- The cards are **bigger: about 85% of the original (pre-R6) size**.
- They stay **close together, with no overlaps and no big gaps** between neighbours.
- Remove the **spread-out animation on load** (the arc fanning out when the section arrives). The arc is simply there, in place.
- The 16:10 aspect stays.

## 4. Lens: a camera viewfinder (replaces R7's curve strip)

It must read as clearly different from the Selected Work arc.

- **One photo at a time** inside a **camera viewfinder HUD**: focus brackets, an exposure readout, and a frame counter `01 / 10`.
- **Not too big.** It's a framed viewfinder on the page, not full-bleed. A guide: the image is at most about 60% of the viewport height on desktop.
- **Each scroll step is a shutter click:** a quick blink, then the next photo develops in. The halftone develop stays.
- The section is pinned while you step through the frames, then releases.
- The captions stay DOM and readable. The Viewer still opens on click and keyboard.
- Phones get the same idea, sized to the screen. Reduced motion and no-JS show a plain, static list or strip of the photos with captions.
- The Instagram note card follows (see § 6).

## 5. Case-study pages (adjusts R8)

- **The mosaic:** **one big browser window** (three dots and the site's address) wraps the **whole tilted mosaic**. The individual screenshots lose their own bars.
- **The main image** under the title is **about 80% of its current size**.

## 6. Small changes

- **The Lens note card** (the "10 frames" box with the Instagram pill) is **a bit bigger and centred**.
- **Footer socials:** LinkedIn, GitHub, Instagram and Discord become **pills with each one's logo and name**, so they differ from the footer's plain mono nav links. The logos are simple monochrome brand marks in `currentColor`.
- **Body text never decodes, anywhere.**
  - Only mono labels decode. Body copy (Manrope) fades or rises in.
  - This covers the /services scope note ("Every site is fully responsive…") and the FAQ answers.
  - It reverses ruling 56.

## 7. The theme-switch splash (the sun/moon toggle)

- It keeps the flood from the toggle.
- Its **moving edge gets CRT scanlines and a thin red/blue colour split** for about 0.6 s, to match the gamer theme.
- Reduced motion keeps the plain cross-fade.
- No new hues: the split uses the electric token and a red that appears only in this edge effect. Damian picked it, so it goes to his gate.

## 8. Hero hover: no visible box around the photo (bug)

- **What Damian sees:** when the hover effect turns on, the photo and the rest of the screen read as two separate sections, with a clear line around the image.
- **Reproduced 2026-12-01:** at 1440×900 `?tier=full`, dark theme, a pointer sweep across the hero lights a tint that stops in **straight vertical edges at the stage box** (x ≈ 395 and ≈ 1031). The tint is cut off instead of fading out.
- **Suspected cause, to confirm by debugging first:** the 3D mist and the trail mask work only in the stage box's pixels (`components/hero/headsetMaterials.js`, `useTrailMask.js`), and maybe the stage glow too. So the tint ends at the box edge.
- **Fix:** the effect fades out softly before any edge, so no line shows at the stage box in either theme. The 2D cursor mist (R5) carries on seamlessly outside the stage. A pixel check across the stage edge proves there's no step.

## Open from round 1, still for Damian's gate

These are still open:
- the Recent Work overlap (it wasn't reproduced);
- row 01's old screenshot;
- card 04 sitting alone;
- the mist's strength;
- the dark-pill navy text.

See `copy-review.md`.
