// The V5 hero's 3D headset + visor (public/models/headset.glb), built from
// primitives by scripts/build-headset.mjs. Pure node: reads the GLB container
// with fs and parses its JSON chunk — no three.js.
import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";

const FILE = fileURLToPath(new URL("../../public/models/headset.glb", import.meta.url));
const NODES = ["band", "cupL", "cupR", "ringL", "ringR", "logoL", "logoR", "mic", "visor", "headProxy"];

// GLB: 12-byte header ("glTF", version, length), then chunks of
// [length, type, data]. The first chunk is the JSON one ("JSON").
const readGlb = () => {
  const buf = readFileSync(FILE);
  const magic = buf.toString("ascii", 0, 4);
  const version = buf.readUInt32LE(4);
  const length = buf.readUInt32LE(8);
  const jsonLength = buf.readUInt32LE(12);
  const jsonType = buf.toString("ascii", 16, 20);
  const json = JSON.parse(buf.toString("utf8", 20, 20 + jsonLength));
  return { buf, magic, version, length, jsonType, json };
};

describe("headset.glb", () => {
  test("is a binary glTF 2.0 with a JSON chunk", () => {
    const { buf, magic, version, length, jsonType } = readGlb();
    expect(magic).toBe("glTF");
    expect(version).toBe(2);
    expect(length).toBe(buf.length);
    expect(jsonType).toBe("JSON");
  });

  test("is under 300 KB", () => {
    expect(statSync(FILE).size).toBeLessThan(300 * 1024);
  });

  test.each(NODES)("has exactly one node named %s, with a mesh", (name) => {
    const { json } = readGlb();
    const hits = json.nodes.filter((n) => n.name === name);
    expect(hits).toHaveLength(1);
    expect(hits[0].mesh).toBeTypeOf("number");
  });
});
