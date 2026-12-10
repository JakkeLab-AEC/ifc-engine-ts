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
const source = await readFile(resolve(root, "fixtures/swept-disk-building.ifc"), "utf8");
const entities = readStepFile(source, model).entities.map((entity) => entity.id === 75 ? {
  ...entity, attributes: { ...entity.attributes, Points: { kind: "aggregate", values: [73, 74, 76].map((id) => ({ kind: "reference", id })) } },
} : entity.id === 72 ? { ...entity,
  attributes: { ...entity.attributes, Name: { kind: "string", value: "Bent entrance pipe" } } } : entity);
entities.push({ id: 76, type: "IfcCartesianPoint", attributes: { Coordinates: { kind: "aggregate", values: [6, -1, 3].map((value) => ({ kind: "real", value })) } } });
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error("Invalid bent pipe fixture");
const content = writeStepFile(model, entities, { fileName: "bent-pipe-building.ifc", timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/bent-pipe-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const meshes = resolveIfcProductMeshes(readStepFile(content, model).entities);
const triangles = meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0);
if (meshes.length !== 9 || triangles !== 480) throw new Error("Bent pipe scene readback failed");
console.log(JSON.stringify({ output, sha256: createHash("sha256").update(content).digest("hex"),
  records: entities.length, meshes: meshes.length, triangles }, null, 2));
