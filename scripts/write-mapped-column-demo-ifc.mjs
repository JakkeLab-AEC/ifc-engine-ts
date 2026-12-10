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
const source = await readFile(resolve(root, "fixtures/round-column-building.ifc"), "utf8");
const ref = (id) => ({ kind: "reference", id });
const real = (value) => ({ kind: "real", value });
const str = (value) => ({ kind: "string", value });
const aggregate = (values) => ({ kind: "aggregate", values });
const entities = readStepFile(source, model).entities.map((item) => item.id === 70 ? {
  ...item, attributes: { ...item.attributes, RepresentationType: str("MappedRepresentation"), Items: aggregate([ref(79)]) },
} : item);
entities.push(
  { id: 73, type: "IfcCartesianPoint", attributes: { Coordinates: aggregate([real(0), real(0), real(1)]) } },
  { id: 74, type: "IfcAxis2Placement3D", attributes: { Location: ref(73) } },
  { id: 75, type: "IfcShapeRepresentation", attributes: {
    ContextOfItems: ref(3), RepresentationIdentifier: str("Body"),
    RepresentationType: str("SweptSolid"), Items: aggregate([ref(69)]),
  } },
  { id: 76, type: "IfcRepresentationMap", attributes: { MappingOrigin: ref(74), MappedRepresentation: ref(75) } },
  { id: 77, type: "IfcCartesianPoint", attributes: { Coordinates: aggregate([real(2), real(0), real(1)]) } },
  { id: 78, type: "IfcCartesianTransformationOperator3D", attributes: { LocalOrigin: ref(77) } },
  { id: 79, type: "IfcMappedItem", attributes: { MappingSource: ref(76), MappingTarget: ref(78) } },
);
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error("Invalid mapped column values");
const content = writeStepFile(model, entities, { fileName: "mapped-column-building.ifc", timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/mapped-column-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const scene = resolveIfcProductMeshesReport(readStepFile(content, model).entities);
if (scene.issues.length) throw new Error("Mapped column scene issue: " + scene.issues[0].message);
console.log(JSON.stringify({ output, sha256: createHash("sha256").update(content).digest("hex"),
  records: entities.length, meshes: scene.meshes.length,
  triangles: scene.meshes.reduce((sum, item) => sum + item.triangles.length, 0),
  mappedItemId: scene.meshes.find((item) => item.productId === 72)?.itemId }, null, 2));
