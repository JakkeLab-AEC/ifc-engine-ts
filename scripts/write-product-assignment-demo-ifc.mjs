import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { readStepFile } from "../packages/step-reader/dist/index.js";
import { validateStepEntityValues, writeStepFile } from "../packages/step-writer/dist/index.js";
import { resolveIfcProductMeshesReport } from "../packages/geometry/dist/index.js";

const root = resolve(import.meta.dirname, "..");
const schema = await readFile(resolve(root, "references/ifc4/IFC4_ADD2_TC1.exp"), "utf8");
const model = compileSchema(parseSchema(schema));
const source = await readFile(resolve(root, "fixtures/round-tapered-column-building.ifc"), "utf8");
const entities = readStepFile(source, model).entities;
const ref = (id) => ({ kind: "reference", id });
entities.push({ id: 83, type: "IfcRelAssignsToProduct", attributes: {
  GlobalId: { kind: "string", value: "0000000000000000000023" },
  Name: { kind: "string", value: "Entrance column components" },
  RelatedObjects: { kind: "aggregate", values: [ref(73), ref(24)] },
  RelatingProduct: ref(82),
} });
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error(JSON.stringify(validation));
const content = writeStepFile(model, entities, { fileName: "product-assignment-building.ifc",
  timestamp: "2026-12-11T00:00:00" });
const report = resolveIfcProductMeshesReport(readStepFile(content, model).entities);
const triangles = report.meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0);
if (report.issues.length || report.meshes.length !== 10 || triangles !== 232) {
  throw new Error("Product assignment building failed: " + JSON.stringify(report));
}
const output = resolve(root, process.argv[2] ?? "fixtures/product-assignment-building.ifc");
await writeFile(output, content);
console.log(JSON.stringify({ output, records: entities.length, meshes: report.meshes.length,
  triangles, assignmentId: 83 }, null, 2));
