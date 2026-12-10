import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { parseSchema } from "@jakkelab-aec/ifc-express-parser";
import { compileSchema } from "@jakkelab-aec/ifc-schema-model";
import { inspectIfc } from "@jakkelab-aec/ifc-step-inspect";
import { resolveIfcProductMeshesReport } from "@jakkelab-aec/ifc-geometry";
import { readStepFile } from "@jakkelab-aec/ifc-step-reader";
import { extractGltfMeshes, isClosedGltfMesh, loadGltfInput, parseGlb, writeGltfIfc } from "../scripts/gltf-to-ifc.mjs";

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

function glbFixture() {
  const document = structuredClone(fixture);
  delete document.buffers[0].uri;
  const json = Buffer.from(JSON.stringify(document), "utf8");
  const jsonLength = Math.ceil(json.length / 4) * 4;
  const binLength = Math.ceil(data.length / 4) * 4;
  const bytes = Buffer.alloc(12 + 8 + jsonLength + 8 + binLength);
  bytes.writeUInt32LE(0x46546c67, 0);
  bytes.writeUInt32LE(2, 4);
  bytes.writeUInt32LE(bytes.length, 8);
  bytes.writeUInt32LE(jsonLength, 12);
  bytes.writeUInt32LE(0x4e4f534a, 16);
  bytes.fill(0x20, 20, 20 + jsonLength);
  json.copy(bytes, 20);
  const binHeader = 20 + jsonLength;
  bytes.writeUInt32LE(binLength, binHeader);
  bytes.writeUInt32LE(0x004e4942, binHeader + 4);
  data.copy(bytes, binHeader + 8);
  return bytes;
}

function fourPointFixture(mode) {
  const document = structuredClone(fixture);
  const points = Buffer.alloc(48);
  [[0, 0, 0], [1000, 0, 0], [0, 1000, 0], [1000, 1000, 0]].flat()
    .forEach((value, i) => points.writeFloatLE(value, i * 4));
  document.buffers = [{ byteLength: points.length,
    uri: `data:application/octet-stream;base64,${points.toString("base64")}` }];
  document.bufferViews = [{ buffer: 0, byteOffset: 0, byteLength: points.length }];
  document.accessors = [{ bufferView: 0, componentType: 5126, count: 4, type: "VEC3" }];
  document.meshes[0].primitives[0] = { mode, attributes: { POSITION: 0 } };
  return document;
}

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

