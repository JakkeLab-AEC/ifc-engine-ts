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
const aggregate = (values) => ({ kind: "aggregate", values: values.map((value) => ({ kind: "real", value })) });
const entities = readStepFile(source, model).entities.map((item) => item.id === 19 ? {
  ...item, attributes: { ...item.attributes, RelativePlacement: ref(62) },
} : item);
entities.push(
  { id: 61, type: "IfcCartesianPoint", attributes: { Coordinates: aggregate([10, 2]) } },
  { id: 62, type: "IfcAxis2Placement2D", attributes: { Location: ref(61), RefDirection: ref(63) } },
  { id: 63, type: "IfcDirection", attributes: { DirectionRatios: aggregate([0, 1]) } },
);
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error("Invalid 2D placement fixture: " + JSON.stringify(validation));
const content = writeStepFile(model, entities, { fileName: "2d-placement-building.ifc", timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/2d-placement-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const scene = resolveIfcProductMeshesReport(readStepFile(content, model).entities);
if (scene.issues.length || scene.meshes.length !== 8 ||
  JSON.stringify(scene.meshes[0].points[0]) !== JSON.stringify([10, 2, -0.25])) throw new Error("2D placement scene readback failed");
console.log(JSON.stringify({ output, sha256: createHash("sha256").update(content).digest("hex"),
  records: entities.length, meshes: scene.meshes.length,
  triangles: scene.meshes.reduce((sum, item) => sum + item.triangles.length, 0) }, null, 2));
