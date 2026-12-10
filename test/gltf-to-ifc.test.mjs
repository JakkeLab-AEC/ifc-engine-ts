import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parseSchema } from "@jakkelab-aec/ifc-express-parser";
import { compileSchema } from "@jakkelab-aec/ifc-schema-model";
import { inspectIfc } from "@jakkelab-aec/ifc-step-inspect";
import { resolveIfcProductMeshesReport } from "@jakkelab-aec/ifc-geometry";
import { readStepFile } from "@jakkelab-aec/ifc-step-reader";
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

test("glTF base color and blend alpha become IFC surface style", async () => {
  const styled = structuredClone(fixture);
  styled.meshes[0].primitives[0].material = 0;
  styled.materials = [{ alphaMode: "BLEND", pbrMetallicRoughness: { baseColorFactor: [0.5, 0.25, 0, 0.4] } }];
  const source = await readFile(new URL("../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(source));
  const { content } = writeGltfIfc(styled, model, { scale: 0.001 });
  const entities = readStepFile(content, model).entities;
  assert.equal(entities.filter((item) => item.type === "IfcStyledItem").length, 1);
  const report = resolveIfcProductMeshesReport(entities);
  assert.deepEqual(report.issues, []);
  assert.equal(report.meshes.length, 1);
  assert.equal(report.meshes[0].opacity, 0.4);
  const color = report.meshes[0].color;
  assert.ok(color && Math.abs(color[0] - 0.7353569830524495) < 1e-6);
  assert.ok(Math.abs(color[1] - 0.5370987304831942) < 1e-6);
  assert.equal(color[2], 0);
});

test("glTF transfer rejects unsupported color inputs instead of silently discarding them", () => {
  const invalid = structuredClone(fixture);
  invalid.meshes[0].primitives[0].material = 0;
  invalid.materials = [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }];
  assert.throws(() => extractGltfMeshes(invalid), /textures are unsupported/);
  invalid.materials = [{ pbrMetallicRoughness: { baseColorFactor: [1, 2, 1, 1] } }];
  assert.throws(() => extractGltfMeshes(invalid), /Invalid glTF baseColorFactor/);
});
