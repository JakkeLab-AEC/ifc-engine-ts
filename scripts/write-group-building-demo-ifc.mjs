import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { readIfcGroupConnections, readStepFile } from "../packages/step-reader/dist/index.js";
import { validateIfcRelationships, validateStepEntityValues, writeStepFile } from "../packages/step-writer/dist/index.js";
import { resolveIfcProductMeshesReport } from "../packages/geometry/dist/index.js";

const root = resolve(import.meta.dirname, "..");
const manifest = JSON.parse(await readFile(resolve(root, "references/manifest.json"), "utf8"));
const schema = await readFile(resolve(root, manifest.localPath), "utf8");
if (createHash("sha256").update(schema).digest("hex") !== manifest.sha256) throw new Error("Pinned schema hash mismatch");
const model = compileSchema(parseSchema(schema));
const source = await readFile(resolve(root, "fixtures/window-building.ifc"), "utf8");
const ref = (id) => ({ kind: "reference", id });
const str = (value) => ({ kind: "string", value });
const list = (values) => ({ kind: "aggregate", values });
const guid = (id) => str(id.toString(36).padStart(22, "0"));
const members = [29, 34, 39, 44, 49, 54, 59, 84];
const entities = readStepFile(source, model).entities;
entities.push(
  { id: 92, type: "IfcGroup", attributes: { GlobalId: guid(92), Name: str("Building envelope") } },
  { id: 93, type: "IfcRelAssignsToGroup", attributes: { GlobalId: guid(93),
    RelatedObjects: list(members.map(ref)), RelatingGroup: ref(92) } },
);
const validation = validateStepEntityValues(model, entities);
const relationships = validateIfcRelationships(entities);
const groups = readIfcGroupConnections(entities);
if (validation.issues.length || validation.uncheckedAttributes.length || relationships.length ||
    groups.length !== 1 || groups[0].memberIds.length !== members.length) {
  throw new Error("Invalid group building: " + JSON.stringify({ validation, relationships, groups }));
}
const content = writeStepFile(model, entities, { fileName: "group-building.ifc", timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/group-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const report = resolveIfcProductMeshesReport(readStepFile(content, model).entities);
const triangles = report.meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0);
if (report.issues.length || report.meshes.length !== 10 || triangles !== 140) {
  throw new Error("Group building scene failed: " + JSON.stringify(report.issues));
}
console.log(JSON.stringify({ output, records: entities.length, groups: groups.length,
  members: members.length, meshes: report.meshes.length, triangles }, null, 2));
