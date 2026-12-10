import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { readStepFile } from "../packages/step-reader/dist/index.js";
import { validateIfcRelationships, validateStepEntityValues } from "../packages/step-writer/dist/index.js";
import { resolveIfcProductMeshesReport } from "../packages/geometry/dist/index.js";

const [file] = process.argv.slice(2);
if (!file) throw new Error("Usage: node scripts/inspect-scene.mjs path/to/file.ifc");
const root = resolve(import.meta.dirname, "..");
const manifest = JSON.parse(await readFile(resolve(root, "references/manifest.json"), "utf8"));
const source = await readFile(resolve(root, manifest.localPath), "utf8");
if (createHash("sha256").update(source).digest("hex") !== manifest.sha256) throw new Error("Pinned schema hash mismatch");
const model = compileSchema(parseSchema(source));
const content = await readFile(resolve(file), "utf8");
const parsed = readStepFile(content, model);
const validation = validateStepEntityValues(model, parsed.entities);
const relationshipIssues = validateIfcRelationships(parsed.entities);
const scene = resolveIfcProductMeshesReport(parsed.entities);
const meshes = scene.meshes;
const products = meshes.map((mesh) => ({
  productId: mesh.productId, productType: mesh.productType, name: mesh.name,
  itemId: mesh.itemId, sourceItemId: mesh.sourceItemId, itemType: mesh.itemType,
  vertices: mesh.points.length, triangles: mesh.triangles.length,
  bounds: [0, 1, 2].map((axis) => mesh.points.reduce(([min, max], point) =>
    [Math.min(min, point[axis]), Math.max(max, point[axis])], [Infinity, -Infinity])),
}));
console.log(JSON.stringify({ file: resolve(file), schema: model.schema, records: parsed.entities.length,
  supportedMeshes: meshes.length, triangleCount: meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0),
  unsupportedRecords: parsed.unknownRecords.length, meshIssues: scene.issues,
  checkedAttributes: validation.checkedAttributes,
  uncheckedAttributes: validation.uncheckedAttributes, valueIssues: validation.issues,
  relationshipIssues, products }, null, 2));
if (validation.issues.length || relationshipIssues.length) process.exitCode = 1;
