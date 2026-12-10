import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parseSchema } from "@jakkelab-aec/ifc-express-parser";
import { compileSchema } from "@jakkelab-aec/ifc-schema-model";
import { inspectIfc } from "@jakkelab-aec/ifc-step-inspect";
import { extractGltfMeshes, writeGltfIfc } from "../scripts/gltf-to-ifc.mjs";

const positions = Buffer.alloc(36);
[[0, 0, 0], [1000, 0, 0], [0, 1000, 0]].flat().forEach((value, i) => positions.writeFloatLE(value, i * 4));
const indices = Buffer.alloc(6);
[0, 1, 2].forEach((value, i) => indices.writeUInt16LE(value, i * 2));
const data = Buffer.concat([positions, indices]);
const fixture = {
  asset: { version: "2.0" }, scene: 0,
  scenes: [{ nodes: [0] }],
  nodes: [{ translation: [0, 2000, 0], children: [1] }, { name: "RW object", translation: [1000, 0, 0], mesh: 0 }],
  meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
  buffers: [{ byteLength: data.length, uri: `data:application/octet-stream;base64,${data.toString("base64")}` }],
  bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 36 }, { buffer: 0, byteOffset: 36, byteLength: 6 }],
  accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: "VEC3" },
    { bufferView: 1, componentType: 5123, count: 3, type: "SCALAR" }],
};

test("glTF hierarchy and millimetres become IFC metre tessellation", async () => {
  const meshes = extractGltfMeshes(fixture, { scale: 0.001 });
  assert.deepEqual(meshes, [{ name: "RW object", points: [[1, 2, 0], [2, 2, 0], [1, 3, 0]], triangles: [[1, 2, 3]] }]);
  const source = await readFile(new URL("../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(source));
  const result = writeGltfIfc(fixture, model, { scale: 0.001 });
  const inspected = inspectIfc(result.content);
  assert.equal(result.meshes, 1);
  assert.equal(result.triangles, 1);
  assert.deepEqual(inspected.issues, []);
  assert.equal(inspected.records.filter((record) => record.type === "IFCTRIANGULATEDFACESET").length, 1);
  assert.match(result.content, /RW object/);
});

test("glTF transfer rejects unresolved buffers and out-of-range indices", () => {
  assert.throws(() => extractGltfMeshes({ ...fixture, buffers: [{ uri: "mesh.bin", byteLength: 42 }] }), /embedded base64/);
  const broken = structuredClone(fixture);
  broken.accessors[1].count = 4;
  assert.throws(() => extractGltfMeshes(broken), /bufferView/);
});
