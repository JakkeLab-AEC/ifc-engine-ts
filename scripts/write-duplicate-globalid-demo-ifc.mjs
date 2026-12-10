import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { readStepFile } from "../packages/step-reader/dist/index.js";
import { validateStepEntityValues, writeStepFile } from "../packages/step-writer/dist/index.js";

const root = resolve(import.meta.dirname, "..");
const schema = await readFile(resolve(root, "references/ifc4/IFC4_ADD2_TC1.exp"), "utf8");
const model = compileSchema(parseSchema(schema));
const source = await readFile(resolve(root, "fixtures/small-building.ifc"), "utf8");
const entities = readStepFile(source, model).entities;
const first = entities.find((entity) => entity.id === 24);
const second = entities.find((entity) => entity.id === 29);
if (!first || !second) throw new Error("Expected building products are missing");
second.attributes.GlobalId = first.attributes.GlobalId;
const issues = validateStepEntityValues(model, entities).issues;
if (issues.length !== 1 || issues[0].code !== "DUPLICATE_GLOBAL_ID") {
  throw new Error("Expected one duplicate GlobalId diagnostic: " + JSON.stringify(issues));
}
const output = resolve(root, process.argv[2] ?? "generated/duplicate-globalid-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, writeStepFile(model, entities, {
  fileName: "duplicate-globalid-building.ifc", timestamp: "2026-12-11T00:00:00",
}));
console.log(JSON.stringify({ output, records: entities.length, issues }, null, 2));
