// Chapter colours (docs/v5/design.md § 5.2). As the page scrolls, a fixed
// backdrop (components/ChapterBackdrop.jsx) eases between ivory and navy:
// the chapter is the section under the middle of the viewport. Sections opt
// in with data-chapter="navy"; everything else is ivory.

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
