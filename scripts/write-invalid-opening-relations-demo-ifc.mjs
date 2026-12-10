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
const guid = (id) => ({ kind: "string", value: id.toString(36).padStart(22, "0") });
const next = Math.max(...entities.map((entity) => entity.id)) + 1;
entities.push(
  { id: next, type: "IfcOpeningElement", attributes: { GlobalId: guid(next), Name: { kind: "string", value: "Test opening" } } },
  { id: next + 1, type: "IfcRelVoidsElement", attributes: { GlobalId: guid(next + 1), RelatingBuildingElement: ref(24), RelatedOpeningElement: ref(next) } },
  { id: next + 2, type: "IfcRelVoidsElement", attributes: { GlobalId: guid(next + 2), RelatingBuildingElement: ref(29), RelatedOpeningElement: ref(next) } },
  { id: next + 3, type: "IfcRelFillsElement", attributes: { GlobalId: guid(next + 3), RelatingOpeningElement: ref(next), RelatedBuildingElement: ref(34) } },
  { id: next + 4, type: "IfcRelFillsElement", attributes: { GlobalId: guid(next + 4), RelatingOpeningElement: ref(next), RelatedBuildingElement: ref(34) } },
);
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error("Unexpected IFC4 value issues: " + JSON.stringify(validation));
const issues = validateIfcRelationships(entities);
if (issues.map(({ code }) => code).join(",") !== "MULTIPLE_VOIDING,MULTIPLE_FILLING") {
  throw new Error("Expected opening relationship diagnostics: " + JSON.stringify(issues));
}
const output = resolve(root, process.argv[2] ?? "generated/invalid-opening-relations-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, writeStepFile(model, entities, {
  fileName: "invalid-opening-relations-building.ifc", timestamp: "2026-12-11T00:00:00",
}));
console.log(JSON.stringify({ output, records: entities.length, issues }, null, 2));
