# Hero easter egg: the helmet toggle

Damian's request (2026-12-03): a small toggle that swaps the hero's 3D headphones for an armoured helmet in silver with blue highlights, with a smooth animation both ways. It must not affect performance.

## Decisions (Damian, 2026-12-03)

- **Design: inspired-by, our own.** An original armoured helmet in the spirit of the references, not a copy of Marvel's Iron Man helmet. The button uses a generic helmet glyph, never the Iron Man logo. (Marvel's designs and logo are trademarks, and this is a public business site.)
- **Transition: suit-up.**
  - **On:** the headset drops away, then the helmet's plates fly in and lock around the head: the crown first, then the side panels clamp in, then the faceplate swings shut. Last, the eye slits ignite cyan. About 1.2 s.
  - **Off:** the eyes dim, the faceplate lifts, the plates fly out, and the headset settles back on.
- **Button: in the hero HUD.** A small mono icon chip inside the HUD frame, next to the XP bar at the bottom left. It shows only with the hero, works as a toggle (helmet on/off) with `aria-pressed`, and is keyboard reachable.
- **Look: the same two layers as the headset.** A wireframe helmet at rest; the cursor trail (and the touch ghost lap) reveals the solid in-game helmet: silver shell, blue side panels and chin band, cyan-glowing eye slits.
- **State resets each visit.** The helmet stays on while browsing within a visit (client navigation), and every new load starts with the headphones. No storage.
- **No 3D, no button.** On the lite tier, on reduced motion and without WebGL the button is not rendered. No still image is made.
- **Performance: zero cost until pressed.** The helmet's code, geometry and materials load only on the first press (a dynamic import, prewarmed on idle after the first hover or focus of the button at most). Nothing is added to the first load or the idle frame budget. A visitor who never presses it pays nothing.
- **Process: exempt from SpecClaw.** This is Damian's personal portfolio, not BISTEC work. Record the reason in the launch PR description.

## Revision (Damian, 2026-12-03, after seeing the first build)

These win over the decisions above where they conflict.
- **Faithful Iron Man helmet.** The first, original design read as a bulbous capsule ("ugly"). Damian wants it as close to the real helmet as possible: the **Mark 30 "Blue Steel"** (Iron Man 3) look, with a silver faceplate and crown, royal-blue side panels and chin, and cyan eyes. He accepts the trademark risk on his site.
- **From a licensed 3D model**, not code-built: a free fan-made model under a licence that allows this use (credit line if CC-BY), recoloured to Mark 30, compressed, and still loaded only on the first press. Candidates are rendered on the hero for Damian to pick before one is used.
- **Metallic and faithful**: the silver (and the blue) are a real polished metal, with high metalness, an environment map and visible specular highlights. Faithfulness to the original helmet comes first.
- **Credits go on /privacy only**, never in the footer.
- **Keep the animation**: the suit-up choreography and timings, the two layers, the toggle behaviour (Damian: "the current animation is pretty good").
- **The button icon is the Iron Man faceplate seen from the front**: a line icon in the HUD style, the faceplate outline with the two eye slits. This replaces "a generic helmet glyph, never the Iron Man logo".
- **The headset loses its holographic visor**, in the 3D and in the static image (`npm run headset-still`).

## Revision 2 (Damian, 2026-12-03): original, but Mark 30 quality

A fan model's licence covers only the modeller's mesh, never Marvel's copyright in the helmet design, so a faithful Iron Man helmet stays a takedown risk on a business site. Damian's decision: **an original helmet, "as close as we can get to looking clean and proper like the Mark 30"**. That means:
- **The quality bar is the Mark 30's**: a sleek, angular, precisely panelled armoured helmet with crisp seams, polished metallic silver, royal-blue side panels and chin, and cyan-glowing eye slits. It must not look bulbous or toy-like.
- **The shapes are ours**: not Iron Man's faceplate pattern (its mouth line, cheek plates or brow).
- **Sourced as** a CC0/CC-BY sci-fi or armoured helmet model recoloured to that scheme, or a well-designed custom model. Candidates are rendered on the hero for Damian to pick. A credit, if one is needed, goes on /privacy.
- **The button icon** is an original sleek helmet front with two eye slits, not the Iron Man faceplate.
- Everything else in "Revision" stands: metallic finish, the kept animation, no visor.

**Built (2026-12-03): a custom model, sculpted in code.** `components/hero/helmetShell.js` lofts the shell from profile curves (front, side and plan) with explicit creases (split normals), cuts it along designed seams into the suit-up's plates (crown with spine, faceplate, side panels with stepped ear discs, chin band), each with thickness, a bevel and a gap onto the dark undersuit; `components/hero/helmet.js` dresses it (polished silver and royal-blue metal in the headset's studio light, cyan eyes) and keeps the choreography. About 22k triangles, built once on the first press. No credit is needed.

## References (concept only; never committed or traced)

Three images Damian supplied (kept outside the repo; two are third-party artists' work):
1. A full-suit game render: gunmetal silver armour, glowing cyan-blue seams, an arc-reactor chest light.
2. A Mark-style helmet render: brushed silver panels, dark recesses, cyan eye slits, a ridged crown plate.
3. The same style in front and side orthographic views: a silver shell, a royal-blue side panel with a round ear disc, a blue chin band, glowing cyan eyes.

Take from them only the palette (silver, royal blue, cyan glow) and the general idea: an armoured helmet with eye slits and side panels. The shapes are ours.
