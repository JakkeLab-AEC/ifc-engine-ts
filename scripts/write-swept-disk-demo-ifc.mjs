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
const source = await readFile(resolve(root, "fixtures/round-column-building.ifc"), "utf8");
const ref = (id) => ({ kind: "reference", id });
const real = (value) => ({ kind: "real", value });
const aggregate = (values) => ({ kind: "aggregate", values });
const entities = readStepFile(source, model).entities.map((item) => item.id === 69 ? {
  ...item, type: "IfcSweptDiskSolid", attributes: {
    Directrix: ref(75), Radius: real(0.2), InnerRadius: real(0.12),
  },
} : item.id === 70 ? {
  ...item, attributes: { ...item.attributes, RepresentationType: { kind: "string", value: "AdvancedSweptSolid" } },
} : item.id === 72 ? {
  ...item, type: "IfcPipeSegment", attributes: { ...item.attributes, Name: { kind: "string", value: "Entrance pipe" },
    PredefinedType: { kind: "enum", value: "RIGIDSEGMENT" } },
} : item);
entities.push(
  { id: 73, type: "IfcCartesianPoint", attributes: { Coordinates: aggregate([real(4), real(-1), real(0)]) } },
  { id: 74, type: "IfcCartesianPoint", attributes: { Coordinates: aggregate([real(4), real(-1), real(3)]) } },
  { id: 75, type: "IfcPolyline", attributes: { Points: aggregate([ref(73), ref(74)]) } },
);
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) {
  throw new Error(`Invalid swept disk values: ${JSON.stringify(validation)}`);
}
const content = writeStepFile(model, entities, { fileName: "swept-disk-building.ifc",
  timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/swept-disk-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const meshes = resolveIfcProductMeshes(readStepFile(content, model).entities);
const triangles = meshes.reduce((sum, item) => sum + item.triangles.length, 0);
if (meshes.length !== 9 || triangles !== 352) throw new Error(`Swept disk scene readback failed: ${meshes.length}/${triangles}`);
console.log(JSON.stringify({ output, sha256: createHash("sha256").update(content).digest("hex"),
  records: entities.length, meshes: meshes.length, triangles }, null, 2));
