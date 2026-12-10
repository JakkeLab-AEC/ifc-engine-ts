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
const source = await readFile(resolve(root, "fixtures/concave-face-building.ifc"), "utf8");
const real = (value) => ({ kind: "real", value });
const integer = (value) => ({ kind: "integer", value });
const list = (values) => ({ kind: "aggregate", values });
const roofPoints = [[0, 0, 3.3], [8, 0, 3.3], [8, 6, 3.3], [0, 6, 3.3],
  [3, 2, 3.3], [5, 2, 3.3], [5, 4, 3.3], [3, 4, 3.3]];
const entities = readStepFile(source, model).entities.map((entity) => entity.id === 55 ? {
  ...entity, attributes: { ...entity.attributes, CoordList: list(roofPoints.map((point) => list(point.map(real)))) },
} : entity.id === 61 ? { ...entity, type: "IfcIndexedPolygonalFaceWithVoids", attributes: {
  CoordIndex: list([1, 2, 3, 4].map(integer)),
  InnerCoordIndices: list([list([5, 6, 7, 8].map(integer))]),
} } : entity);
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error("Invalid roof hole fixture");
const content = writeStepFile(model, entities, { fileName: "roof-hole-building.ifc", timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/roof-hole-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const meshes = resolveIfcProductMeshes(readStepFile(content, model).entities);
const roof = meshes.find((mesh) => mesh.productId === 59);
const triangles = meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0);
if (meshes.length !== 8 || roof?.triangles.length !== 8 || triangles !== 92) {
  throw new Error(`Roof hole scene readback failed: ${meshes.length}/${roof?.triangles.length}/${triangles}`);
}
console.log(JSON.stringify({ output, sha256: createHash("sha256").update(content).digest("hex"),
  records: entities.length, meshes: meshes.length, triangles }, null, 2));
