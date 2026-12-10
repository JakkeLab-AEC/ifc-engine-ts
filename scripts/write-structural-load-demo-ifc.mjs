import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { readIfcStructuralActivities, readStepFile } from "../packages/step-reader/dist/index.js";
import { validateStepEntityValues, validateIfcRelationships, writeStepFile } from "../packages/step-writer/dist/index.js";
import { resolveIfcProductMeshesReport } from "../packages/geometry/dist/index.js";

const root = resolve(import.meta.dirname, "..");
const schema = await readFile(resolve(root, "references/ifc4/IFC4_ADD2_TC1.exp"), "utf8");
const model = compileSchema(parseSchema(schema));
const source = await readFile(resolve(root, "fixtures/structural-connection-building.ifc"), "utf8");
const entities = readStepFile(source, model).entities;
const ref = (id) => ({ kind: "reference", id });
const str = (value) => ({ kind: "string", value });
entities.push(
  { id: 98, type: "IfcStructuralLoadSingleForce", attributes: {
    Name: str("Roof point load"), ForceZ: { kind: "real", value: -12000 },
  } },
  { id: 99, type: "IfcStructuralPointAction", attributes: {
    GlobalId: str("000000000000000000002r"), Name: str("Roof point action"),
    AppliedLoad: ref(98), GlobalOrLocal: { kind: "enum", value: "GLOBAL_COORDS" },
  } },
  { id: 100, type: "IfcRelConnectsStructuralActivity", attributes: {
    GlobalId: str("000000000000000000002s"), Name: str("Point load at joint"),
    RelatingElement: ref(95), RelatedStructuralActivity: ref(99),
  } },
);
const validation = validateStepEntityValues(model, entities);
const relationships = validateIfcRelationships(entities);
if (validation.issues.length || validation.uncheckedAttributes.length || relationships.length) {
  throw new Error(JSON.stringify({ validation, relationships }));
}
const content = writeStepFile(model, entities, { fileName: "structural-load-building.ifc",
  timestamp: "2026-12-11T00:00:00" });
const reread = readStepFile(content, model).entities;
const links = readIfcStructuralActivities(reread);
if (JSON.stringify(links) !== JSON.stringify([{ relationId: 100, elementId: 95, activityId: 99,
  loadId: 98, loadType: "IfcStructuralLoadSingleForce", loadComponents: [{ name: "ForceZ", value: -12000 }] }])) {
  throw new Error("Structural load round-trip failed: " + JSON.stringify(links));
}
const report = resolveIfcProductMeshesReport(reread);
const triangles = report.meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0);
if (report.issues.length || report.meshes.length !== 10 || triangles !== 232) {
  throw new Error("Structural load building failed: " + JSON.stringify(report));
}
const output = resolve(root, process.argv[2] ?? "fixtures/structural-load-building.ifc");
await writeFile(output, content);
console.log(JSON.stringify({ output, records: entities.length, meshes: report.meshes.length,
  triangles, structuralActivityRelationId: 100 }, null, 2));
