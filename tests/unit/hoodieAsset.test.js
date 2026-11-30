// The hoodie cut-out the V5 hero places (public/hero/hoodie@{1000,640}.webp),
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

describe.each([1000, 640])("hoodie@%i.webp", (width) => {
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
});
