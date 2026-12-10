import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { readIfcProcessSequences, readStepFile } from "../packages/step-reader/dist/index.js";
import { validateStepEntityValues, validateIfcRelationships, writeStepFile } from "../packages/step-writer/dist/index.js";
import { resolveIfcProductMeshesReport } from "../packages/geometry/dist/index.js";

const root = resolve(import.meta.dirname, "..");
const schema = await readFile(resolve(root, "references/ifc4/IFC4_ADD2_TC1.exp"), "utf8");
const model = compileSchema(parseSchema(schema));
const source = await readFile(resolve(root, "fixtures/process-assignment-building.ifc"), "utf8");
const entities = readStepFile(source, model).entities;
const ref = (id) => ({ kind: "reference", id });
const str = (value) => ({ kind: "string", value });
entities.push(
  { id: 105, type: "IfcTask", attributes: {
    GlobalId: str("000000000000000000002x"), Name: str("Inspect entrance columns"),
    Identification: str("TASK-COL-02"), IsMilestone: { kind: "enum", value: "F" },
    PredefinedType: { kind: "enum", value: "CONSTRUCTION" },
  } },
  { id: 106, type: "IfcRelSequence", attributes: {
    GlobalId: str("000000000000000000002y"), Name: str("Install then inspect columns"),
    RelatingProcess: ref(103), RelatedProcess: ref(105),
    SequenceType: { kind: "enum", value: "FINISH_START" },
  } },
);
const validation = validateStepEntityValues(model, entities);
const relationships = validateIfcRelationships(entities);
if (validation.issues.length || validation.uncheckedAttributes.length || relationships.length) {
  throw new Error(JSON.stringify({ validation, relationships }));
}
const content = writeStepFile(model, entities, { fileName: "process-sequence-building.ifc",
  timestamp: "2026-12-11T00:00:00" });
const reread = readStepFile(content, model).entities;
const links = readIfcProcessSequences(reread);
if (JSON.stringify(links) !== JSON.stringify([{ relationId: 106, predecessorId: 103,
  successorId: 105, sequenceType: "FINISH_START" }])) {
  throw new Error("Process sequence round-trip failed: " + JSON.stringify(links));
}
const report = resolveIfcProductMeshesReport(reread);
const triangles = report.meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0);
if (report.issues.length || report.meshes.length !== 10 || triangles !== 232) {
  throw new Error("Process sequence building failed: " + JSON.stringify(report));
}
const output = resolve(root, process.argv[2] ?? "fixtures/process-sequence-building.ifc");
await writeFile(output, content);
console.log(JSON.stringify({ output, records: entities.length, meshes: report.meshes.length,
  triangles, processSequenceId: 106 }, null, 2));
