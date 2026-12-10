import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { readStepFile } from "../packages/step-reader/dist/index.js";
import { validateStepEntityValues, validateIfcRelationships, writeStepFile } from "../packages/step-writer/dist/index.js";
import { resolveIfcProductMeshesReport } from "../packages/geometry/dist/index.js";

const root = resolve(import.meta.dirname, "..");
const schema = await readFile(resolve(root, "references/ifc4/IFC4_ADD2_TC1.exp"), "utf8");
const model = compileSchema(parseSchema(schema));
const source = await readFile(resolve(root, "fixtures/path-connection-building.ifc"), "utf8");
const entities = readStepFile(source, model).entities;
const ref = (id) => ({ kind: "reference", id });
const str = (value) => ({ kind: "string", value });
const rootEntity = (id, type, name, attributes = {}) => ({ id, type, attributes: {
  GlobalId: str(id.toString(36).padStart(22, "0")), Name: str(name), ...attributes,
} });
entities.push(
  rootEntity(86, "IfcDistributionPort", "Supply outlet", { FlowDirection: { kind: "enum", value: "SOURCE" } }),
  rootEntity(87, "IfcDistributionPort", "Supply inlet", { FlowDirection: { kind: "enum", value: "SINK" } }),
  rootEntity(88, "IfcPipeSegment", "Supply pipe A"),
  rootEntity(89, "IfcPipeSegment", "Supply pipe B"),
  rootEntity(90, "IfcRelConnectsPortToElement", "Outlet on pipe A", { RelatingPort: ref(86), RelatedElement: ref(88) }),
  rootEntity(91, "IfcRelConnectsPortToElement", "Inlet on pipe B", { RelatingPort: ref(87), RelatedElement: ref(89) }),
  rootEntity(92, "IfcRelConnectsPorts", "Pipe junction", { RelatingPort: ref(86), RelatedPort: ref(87) }),
);
const validation = validateStepEntityValues(model, entities);
const relationships = validateIfcRelationships(entities);
if (validation.issues.length || validation.uncheckedAttributes.length || relationships.length) {
  throw new Error(JSON.stringify({ validation, relationships }));
}
const content = writeStepFile(model, entities, { fileName: "port-connection-building.ifc",
  timestamp: "2026-12-11T00:00:00" });
const report = resolveIfcProductMeshesReport(readStepFile(content, model).entities);
const triangles = report.meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0);
if (report.issues.length || report.meshes.length !== 10 || triangles !== 232) {
  throw new Error("Port connection building failed: " + JSON.stringify(report));
}
const output = resolve(root, process.argv[2] ?? "fixtures/port-connection-building.ifc");
await writeFile(output, content);
console.log(JSON.stringify({ output, records: entities.length, meshes: report.meshes.length,
  triangles, portConnectionId: 92 }, null, 2));
