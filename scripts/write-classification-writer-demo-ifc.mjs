import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { readStepFile } from "../packages/step-reader/dist/index.js";
import { validateStepEntityValues, writeStepFile } from "../packages/step-writer/dist/index.js";
import { createClassificationEntities, readIfcProductClassifications } from "../packages/properties/dist/index.js";

const root = resolve(import.meta.dirname, "..");
const manifest = JSON.parse(await readFile(resolve(root, "references/manifest.json"), "utf8"));
const schema = await readFile(resolve(root, manifest.localPath), "utf8");
if (createHash("sha256").update(schema).digest("hex") !== manifest.sha256) throw new Error("Pinned schema hash mismatch");
const model = compileSchema(parseSchema(schema));
const source = await readFile(resolve(root, "fixtures/small-building.ifc"), "utf8");
const entities = readStepFile(source, model).entities;
const guid = (id) => id.toString(36).padStart(22, "0");
entities.push(...createClassificationEntities({ baseId: 61, systemName: "Lab Classification",
  source: "JakkeLab test", edition: "1", location: "https://example.org/classification",
  codePath: [
    { code: "A", name: "Building elements" },
    { code: "A-01", name: "Floor slab", description: "Synthetic classification example" },
  ], targetIds: [24], relationGlobalId: guid(64) }));
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error("Invalid classification Writer fixture: " + JSON.stringify(validation));
const content = writeStepFile(model, entities, { fileName: "classification-writer-building.ifc", timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/classification-writer-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const result = readIfcProductClassifications(readStepFile(content, model).entities, 24);
if (result.issues.length || result.assignments[0]?.codePath.join("/") !== "A/A-01") {
  throw new Error("Classification Writer→Reader readback failed: " + JSON.stringify(result.issues));
}
console.log(JSON.stringify({ output, records: entities.length, assignments: result.assignments }, null, 2));
