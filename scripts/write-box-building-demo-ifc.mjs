import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { readStepFile } from "../packages/step-reader/dist/index.js";
import { validateStepEntityValues, writeStepFile } from "../packages/step-writer/dist/index.js";
import { resolveIfcProductMeshes } from "../packages/geometry/dist/index.js";

const root = resolve(import.meta.dirname, "..");
const manifest = JSON.parse(await readFile(resolve(root, "references/manifest.json"), "utf8"));
const schema = await readFile(resolve(root, manifest.localPath), "utf8");
if (createHash("sha256").update(schema).digest("hex") !== manifest.sha256) throw new Error("Pinned schema hash mismatch");
const model = compileSchema(parseSchema(schema));
const source = await readFile(resolve(root, "fixtures/small-building.ifc"), "utf8");
const ref = (id) => ({ kind: "reference", id });
const real = (value) => ({ kind: "real", value });
const aggregate = (values) => ({ kind: "aggregate", values });
const str = (value) => ({ kind: "string", value });
const entities = readStepFile(source, model).entities.map((item) => item.id === 58 ? {
  ...item, attributes: { ...item.attributes, Representations: aggregate([ref(63)]) },
} : item.id === 23 ? {
  ...item, attributes: { ...item.attributes, Representations: aggregate([ref(22), ref(66)]) },
} : item);
entities.push(
  { id: 61, type: "IfcCartesianPoint", attributes: { Coordinates: aggregate([real(-0.2), real(-0.2), real(3)]) } },
  { id: 62, type: "IfcBoundingBox", attributes: {
    Corner: ref(61), XDim: real(8.4), YDim: real(6.4), ZDim: real(0.3),
  } },
  { id: 63, type: "IfcShapeRepresentation", attributes: {
    ContextOfItems: ref(3), RepresentationIdentifier: str("Box"),
    RepresentationType: str("BoundingBox"), Items: aggregate([ref(62)]),
  } },
  { id: 64, type: "IfcCartesianPoint", attributes: { Coordinates: aggregate([real(0), real(0), real(-0.25)]) } },
  { id: 65, type: "IfcBoundingBox", attributes: {
    Corner: ref(64), XDim: real(8), YDim: real(6), ZDim: real(0.25),
  } },
  { id: 66, type: "IfcShapeRepresentation", attributes: {
    ContextOfItems: ref(3), RepresentationIdentifier: str("Box"),
    RepresentationType: str("BoundingBox"), Items: aggregate([ref(65)]),
  } },
);
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error("Invalid box demo values");
const content = writeStepFile(model, entities, { fileName: "box-building.ifc", timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/box-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const meshes = resolveIfcProductMeshes(readStepFile(content, model).entities);
console.log(JSON.stringify({ output, sha256: createHash("sha256").update(content).digest("hex"),
  records: entities.length, meshes: meshes.length, triangles: meshes.reduce((sum, item) => sum + item.triangles.length, 0),
  boxes: meshes.filter((item) => item.itemType === "IfcBoundingBox").length }, null, 2));
