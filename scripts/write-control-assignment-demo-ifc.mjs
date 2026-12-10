import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { readIfcControlAssignments, readStepFile } from "../packages/step-reader/dist/index.js";
import { validateStepEntityValues, validateIfcRelationships, writeStepFile } from "../packages/step-writer/dist/index.js";
import { resolveIfcProductMeshesReport } from "../packages/geometry/dist/index.js";

const root = resolve(import.meta.dirname, "..");
const schema = await readFile(resolve(root, "references/ifc4/IFC4_ADD2_TC1.exp"), "utf8");
const model = compileSchema(parseSchema(schema));
const source = await readFile(resolve(root, "fixtures/structural-load-building.ifc"), "utf8");
const entities = readStepFile(source, model).entities;
const ref = (id) => ({ kind: "reference", id });
const str = (value) => ({ kind: "string", value });
entities.push(
  { id: 101, type: "IfcCostItem", attributes: {
    GlobalId: str("000000000000000000002t"), Name: str("Entrance columns cost item"),
    Identification: str("COST-COL-01"), PredefinedType: { kind: "enum", value: "NOTDEFINED" },
  } },
  { id: 102, type: "IfcRelAssignsToControl", attributes: {
    GlobalId: str("000000000000000000002u"), Name: str("Entrance column cost assignment"),
    RelatedObjects: { kind: "aggregate", values: [ref(73), ref(82)] }, RelatingControl: ref(101),
  } },
);
const validation = validateStepEntityValues(model, entities);
const relationships = validateIfcRelationships(entities);
if (validation.issues.length || validation.uncheckedAttributes.length || relationships.length) {
  throw new Error(JSON.stringify({ validation, relationships }));
}
const content = writeStepFile(model, entities, { fileName: "control-assignment-building.ifc",
  timestamp: "2026-12-11T00:00:00" });
const reread = readStepFile(content, model).entities;
const links = readIfcControlAssignments(reread);
if (JSON.stringify(links) !== JSON.stringify([{ relationId: 102, controlId: 101, relatedObjectIds: [73, 82] }])) {
  throw new Error("Control assignment round-trip failed: " + JSON.stringify(links));
}
const report = resolveIfcProductMeshesReport(reread);
const triangles = report.meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0);
if (report.issues.length || report.meshes.length !== 10 || triangles !== 232) {
  throw new Error("Control assignment building failed: " + JSON.stringify(report));
}
const output = resolve(root, process.argv[2] ?? "fixtures/control-assignment-building.ifc");
await writeFile(output, content);
console.log(JSON.stringify({ output, records: entities.length, meshes: report.meshes.length,
  triangles, controlAssignmentId: 102 }, null, 2));
