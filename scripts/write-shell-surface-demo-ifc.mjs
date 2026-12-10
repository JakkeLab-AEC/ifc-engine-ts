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
const source = await readFile(resolve(root, "fixtures/face-surface-building.ifc"), "utf8");
const ref = (id) => ({ kind: "reference", id });
const aggregate = (values) => ({ kind: "aggregate", values });
const entities = readStepFile(source, model).entities.map((item) => item.id === 56 ? {
  ...item, type: "IfcShellBasedSurfaceModel", attributes: { SbsmBoundary: aggregate([ref(87), ref(88)]) },
} : item.id === 57 ? {
  ...item, attributes: { ...item.attributes, RepresentationType: { kind: "string", value: "SurfaceModel" } },
} : item);
entities.push({ id: 88, type: "IfcOpenShell", attributes: { CfsFaces: aggregate([ref(81)]) } });
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error("Invalid shell surface fixture: " + JSON.stringify(validation));
const content = writeStepFile(model, entities, { fileName: "shell-surface-building.ifc", timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/shell-surface-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const report = resolveIfcProductMeshesReport(readStepFile(content, model).entities);
if (report.issues.length || report.meshes.length !== 8 ||
  report.meshes.find((mesh) => mesh.sourceItemId === 56)?.triangles.length !== 4) {
  throw new Error("Shell surface scene readback failed: " + JSON.stringify(report.issues));
}
console.log(JSON.stringify({ output, sha256: createHash("sha256").update(content).digest("hex"),
  records: entities.length, meshes: report.meshes.length,
  triangles: report.meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0) }, null, 2));
