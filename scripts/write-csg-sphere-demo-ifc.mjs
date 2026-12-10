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
  ...item, type: "IfcCsgSolid", attributes: { TreeRootExpression: ref(73) },
} : item.id === 70 ? {
  ...item, attributes: { ...item.attributes, RepresentationType: { kind: "string", value: "CSG" } },
} : item);
entities.push(
  { id: 73, type: "IfcSphere", attributes: { Position: ref(75), Radius: real(0.9) } },
  { id: 74, type: "IfcCartesianPoint", attributes: {
    Coordinates: aggregate([real(4), real(-1.2), real(1.2)]),
  } },
  { id: 75, type: "IfcAxis2Placement3D", attributes: { Location: ref(74) } },
);
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error("Invalid sphere primitive values");
const content = writeStepFile(model, entities, { fileName: "csg-sphere-building.ifc", timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/csg-sphere-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const meshes = resolveIfcProductMeshes(readStepFile(content, model).entities);
if (meshes.length !== 9 || meshes.reduce((sum, item) => sum + item.triangles.length, 0) !== 1056) {
  throw new Error("Sphere scene readback failed");
}
console.log(JSON.stringify({ output, sha256: createHash("sha256").update(content).digest("hex"),
  records: entities.length, meshes: meshes.length,
  triangles: meshes.reduce((sum, item) => sum + item.triangles.length, 0) }, null, 2));
