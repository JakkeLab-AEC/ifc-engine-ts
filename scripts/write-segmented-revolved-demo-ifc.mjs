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
const source = await readFile(resolve(root, "fixtures/indexed-revolved-building.ifc"), "utf8");
const integer = (value) => ({ kind: "integer", value });
const list = (...values) => ({ kind: "aggregate", values });
const line = (...indices) => ({ kind: "typed", type: "IfcLineIndex", value: list(...indices.map(integer)) });
const entities = readStepFile(source, model).entities.map((entity) => entity.id === 79 ? {
  ...entity, attributes: { ...entity.attributes, Segments: list(line(1, 2, 3, 4), line(4, 5, 6, 1)) },
} : entity.id === 80 ? { ...entity, attributes: { ...entity.attributes,
  CoordList: list(...entity.attributes.CoordList.values.slice(0, -1)),
} } : entity.id === 70 ? { ...entity, attributes: { ...entity.attributes,
  Name: { kind: "string", value: "Segmented indexed roof ring" },
} } : entity);
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length || validateIfcRelationships(entities).length) {
  throw new Error("Invalid segmented revolution: " + JSON.stringify(validation));
}
const content = writeStepFile(model, entities, { fileName: "segmented-revolved-building.ifc",
  timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/segmented-revolved-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const meshes = resolveIfcProductMeshes(readStepFile(content, model).entities);
const ring = meshes.find((mesh) => mesh.productId === 70);
if (meshes.length !== 9 || ring?.triangles.length !== 384) throw new Error("Segmented revolution failed");
console.log(JSON.stringify({ output, records: entities.length, meshes: meshes.length,
  triangles: meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0) }, null, 2));
