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
const source = await readFile(resolve(root, "fixtures/element-connection-building.ifc"), "utf8");
const entities = readStepFile(source, model).entities;
const ref = (id) => ({ kind: "reference", id });
const list = (values) => ({ kind: "aggregate", values });
const integer = (value) => ({ kind: "integer", value });
const en = (value) => ({ kind: "enum", value });
entities.push({ id: 85, type: "IfcRelConnectsPathElements", attributes: {
  GlobalId: { kind: "string", value: "0000000000000000000025" },
  Name: { kind: "string", value: "Back to left wall junction" },
  RelatingElement: ref(29), RelatedElement: ref(34),
  RelatingPriorities: list([integer(50)]), RelatedPriorities: list([integer(40)]),
  RelatingConnectionType: en("ATEND"), RelatedConnectionType: en("ATSTART"),
} });
const validation = validateStepEntityValues(model, entities);
const relationships = validateIfcRelationships(entities);
if (validation.issues.length || validation.uncheckedAttributes.length || relationships.length) {
  throw new Error(JSON.stringify({ validation, relationships }));
}
const content = writeStepFile(model, entities, { fileName: "path-connection-building.ifc",
  timestamp: "2026-12-11T00:00:00" });
const report = resolveIfcProductMeshesReport(readStepFile(content, model).entities);
const triangles = report.meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0);
if (report.issues.length || report.meshes.length !== 10 || triangles !== 232) {
  throw new Error("Path connection building failed: " + JSON.stringify(report));
}
const output = resolve(root, process.argv[2] ?? "fixtures/path-connection-building.ifc");
await writeFile(output, content);
console.log(JSON.stringify({ output, records: entities.length, meshes: report.meshes.length,
  triangles, connectionId: 85 }, null, 2));
