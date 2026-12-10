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
const source = await readFile(resolve(root, "fixtures/polygon-column-building.ifc"), "utf8");
const ref = (id) => ({ kind: "reference", id });
const real = (value) => ({ kind: "real", value });
const aggregate = (values) => ({ kind: "aggregate", values });
const outer = [[-1, -1], [1, -1], [1.2, 0], [1, 1], [-1, 1]];
const holes = [
  [[-0.75, -0.3], [-0.25, -0.3], [-0.5, 0.3]],
  [[0.25, -0.3], [0.75, -0.3], [0.5, 0.3]],
];
const entities = readStepFile(source, model).entities.map((item) => item.id === 65 ? {
  ...item, type: "IfcArbitraryProfileDefWithVoids", attributes: {
    ProfileType: { kind: "enum", value: "AREA" }, OuterCurve: ref(78), InnerCurves: aggregate([ref(82), ref(86)]),
  },
} : item.id >= 73 && item.id <= 77 ? {
  ...item, attributes: { Coordinates: aggregate(outer[item.id - 73].map(real)) },
} : item);
for (const [holeIndex, polygon] of holes.entries()) {
  const first = 79 + holeIndex * 4;
  for (let index = 0; index < polygon.length; index++) entities.push({
    id: first + index, type: "IfcCartesianPoint", attributes: { Coordinates: aggregate(polygon[index].map(real)) },
  });
  entities.push({ id: first + polygon.length, type: "IfcPolyline", attributes: {
    Points: aggregate([...polygon.map((_, index) => ref(first + index)), ref(first)]),
  } });
}
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error("Invalid void profile values");
const content = writeStepFile(model, entities, { fileName: "void-profile-building.ifc", timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/void-profile-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const scene = resolveIfcProductMeshesReport(readStepFile(content, model).entities);
if (scene.issues.length) throw new Error("Void profile scene issue: " + scene.issues[0].message);
console.log(JSON.stringify({ output, sha256: createHash("sha256").update(content).digest("hex"),
  records: entities.length, meshes: scene.meshes.length,
  triangles: scene.meshes.reduce((sum, item) => sum + item.triangles.length, 0) }, null, 2));
