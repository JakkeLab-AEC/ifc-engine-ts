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
const entities = readStepFile(source, model).entities.map((entity) => entity.id === 63 ? {
  ...entity, type: "IfcEllipseProfileDef", attributes: {
    ProfileType: { kind: "enum", value: "AREA" }, Position: { kind: "reference", id: 62 },
    SemiAxis1: { kind: "real", value: 0.4 }, SemiAxis2: { kind: "real", value: 0.2 },
  },
} : entity.id === 70 ? { ...entity, attributes: { ...entity.attributes,
  Name: { kind: "string", value: "Elliptical roof torus" },
} } : entity);
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length || validateIfcRelationships(entities).length) {
  throw new Error("Invalid elliptical revolution: " + JSON.stringify(validation.issues));
}
const content = writeStepFile(model, entities, {
  fileName: "elliptical-revolved-building.ifc", timestamp: "2026-12-11T00:00:00",
});
const output = resolve(root, process.argv[2] ?? "generated/elliptical-revolved-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const meshes = resolveIfcProductMeshes(readStepFile(content, model).entities);
const torus = meshes.find((mesh) => mesh.productId === 70);
if (meshes.length !== 9 || torus?.triangles.length !== 1536) throw new Error("Elliptical revolution failed");
console.log(JSON.stringify({ output, records: entities.length, meshes: meshes.length,
  triangles: meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0), torusTriangles: torus.triangles.length }, null, 2));
