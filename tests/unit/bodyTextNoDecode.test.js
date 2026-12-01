import fs from "node:fs";
import path from "node:path";

// Body text never decodes (spec section 6): the scramble effect is for labels,
// the loader and the year counter only. Any new file importing scrambleText must
// be added here deliberately.
const ALLOWED = new Set([
  "components/Scramble.jsx",
  "components/MorphLoader.jsx",
  "components/timeline/YearCounter.jsx",
  "components/hero/useHeroArrival.js",
  "lib/decode.js",
]);

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : /\.(jsx?|mjs|tsx?)$/.test(e.name) ? [p] : [];
  });
}

test("only allowlisted files use scrambleText", () => {
  const offenders = [...walk("components"), ...walk("lib")]
    .map((f) => f.split(path.sep).join("/"))
    .filter((f) => !ALLOWED.has(f) && /\bscrambleText\b/.test(fs.readFileSync(f, "utf8")));
  expect(offenders).toEqual([]);
});
