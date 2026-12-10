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
const source = await readFile(resolve(root, "fixtures/circular-revolved-building.ifc"), "utf8");
const ref = (id) => ({ kind: "reference", id });
const real = (value) => ({ kind: "real", value });
const list = (...values) => ({ kind: "aggregate", values });
const entities = readStepFile(source, model).entities.map((entity) => entity.id === 63 ? {
  ...entity, type: "IfcArbitraryClosedProfileDef", attributes: {
    ProfileType: { kind: "enum", value: "AREA" }, OuterCurve: ref(79),
  },
} : entity.id === 70 ? { ...entity, attributes: { ...entity.attributes,
  Name: { kind: "string", value: "L-profile roof ring" },
} } : entity);
const outline = [[0.6, -0.3], [1.2, -0.3], [1.2, -0.1], [0.9, -0.1], [0.9, 0.3], [0.6, 0.3]];
entities.push(...outline.map(([x, y], index) => ({ id: 73 + index, type: "IfcCartesianPoint",
  attributes: { Coordinates: list(real(x), real(y)) },
})), { id: 79, type: "IfcPolyline", attributes: { Points: list(...outline.map((_, index) => ref(73 + index)), ref(73)) } });
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length || validateIfcRelationships(entities).length) {
  throw new Error("Invalid arbitrary revolution: " + JSON.stringify(validation.issues));
}
const content = writeStepFile(model, entities, {
  fileName: "arbitrary-revolved-building.ifc", timestamp: "2026-12-11T00:00:00",
});
const output = resolve(root, process.argv[2] ?? "generated/arbitrary-revolved-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const meshes = resolveIfcProductMeshes(readStepFile(content, model).entities);
const ring = meshes.find((mesh) => mesh.productId === 70);
if (meshes.length !== 9 || ring?.triangles.length !== 384) throw new Error("Arbitrary revolution failed");
console.log(JSON.stringify({ output, records: entities.length, meshes: meshes.length,
  triangles: meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0), ringTriangles: ring.triangles.length }, null, 2));
