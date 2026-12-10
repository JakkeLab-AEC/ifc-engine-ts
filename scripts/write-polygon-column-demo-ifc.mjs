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
const aggregate = (values) => ({ kind: "aggregate", values });
const polygon = [[-0.5, -0.4], [0.5, -0.4], [0.7, 0], [0.5, 0.4], [-0.5, 0.4]];
const entities = readStepFile(source, model).entities.map((item) => item.id === 65 ? {
  ...item, type: "IfcArbitraryClosedProfileDef", attributes: {
    ProfileType: { kind: "enum", value: "AREA" }, OuterCurve: ref(78),
  },
} : item);
for (let index = 0; index < polygon.length; index++) {
  entities.push({ id: 73 + index, type: "IfcCartesianPoint", attributes: {
    Coordinates: aggregate(polygon[index].map(real)),
  } });
}
entities.push({ id: 78, type: "IfcPolyline", attributes: {
  Points: aggregate([...polygon.map((_, index) => ref(73 + index)), ref(73)]),
} });
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error("Invalid polygon profile values");
const content = writeStepFile(model, entities, { fileName: "polygon-column-building.ifc", timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/polygon-column-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const scene = resolveIfcProductMeshesReport(readStepFile(content, model).entities);
if (scene.issues.length) throw new Error("Polygon column scene issue: " + scene.issues[0].message);
console.log(JSON.stringify({ output, sha256: createHash("sha256").update(content).digest("hex"),
  records: entities.length, meshes: scene.meshes.length,
  triangles: scene.meshes.reduce((sum, item) => sum + item.triangles.length, 0) }, null, 2));
