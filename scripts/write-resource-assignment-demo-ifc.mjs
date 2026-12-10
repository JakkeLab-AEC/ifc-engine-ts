import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { readIfcResourceAssignments, readStepFile } from "../packages/step-reader/dist/index.js";
import { validateStepEntityValues, validateIfcRelationships, writeStepFile } from "../packages/step-writer/dist/index.js";
import { resolveIfcProductMeshesReport } from "../packages/geometry/dist/index.js";

const root = resolve(import.meta.dirname, "..");
const schema = await readFile(resolve(root, "references/ifc4/IFC4_ADD2_TC1.exp"), "utf8");
const model = compileSchema(parseSchema(schema));
const source = await readFile(resolve(root, "fixtures/process-sequence-building.ifc"), "utf8");
const entities = readStepFile(source, model).entities;
const ref = (id) => ({ kind: "reference", id });
const str = (value) => ({ kind: "string", value });
const gid = (id) => str(id.toString(36).padStart(22, "0"));
entities.push(
  { id: 107, type: "IfcLaborResource", attributes: {
    GlobalId: gid(107), Name: str("Column installation crew"),
    Identification: str("LAB-COL-01"), PredefinedType: { kind: "enum", value: "GENERAL" },
  } },
  { id: 108, type: "IfcRelAssignsToResource", attributes: {
    GlobalId: gid(108), Name: str("Crew assigned to installation"),
    RelatedObjects: { kind: "aggregate", values: [ref(103)] }, RelatingResource: ref(107),
  } },
);
const validation = validateStepEntityValues(model, entities);
const relationships = validateIfcRelationships(entities);
if (validation.issues.length || validation.uncheckedAttributes.length || relationships.length) {
  throw new Error(JSON.stringify({ validation, relationships }));
}
const content = writeStepFile(model, entities, { fileName: "resource-assignment-building.ifc",
  timestamp: "2026-12-11T00:00:00" });
const reread = readStepFile(content, model).entities;
const links = readIfcResourceAssignments(reread);
if (JSON.stringify(links) !== JSON.stringify([{ relationId: 108, resourceId: 107, relatedObjectIds: [103] }])) {
  throw new Error("Resource assignment round-trip failed: " + JSON.stringify(links));
}
const report = resolveIfcProductMeshesReport(reread);
const triangles = report.meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0);
if (report.issues.length || report.meshes.length !== 10 || triangles !== 232) {
  throw new Error("Resource assignment building failed: " + JSON.stringify(report));
}
const output = resolve(root, process.argv[2] ?? "fixtures/resource-assignment-building.ifc");
await writeFile(output, content);
console.log(JSON.stringify({ output, records: entities.length, meshes: report.meshes.length,
  triangles, resourceAssignmentId: 108 }, null, 2));
