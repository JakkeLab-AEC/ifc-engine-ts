import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { readStepFile } from "../packages/step-reader/dist/index.js";
import { validateStepEntityValues, writeStepFile } from "../packages/step-writer/dist/index.js";
import { resolveIfcProductMeshesReport } from "../packages/geometry/dist/index.js";

const root = resolve(import.meta.dirname, "..");
const manifest = JSON.parse(await readFile(resolve(root, "references/manifest.json"), "utf8"));
const schema = await readFile(resolve(root, manifest.localPath), "utf8");
if (createHash("sha256").update(schema).digest("hex") !== manifest.sha256) throw new Error("Pinned schema hash mismatch");
const model = compileSchema(parseSchema(schema));
const source = await readFile(resolve(root, "fixtures/small-building.ifc"), "utf8");
const ref = (id) => ({ kind: "reference", id });
const integer = (value) => ({ kind: "integer", value });
const real = (value) => ({ kind: "real", value });
const aggregate = (values) => ({ kind: "aggregate", values });
const entities = readStepFile(source, model).entities.map((item) => item.id === 56 ? {
  ...item, type: "IfcPolygonalFaceSet", attributes: {
    Coordinates: ref(55), Closed: { kind: "enum", value: "T" },
    Faces: aggregate([61, 62, 63, 64, 65, 66].map(ref)),
  },
} : item);
const quads = [[1, 4, 3, 2], [5, 6, 7, 8], [1, 2, 6, 5],
  [2, 3, 7, 6], [3, 4, 8, 7], [4, 1, 5, 8]];
for (const [index, quad] of quads.entries()) entities.push({ id: 61 + index,
  type: "IfcIndexedPolygonalFace", attributes: { CoordIndex: aggregate(quad.map(integer)) },
});
entities.push(
  { id: 67, type: "IfcColourRgbList", attributes: { ColourList: aggregate([
    [0.92, 0.24, 0.2], [0.16, 0.52, 0.9], [0.94, 0.76, 0.19],
  ].map((color) => aggregate(color.map(real)))) } },
  { id: 68, type: "IfcIndexedColourMap", attributes: {
    MappedTo: ref(56), Colours: ref(67), ColourIndex: aggregate([1, 2, 3, 1, 2, 3].map(integer)),
  } },
);
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error("Invalid polygon colour fixture");
const content = writeStepFile(model, entities, { fileName: "polygon-colour-building.ifc", timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/polygon-colour-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const scene = resolveIfcProductMeshesReport(readStepFile(content, model).entities);
const roof = scene.meshes.find((mesh) => mesh.productId === 59);
if (scene.issues.length || roof?.faceColors?.length !== 12) throw new Error("Polygon colour scene readback failed");
console.log(JSON.stringify({ output, sha256: createHash("sha256").update(content).digest("hex"),
  records: entities.length, meshes: scene.meshes.length,
  triangles: scene.meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0) }, null, 2));
