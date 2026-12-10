import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { readStepFile } from "../packages/step-reader/dist/index.js";
import { validateIfcRelationships, validateStepEntityValues, writeStepFile } from "../packages/step-writer/dist/index.js";

const root = resolve(import.meta.dirname, "..");
const schema = await readFile(resolve(root, "references/ifc4/IFC4_ADD2_TC1.exp"), "utf8");
const model = compileSchema(parseSchema(schema));
const source = await readFile(resolve(root, "fixtures/material-profile-building.ifc"), "utf8");
const entities = readStepFile(source, model).entities;
const ref = (id) => ({ kind: "reference", id });
const list = (...ids) => ({ kind: "aggregate", values: ids.map(ref) });
const guid = (id) => ({ kind: "string", value: id.toString(36).padStart(22, "0") });
entities.push(
  { id: 91, type: "IfcRelAggregates", attributes: {
    GlobalId: guid(91), RelatingObject: ref(15), RelatedObjects: list(9),
  } },
  { id: 92, type: "IfcRelContainedInSpatialStructure", attributes: {
    GlobalId: guid(92), RelatingStructure: ref(13), RelatedElements: list(24),
  } },
  { id: 93, type: "IfcRelDefinesByType", attributes: {
    GlobalId: guid(93), RelatingType: ref(73), RelatedObjects: list(24),
  } },
);
if (validateStepEntityValues(model, entities).issues.length) throw new Error("Unexpected IFC4 value error");
const issues = validateIfcRelationships(entities);
if (issues.length !== 3) throw new Error("Expected three relationship diagnostics: " + JSON.stringify(issues));
const output = resolve(root, process.argv[2] ?? "generated/invalid-relationships-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, writeStepFile(model, entities, {
  fileName: "invalid-relationships-building.ifc", timestamp: "2026-12-11T00:00:00",
}));
console.log(JSON.stringify({ output, records: entities.length, issues }, null, 2));
