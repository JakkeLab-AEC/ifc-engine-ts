import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { readStepFile } from "../packages/step-reader/dist/index.js";
import { validateIfcRelationships, validateStepEntityValues, writeStepFile } from "../packages/step-writer/dist/index.js";
import { resolveIfcProductMeshes } from "../packages/geometry/dist/index.js";

const root = resolve(import.meta.dirname, "..");
const manifest = JSON.parse(await readFile(resolve(root, "references/manifest.json"), "utf8"));
const schema = await readFile(resolve(root, manifest.localPath), "utf8");
if (createHash("sha256").update(schema).digest("hex") !== manifest.sha256) throw new Error("Pinned schema hash mismatch");
const model = compileSchema(parseSchema(schema));
const source = await readFile(resolve(root, "fixtures/arbitrary-revolved-building.ifc"), "utf8");
const ref = (id) => ({ kind: "reference", id });
const real = (value) => ({ kind: "real", value });
const list = (...values) => ({ kind: "aggregate", values });
const outline = [[0.6, -0.3], [1.2, -0.3], [1.2, -0.1], [0.9, -0.1], [0.9, 0.3], [0.6, 0.3], [0.6, -0.3]];
const entities = readStepFile(source, model).entities.map((entity) => entity.id === 79 ? {
  id: 79, type: "IfcIndexedPolyCurve", attributes: { Points: ref(80) },
} : entity.id === 70 ? { ...entity, attributes: { ...entity.attributes,
  Name: { kind: "string", value: "Indexed L-profile roof ring" },
} } : entity);
entities.push({ id: 80, type: "IfcCartesianPointList2D", attributes: {
  CoordList: list(...outline.map(([x, y]) => list(real(x), real(y)))),
} });
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length || validateIfcRelationships(entities).length) {
  throw new Error("Invalid indexed revolution: " + JSON.stringify(validation));
}
const content = writeStepFile(model, entities, { fileName: "indexed-revolved-building.ifc",
  timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/indexed-revolved-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const meshes = resolveIfcProductMeshes(readStepFile(content, model).entities);
const ring = meshes.find((mesh) => mesh.productId === 70);
if (meshes.length !== 9 || ring?.triangles.length !== 384) throw new Error("Indexed revolution failed");
console.log(JSON.stringify({ output, records: entities.length, meshes: meshes.length,
  triangles: meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0) }, null, 2));
