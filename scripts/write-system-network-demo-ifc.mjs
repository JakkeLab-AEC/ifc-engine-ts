import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { readIfcSystemNetworks, readStepFile } from "../packages/step-reader/dist/index.js";
import { validateStepEntityValues, validateIfcRelationships, writeStepFile } from "../packages/step-writer/dist/index.js";
import { resolveIfcProductMeshesReport } from "../packages/geometry/dist/index.js";

const root = resolve(import.meta.dirname, "..");
const schema = await readFile(resolve(root, "references/ifc4/IFC4_ADD2_TC1.exp"), "utf8");
const model = compileSchema(parseSchema(schema));
const source = await readFile(resolve(root, "fixtures/system-service-building.ifc"), "utf8");
const entities = readStepFile(source, model).entities;
const ref = (id) => ({ kind: "reference", id });
const str = (value) => ({ kind: "string", value });
entities.push({ id: 112, type: "IfcRelAssignsToGroup", attributes: {
  GlobalId: str((112).toString(36).padStart(22, "0")), Name: str("Cold water pipe members"),
  RelatedObjects: { kind: "aggregate", values: [ref(88), ref(89)] }, RelatingGroup: ref(110),
} });
const validation = validateStepEntityValues(model, entities);
const relationships = validateIfcRelationships(entities);
if (validation.issues.length || validation.uncheckedAttributes.length || relationships.length) {
  throw new Error(JSON.stringify({ validation, relationships }));
}
const content = writeStepFile(model, entities, { fileName: "system-network-building.ifc",
  timestamp: "2026-12-11T00:00:00" });
const reread = readStepFile(content, model).entities;
const networks = readIfcSystemNetworks(reread);
const expected = [{ systemId: 110, spatialElementIds: [13, 15], memberIds: [88, 89],
  portIds: [86, 87], portFlows: [{ portId: 86, direction: "SOURCE" },
    { portId: 87, direction: "SINK" }], portConnectionIds: [92] }];
if (JSON.stringify(networks) !== JSON.stringify(expected)) {
  throw new Error("System network round-trip failed: " + JSON.stringify(networks));
}
const report = resolveIfcProductMeshesReport(reread);
const triangles = report.meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0);
if (report.issues.length || report.meshes.length !== 10 || triangles !== 232) {
  throw new Error("System network building failed: " + JSON.stringify(report));
}
const output = resolve(root, process.argv[2] ?? "fixtures/system-network-building.ifc");
await writeFile(output, content);
console.log(JSON.stringify({ output, records: entities.length, meshes: report.meshes.length,
  triangles, systemGroupRelationId: 112 }, null, 2));
