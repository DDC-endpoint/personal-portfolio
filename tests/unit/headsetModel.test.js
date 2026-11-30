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

  test("has exactly 10 meshes, one per named part", () => {
    const { json } = readGlb();
    expect(json.meshes).toHaveLength(NODES.length);
    const meshes = NODES.map((name) => json.nodes.find((n) => n.name === name).mesh);
    expect(new Set(meshes).size).toBe(NODES.length);
  });

  describe("fit (POSITION accessor bounds, metres, head-centred)", () => {
    // { min: [x, y, z], max: [x, y, z] } of a named node's mesh.
    const bounds = (name) => {
      const { json } = readGlb();
      const node = json.nodes.find((n) => n.name === name);
      const acc = json.accessors[json.meshes[node.mesh].primitives[0].attributes.POSITION];
      return { min: acc.min, max: acc.max };
    };

    test("headProxy is centred on the origin", () => {
      const { min, max } = bounds("headProxy");
      for (let i = 0; i < 3; i++) expect(Math.abs(min[i] + max[i]) / 2).toBeLessThan(0.002);
    });

    // The visor wraps round to land on the cups' front shells, so its ends
    // reach back to z ≈ 0.05; its front clears the face, and all of it stays
    // in the front half of the head.
    test("visor sits in front of the face", () => {
      const visor = bounds("visor"), head = bounds("headProxy");
      expect(visor.max[2]).toBeGreaterThan(head.max[2] + 0.01);
      expect(visor.min[2]).toBeGreaterThan(0);
    });

    test.each(["cupL", "cupR"])("%s spans ear height (y ≈ 0)", (name) => {
      const { min, max } = bounds(name);
      expect(min[1]).toBeLessThan(0.01);
      expect(max[1]).toBeGreaterThan(-0.01);
    });

    test("band rises above the head", () => {
      expect(bounds("band").max[1]).toBeGreaterThan(bounds("headProxy").max[1]);
    });
  });
});
