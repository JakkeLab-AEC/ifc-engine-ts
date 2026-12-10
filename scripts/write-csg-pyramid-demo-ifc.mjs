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
const entities = readStepFile(source, model).entities.map((item) => item.id === 57 ? {
  ...item, attributes: { ...item.attributes, RepresentationType: { kind: "string", value: "CSG" } },
} : item.id === 56 ? {
  ...item, type: "IfcCsgSolid", attributes: { TreeRootExpression: ref(63) },
} : item);
entities.push(
  { id: 61, type: "IfcCartesianPoint", attributes: { Coordinates: aggregate([real(4), real(3), real(3)]) } },
  { id: 62, type: "IfcAxis2Placement3D", attributes: { Location: ref(61) } },
  { id: 63, type: "IfcRectangularPyramid", attributes: {
    Position: ref(62), XLength: real(8.4), YLength: real(6.4), Height: real(1.7),
  } },
);
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error("Invalid pyramid demo values");
const content = writeStepFile(model, entities, { fileName: "csg-pyramid-building.ifc", timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/csg-pyramid-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const meshes = resolveIfcProductMeshes(readStepFile(content, model).entities);
console.log(JSON.stringify({ output, sha256: createHash("sha256").update(content).digest("hex"),
  records: entities.length, meshes: meshes.length, triangles: meshes.reduce((sum, item) => sum + item.triangles.length, 0),
  pyramids: meshes.filter((item) => item.itemType === "IfcRectangularPyramid").length }, null, 2));
