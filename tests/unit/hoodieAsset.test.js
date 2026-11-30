// The hoodie cut-out the V5 hero places (public/hero/hoodie@{800,640}.webp),
// made by scripts/process-hoodie.mjs. Pure file checks with sharp.
import sharp from "sharp";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const file = (w) => fileURLToPath(new URL(`../../public/hero/hoodie@${w}.webp`, import.meta.url));

// RIFF chunk ids after the "WEBP" form type.
const chunks = (buf) => {
  const ids = [];
  for (let at = 12; at + 8 <= buf.length; ) {
    ids.push(buf.toString("ascii", at, at + 4));
    const size = buf.readUInt32LE(at + 4);
    at += 8 + size + (size & 1);
  }
  return ids;
};

// The alpha channel, row-major.
const alpha = (width) => sharp(file(width)).extractChannel(3).raw().toBuffer({ resolveWithObject: true });

describe.each([800, 640])("hoodie@%i.webp", (width) => {
  test("is a WebP with alpha", async () => {
    const meta = await sharp(file(width)).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.hasAlpha).toBe(true);
  });

  test(`is ${width} wide at 4:5`, async () => {
    const meta = await sharp(file(width)).metadata();
    expect(meta.width).toBe(width);
    expect(meta.height).toBe(width * 5 / 4);
  });

  test("carries no metadata", async () => {
    const meta = await sharp(file(width)).metadata();
    expect(meta.exif).toBeUndefined();
    expect(meta.icc).toBeUndefined();
    expect(meta.xmp).toBeUndefined();
    const ids = chunks(await readFile(file(width)));
    for (const id of ["EXIF", "ICCP", "XMP ", "C2PA"]) expect(ids).not.toContain(id);
  });

  test("the top-left 20×20 block is fully transparent", async () => {
    const { data } = await sharp(file(width))
      .extract({ left: 0, top: 0, width: 20, height: 20 })
      .extractChannel(3)
      .raw()
      .toBuffer({ resolveWithObject: true });
    expect(Math.max(...data)).toBe(0);
  });

  // Revisions 2026-12-01 § 3 → Crop: head and shoulders, about 1.4× closer.
  // On V5's first cut the head (ear to ear) was 0.354 of the frame's width.
  test("frames the head at least 1.35× the first cut's", async () => {
    const { data, info } = await alpha(width);
    // Down from the top of the head (the first row a tenth of the frame
    // wide, past any stray hair tip), the widest row (the ears) until the
    // subject narrows to under 70% of it (the neck).
    let widest = 0;
    for (let y = 0; y < info.height; y++) {
      let l = -1, r = -1;
      for (let x = 0; x < info.width; x++) if (data[y * info.width + x] > 128) { if (l < 0) l = x; r = x; }
      const w = l < 0 ? 0 : r - l + 1;
      if (!widest && w < info.width * 0.1) continue;
      if (w < widest * 0.7) break;
      widest = Math.max(widest, w);
    }
    expect(widest / info.width / 0.354).toBeGreaterThanOrEqual(1.35);
  });

  // A clean cut-out: the subject meets the frame's sides only in its last 7%
  // (where the hero's short bottom fade takes it), never higher up.
  test("the subject meets the frame's sides only in the bottom 7%", async () => {
    const { data, info } = await alpha(width);
    const stop = Math.floor(info.height * 0.93);
    let touching = 0;
    for (let y = 0; y < stop; y++) for (const x of [0, 1, info.width - 2, info.width - 1]) if (data[y * info.width + x] >= 8) touching++;
    expect(touching).toBe(0);
  });
});
