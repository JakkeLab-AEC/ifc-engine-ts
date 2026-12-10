import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { readIfcProcessAssignments, readStepFile } from "../packages/step-reader/dist/index.js";
import { validateStepEntityValues, validateIfcRelationships, writeStepFile } from "../packages/step-writer/dist/index.js";
import { resolveIfcProductMeshesReport } from "../packages/geometry/dist/index.js";

const root = resolve(import.meta.dirname, "..");
const schema = await readFile(resolve(root, "references/ifc4/IFC4_ADD2_TC1.exp"), "utf8");
const model = compileSchema(parseSchema(schema));
const source = await readFile(resolve(root, "fixtures/control-assignment-building.ifc"), "utf8");
const entities = readStepFile(source, model).entities;
const ref = (id) => ({ kind: "reference", id });
const str = (value) => ({ kind: "string", value });
entities.push(
  { id: 103, type: "IfcTask", attributes: {
    GlobalId: str("000000000000000000002v"), Name: str("Install entrance columns"),
    Identification: str("TASK-COL-01"), IsMilestone: { kind: "enum", value: "F" },
    PredefinedType: { kind: "enum", value: "INSTALLATION" },
  } },
  { id: 104, type: "IfcRelAssignsToProcess", attributes: {
    GlobalId: str("000000000000000000002w"), Name: str("Entrance column installation"),
    RelatedObjects: { kind: "aggregate", values: [ref(73), ref(82)] }, RelatingProcess: ref(103),
  } },
);
const validation = validateStepEntityValues(model, entities);
const relationships = validateIfcRelationships(entities);
if (validation.issues.length || validation.uncheckedAttributes.length || relationships.length) {
  throw new Error(JSON.stringify({ validation, relationships }));
}
const content = writeStepFile(model, entities, { fileName: "process-assignment-building.ifc",
  timestamp: "2026-12-11T00:00:00" });
const reread = readStepFile(content, model).entities;
const links = readIfcProcessAssignments(reread);
if (JSON.stringify(links) !== JSON.stringify([{ relationId: 104, processId: 103, relatedObjectIds: [73, 82] }])) {
  throw new Error("Process assignment round-trip failed: " + JSON.stringify(links));
}
const report = resolveIfcProductMeshesReport(reread);
const triangles = report.meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0);
if (report.issues.length || report.meshes.length !== 10 || triangles !== 232) {
  throw new Error("Process assignment building failed: " + JSON.stringify(report));
}
const output = resolve(root, process.argv[2] ?? "fixtures/process-assignment-building.ifc");
await writeFile(output, content);
console.log(JSON.stringify({ output, records: entities.length, meshes: report.meshes.length,
  triangles, processAssignmentId: 104 }, null, 2));
