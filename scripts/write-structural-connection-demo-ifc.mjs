import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { readIfcStructuralConnections, readStepFile } from "../packages/step-reader/dist/index.js";
import { validateStepEntityValues, validateIfcRelationships, writeStepFile } from "../packages/step-writer/dist/index.js";
import { resolveIfcProductMeshesReport } from "../packages/geometry/dist/index.js";

const root = resolve(import.meta.dirname, "..");
const schema = await readFile(resolve(root, "references/ifc4/IFC4_ADD2_TC1.exp"), "utf8");
const model = compileSchema(parseSchema(schema));
const source = await readFile(resolve(root, "fixtures/port-connection-building.ifc"), "utf8");
const entities = readStepFile(source, model).entities;
const ref = (id) => ({ kind: "reference", id });
const str = (value) => ({ kind: "string", value });
const rootEntity = (id, type, name, attributes = {}) => ({ id, type, attributes: {
  GlobalId: str(id.toString(36).padStart(22, "0")), Name: str(name), ...attributes,
} });
entities.push(
  rootEntity(93, "IfcStructuralCurveMember", "Roof analysis member A", {
    PredefinedType: { kind: "enum", value: "RIGID_JOINED_MEMBER" }, Axis: ref(64),
  }),
  rootEntity(94, "IfcStructuralCurveMember", "Roof analysis member B", {
    PredefinedType: { kind: "enum", value: "PIN_JOINED_MEMBER" }, Axis: ref(64),
  }),
  rootEntity(95, "IfcStructuralPointConnection", "Roof analysis joint"),
  rootEntity(96, "IfcRelConnectsStructuralMember", "First member to joint", {
    RelatingStructuralMember: ref(93), RelatedStructuralConnection: ref(95),
  }),
  rootEntity(97, "IfcRelConnectsStructuralMember", "Second member to joint", {
    RelatingStructuralMember: ref(94), RelatedStructuralConnection: ref(95),
  }),
);
const validation = validateStepEntityValues(model, entities);
const relationships = validateIfcRelationships(entities);
if (validation.issues.length || validation.uncheckedAttributes.length || relationships.length) {
  throw new Error(JSON.stringify({ validation, relationships }));
}
const content = writeStepFile(model, entities, { fileName: "structural-connection-building.ifc",
  timestamp: "2026-12-11T00:00:00" });
const reread = readStepFile(content, model).entities;
const links = readIfcStructuralConnections(reread);
if (JSON.stringify(links.map((link) => [link.memberId, link.connectionId])) !== "[[93,95],[94,95]]") {
  throw new Error("Structural connection round-trip failed: " + JSON.stringify(links));
}
const report = resolveIfcProductMeshesReport(reread);
const triangles = report.meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0);
if (report.issues.length || report.meshes.length !== 10 || triangles !== 232) {
  throw new Error("Structural connection building failed: " + JSON.stringify(report));
}
const output = resolve(root, process.argv[2] ?? "fixtures/structural-connection-building.ifc");
await writeFile(output, content);
console.log(JSON.stringify({ output, records: entities.length, meshes: report.meshes.length,
  triangles, structuralConnectionIds: [96, 97] }, null, 2));
