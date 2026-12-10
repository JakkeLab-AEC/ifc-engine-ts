import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { readIfcSystemServices, readStepFile } from "../packages/step-reader/dist/index.js";
import { validateStepEntityValues, validateIfcRelationships, writeStepFile } from "../packages/step-writer/dist/index.js";
import { resolveIfcProductMeshesReport } from "../packages/geometry/dist/index.js";

const root = resolve(import.meta.dirname, "..");
const schema = await readFile(resolve(root, "references/ifc4/IFC4_ADD2_TC1.exp"), "utf8");
const model = compileSchema(parseSchema(schema));
const source = await readFile(resolve(root, "fixtures/task-schedule-building.ifc"), "utf8");
const entities = readStepFile(source, model).entities;
const ref = (id) => ({ kind: "reference", id });
const str = (value) => ({ kind: "string", value });
const gid = (id) => str(id.toString(36).padStart(22, "0"));
entities.push(
  { id: 110, type: "IfcDistributionSystem", attributes: {
    GlobalId: gid(110), Name: str("Cold water system"),
    LongName: str("Domestic cold water"),
    PredefinedType: { kind: "enum", value: "DOMESTICCOLDWATER" },
  } },
  { id: 111, type: "IfcRelServicesBuildings", attributes: {
    GlobalId: gid(111), Name: str("Cold water building service"),
    RelatingSystem: ref(110), RelatedBuildings: { kind: "aggregate", values: [ref(13), ref(15)] },
  } },
);
const validation = validateStepEntityValues(model, entities);
const relationships = validateIfcRelationships(entities);
if (validation.issues.length || validation.uncheckedAttributes.length || relationships.length) {
  throw new Error(JSON.stringify({ validation, relationships }));
}
const content = writeStepFile(model, entities, { fileName: "system-service-building.ifc",
  timestamp: "2026-12-11T00:00:00" });
const reread = readStepFile(content, model).entities;
const links = readIfcSystemServices(reread);
if (JSON.stringify(links) !== JSON.stringify([{ relationId: 111, systemId: 110, spatialElementIds: [13, 15] }])) {
  throw new Error("System service round-trip failed: " + JSON.stringify(links));
}
const report = resolveIfcProductMeshesReport(reread);
const triangles = report.meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0);
if (report.issues.length || report.meshes.length !== 10 || triangles !== 232) {
  throw new Error("System service building failed: " + JSON.stringify(report));
}
const output = resolve(root, process.argv[2] ?? "fixtures/system-service-building.ifc");
await writeFile(output, content);
console.log(JSON.stringify({ output, records: entities.length, meshes: report.meshes.length,
  triangles, systemServiceId: 111 }, null, 2));
