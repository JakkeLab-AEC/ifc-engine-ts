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
const real = (value) => ({ kind: "real", value });
const integer = (value) => ({ kind: "integer", value });
const aggregate = (values) => ({ kind: "aggregate", values });
const ref = (id) => ({ kind: "reference", id });
const outline = [[0, 0, 3.3], [8, 0, 3.3], [8, 6, 3.3],
  [4, 3, 3.3], [0, 6, 3.3]];
const entities = readStepFile(source, model).entities.map((item) => item.id === 55 ? {
  ...item, attributes: { CoordList: aggregate(outline.map((point) => aggregate(point.map(real)))) },
} : item.id === 56 ? {
  ...item, type: "IfcPolygonalFaceSet", attributes: {
    Coordinates: ref(55), Closed: { kind: "enum", value: "F" }, Faces: aggregate([ref(61)]),
  },
} : item);
entities.push({ id: 61, type: "IfcIndexedPolygonalFace", attributes: {
  CoordIndex: aggregate([1, 2, 3, 4, 5].map(integer)),
} });
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error("Invalid concave face values");
const content = writeStepFile(model, entities, { fileName: "concave-face-building.ifc", timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/concave-face-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const scene = resolveIfcProductMeshesReport(readStepFile(content, model).entities);
if (scene.issues.length) throw new Error("Concave face scene issue: " + scene.issues[0].message);
console.log(JSON.stringify({ output, sha256: createHash("sha256").update(content).digest("hex"),
  records: entities.length, meshes: scene.meshes.length,
  triangles: scene.meshes.reduce((sum, item) => sum + item.triangles.length, 0) }, null, 2));
