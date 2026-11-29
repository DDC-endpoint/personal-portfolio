// Chapter colours (docs/v5/design.md § 5.2). As the page scrolls, a fixed
// backdrop (components/ChapterBackdrop.jsx) eases between ivory and navy.
//
// - data-chapter="navy" tags a stretch of the page (a section) as navy;
//   anything untagged is ivory. The tags decide one thing: the chapter, which
//   is the tagged element under the middle of the viewport (chapterAt). The
//   chapter then colours the backdrop and, through html[data-chapter-now],
//   the whole page's tokens (globals.css), tagged content or not. With no JS,
//   a navy-tagged element remaps its own tokens and paints itself navy.
// - data-chapter-fixed="navy" (or "ivory") keeps an element on that chapter
//   whatever the scroll, and is never counted as a chapter: the menu overlay
//   and the footer card (a navy card on an ivory surround) use it.

export const CHAPTER_RGB = { ivory: [246, 246, 241], navy: [11, 31, 58], deep: [6, 20, 42] };

// The chapter at probeY (the viewport's middle, in the same coordinates as
// the sections'): the section whose [top, bottom) holds it, else ivory.
export function chapterAt(sections, probeY) {
  for (const s of sections) {
    if (probeY >= s.top && probeY < s.bottom) return s.chapter === "navy" ? "navy" : "ivory";
  }
  return "ivory";
}

// The backdrop's colour. The dark theme's base is already navy, so its navy
// chapters go a shade deeper instead of flashing bright.
export function backdropRgb(chapter, dark) {
  if (chapter === "navy") return dark ? CHAPTER_RGB.deep : CHAPTER_RGB.navy;
  return dark ? CHAPTER_RGB.navy : CHAPTER_RGB.ivory;
}