test("Y-up glTF coordinates rotate into IFC Z-up without reflection", async () => {
  const meshes = extractGltfMeshes(fixture, { scale: 0.001, upAxis: "Y" });
  assert.deepEqual(meshes[0].points, [[1, 0, 2], [2, 0, 2], [1, 0, 3]]);
  assert.deepEqual(meshes[0].triangles, [[1, 2, 3]]);
  assert.throws(() => extractGltfMeshes(fixture, { upAxis: "X" }), /upAxis must be Y or Z/);
  const schema = await readFile(new URL("../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const result = writeGltfIfc(fixture, model, { scale: 0.001, upAxis: "Y" });
  const report = resolveIfcProductMeshesReport(readStepFile(result.content, model).entities);
  assert.deepEqual(report.issues, []);
  assert.deepEqual(report.meshes[0].points, meshes[0].points);
});

test("glTF CLI accepts Y-up input with metre units", async () => {
  const temporary = await mkdtemp(join(tmpdir(), "ifc-gltf-y-up-"));
  try {
    const input = join(temporary, "mesh.gltf");
    const output = join(temporary, "mesh.ifc");
    await writeFile(input, JSON.stringify(fixture));
    await promisify(execFile)(process.execPath, [fileURLToPath(new URL("../scripts/gltf-to-ifc.mjs", import.meta.url)),
      input, output, "1", "Y"]);
    const schema = await readFile(new URL("../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
    const model = compileSchema(parseSchema(schema));
    const source = await readFile(output, "utf8");
    assert.deepEqual(inspectIfc(source).issues, []);
    const report = resolveIfcProductMeshesReport(readStepFile(source, model).entities);
    assert.deepEqual(report.issues, []);
    assert.deepEqual(report.meshes[0].points[0], [1000, 0, 2000]);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
});

test("static glTF morph POSITION uses mesh weights and node overrides", async () => {
  const delta = Buffer.alloc(36);
  delta.writeFloatLE(1000, 8);
  const bytes = Buffer.concat([data, Buffer.alloc(2), delta]);
  const morphed = structuredClone(fixture);
  morphed.buffers[0] = { byteLength: bytes.length,
    uri: `data:application/octet-stream;base64,${bytes.toString("base64")}` };
  morphed.bufferViews.push({ buffer: 0, byteOffset: 44, byteLength: 36 });
  morphed.accessors.push({ bufferView: 2, componentType: 5126, count: 3, type: "VEC3" });
  morphed.meshes[0].weights = [0.5];
  morphed.meshes[0].primitives[0].targets = [{ POSITION: 2 }];
  assert.deepEqual(extractGltfMeshes(morphed, { scale: 0.001 })[0].points[0], [1, 2, 0.5]);
  morphed.nodes[1].weights = [1];
  assert.deepEqual(extractGltfMeshes(morphed, { scale: 0.001 })[0].points[0], [1, 2, 1]);
  const schema = await readFile(new URL("../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const result = writeGltfIfc(morphed, model, { scale: 0.001 });
  assert.deepEqual(resolveIfcProductMeshesReport(readStepFile(result.content, model).entities).meshes[0].points[0],
    [1, 2, 1]);
  morphed.nodes[1].weights = [1, 2];
  assert.throws(() => extractGltfMeshes(morphed), /Invalid glTF morph weights/);
  morphed.nodes[1].weights = [1];
  morphed.accessors[2].count = 2;
  assert.throws(() => extractGltfMeshes(morphed), /Morph POSITION count mismatch/);
});

test("closed glTF tetrahedron sets IFC Closed while an open triangle does not", async () => {
  const vertices = Buffer.alloc(48);
  [[0, 0, 0], [1000, 0, 0], [0, 1000, 0], [0, 0, 1000]].flat()
    .forEach((value, index) => vertices.writeFloatLE(value, index * 4));
  const faces = Buffer.alloc(24);
  [[0, 2, 1], [0, 1, 3], [1, 2, 3], [2, 0, 3]].flat()
    .forEach((value, index) => faces.writeUInt16LE(value, index * 2));
  const bytes = Buffer.concat([vertices, faces]);
  const tetra = structuredClone(fixture);
  tetra.buffers[0] = { byteLength: bytes.length,
    uri: `data:application/octet-stream;base64,${bytes.toString("base64")}` };
  tetra.bufferViews = [{ buffer: 0, byteOffset: 0, byteLength: 48 },
    { buffer: 0, byteOffset: 48, byteLength: 24 }];
  tetra.accessors[0].count = 4;
  tetra.accessors[1].count = 12;
  const schema = await readFile(new URL("../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const closed = extractGltfMeshes(tetra, { scale: 0.001 })[0];
  assert.equal(isClosedGltfMesh(closed), true);
  const written = readStepFile(writeGltfIfc(tetra, model, { scale: 0.001 }).content, model).entities;
  assert.deepEqual(written.find((item) => item.type === "IfcTriangulatedFaceSet").attributes.Closed,
    { kind: "enum", value: "T" });
  const open = readStepFile(writeGltfIfc(fixture, model, { scale: 0.001 }).content, model).entities;
  assert.deepEqual(open.find((item) => item.type === "IfcTriangulatedFaceSet").attributes.Closed,
    { kind: "enum", value: "F" });
  assert.equal(isClosedGltfMesh({ ...closed, triangles: closed.triangles.slice(1) }), false);
  assert.equal(isClosedGltfMesh({ ...closed, points: [...closed.points, [...closed.points[0]]],
    triangles: [[5, ...closed.triangles[0].slice(1)], ...closed.triangles.slice(1)] }), true);
  assert.equal(isClosedGltfMesh({ ...closed,
    triangles: [[closed.triangles[0][0], closed.triangles[0][2], closed.triangles[0][1]],
      ...closed.triangles.slice(1)] }), false);
});

test("glTF transfer rejects unresolved buffers and out-of-range indices", () => {
  assert.throws(() => extractGltfMeshes({ ...fixture, buffers: [{ uri: "mesh.bin", byteLength: 42 }] }), /embedded base64/);
  const broken = structuredClone(fixture);
  broken.accessors[1].count = 4;
  assert.throws(() => extractGltfMeshes(broken), /bufferView/);
});

test("sparse glTF positions without a base view become IFC triangles", async () => {
  const sparseBytes = Buffer.concat([Buffer.from([0, 1, 2, 0]), positions, indices]);
  const sparse = structuredClone(fixture);
  sparse.buffers = [{ byteLength: sparseBytes.length,
    uri: `data:application/octet-stream;base64,${sparseBytes.toString("base64")}` }];
  sparse.bufferViews = [
    { buffer: 0, byteOffset: 0, byteLength: 3 },
    { buffer: 0, byteOffset: 4, byteLength: 36 },
    { buffer: 0, byteOffset: 40, byteLength: 6 },
  ];
  sparse.accessors = [
    { componentType: 5126, count: 3, type: "VEC3", sparse: {
      count: 3, indices: { bufferView: 0, componentType: 5121 }, values: { bufferView: 1 },
    } },
    { bufferView: 2, componentType: 5123, count: 3, type: "SCALAR" },
  ];
  assert.deepEqual(extractGltfMeshes(sparse, { scale: 0.001 }),
    extractGltfMeshes(fixture, { scale: 0.001 }));
  const schema = await readFile(new URL("../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const result = writeGltfIfc(sparse, compileSchema(parseSchema(schema)), { scale: 0.001 });
  assert.deepEqual(inspectIfc(result.content).issues, []);
  const invalid = structuredClone(sparse);
  const badBytes = Buffer.from(sparseBytes);
  badBytes[1] = 0;
  invalid.buffers[0].uri = `data:application/octet-stream;base64,${badBytes.toString("base64")}`;
  assert.throws(() => extractGltfMeshes(invalid), /Invalid sparse accessor indices/);
});

test("sparse glTF overrides one base position without changing the others", () => {
  const replacement = Buffer.alloc(12);
  replacement.writeFloatLE(2000, 0);
  const bytes = Buffer.concat([data, Buffer.from([0, 0, 1, 0, 0, 0]), replacement]);
  const sparse = structuredClone(fixture);
  sparse.buffers[0] = { byteLength: bytes.length,
    uri: `data:application/octet-stream;base64,${bytes.toString("base64")}` };
  sparse.bufferViews.push({ buffer: 0, byteOffset: 44, byteLength: 1 },
    { buffer: 0, byteOffset: 48, byteLength: 12 });
  sparse.accessors[0].sparse = { count: 1,
    indices: { bufferView: 2, componentType: 5121 }, values: { bufferView: 3 } };
  assert.deepEqual(extractGltfMeshes(sparse, { scale: 0.001 })[0].points,
    [[1, 2, 0], [3, 2, 0], [1, 3, 0]]);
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

test("GLB JSON and BIN chunks feed the same IFC mesh transfer", async () => {
  const { document, binChunk } = parseGlb(glbFixture());
  assert.deepEqual(extractGltfMeshes(document, { scale: 0.001, binChunk }),
    extractGltfMeshes(fixture, { scale: 0.001 }));
  const source = await readFile(new URL("../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(source));
  const result = writeGltfIfc(document, model, { scale: 0.001, binChunk });
  assert.equal(result.meshes, 1);
  assert.equal(result.triangles, 1);
  assert.deepEqual(inspectIfc(result.content).issues, []);
});

test("GLB parser rejects incorrect header and chunk boundaries", () => {
  const bytes = glbFixture();
  const badHeader = Buffer.from(bytes);
  badHeader.writeUInt32LE(bytes.length + 4, 8);
  assert.throws(() => parseGlb(badHeader), /Invalid GLB header/);
  const badOrder = Buffer.from(bytes);
  badOrder.writeUInt32LE(0x004e4942, 16);
  assert.throws(() => parseGlb(badOrder), /JSON chunk must be first/);
  const badLength = Buffer.from(bytes);
  badLength.writeUInt32LE(bytes.length, 12);
  assert.throws(() => parseGlb(badLength), /Invalid GLB chunk length/);
});

test("GLB command line conversion writes a readable IFC", async () => {
  const temporary = await mkdtemp(join(tmpdir(), "ifc-glb-"));
  try {
    const input = join(temporary, "triangle.glb");
    const output = join(temporary, "triangle.ifc");
    await writeFile(input, glbFixture());
    await promisify(execFile)(process.execPath, [fileURLToPath(new URL("../scripts/gltf-to-ifc.mjs", import.meta.url)),
      input, output, "0.001"]);
    const inspected = inspectIfc(await readFile(output, "utf8"));
    assert.deepEqual(inspected.issues, []);
    assert.equal(inspected.records.filter((record) => record.type === "IFCTRIANGULATEDFACESET").length, 1);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
});

test("JSON glTF command line resolves a percent-encoded sibling BIN file", async () => {
  const temporary = await mkdtemp(join(tmpdir(), "ifc-gltf-bin-"));
  try {
    const document = structuredClone(fixture);
    document.buffers[0].uri = "mesh%20data.bin";
    const input = join(temporary, "mesh.gltf");
    const output = join(temporary, "mesh.ifc");
    await writeFile(input, JSON.stringify(document));
    await writeFile(join(temporary, "mesh data.bin"), data);
    const loaded = await loadGltfInput(input);
    assert.deepEqual(extractGltfMeshes(loaded.document, { scale: 0.001, externalBuffers: loaded.externalBuffers }),
      extractGltfMeshes(fixture, { scale: 0.001 }));
    await promisify(execFile)(process.execPath, [fileURLToPath(new URL("../scripts/gltf-to-ifc.mjs", import.meta.url)),
      input, output, "0.001"]);
    assert.deepEqual(inspectIfc(await readFile(output, "utf8")).issues, []);

    document.buffers[0].uri = "../outside.bin";
    await writeFile(input, JSON.stringify(document));
    await assert.rejects(() => loadGltfInput(input), /escapes input directory/);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
});

test("glTF triangle strip and fan expand into consistently wound IFC triangles", async () => {
  const strip = extractGltfMeshes(fourPointFixture(5), { scale: 0.001 });
  const fan = extractGltfMeshes(fourPointFixture(6), { scale: 0.001 });
  assert.deepEqual(strip[0].triangles, [[1, 2, 3], [3, 2, 4]]);
  assert.deepEqual(fan[0].triangles, [[1, 2, 3], [1, 3, 4]]);
  const source = await readFile(new URL("../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(source));
  const result = writeGltfIfc(fourPointFixture(5), model, { scale: 0.001 });
  assert.equal(result.triangles, 2);
  assert.deepEqual(inspectIfc(result.content).issues, []);
});
