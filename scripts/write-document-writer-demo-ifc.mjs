import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { readStepFile } from "../packages/step-reader/dist/index.js";
import { validateStepEntityValues, writeStepFile } from "../packages/step-writer/dist/index.js";
import { createDocumentEntities, readIfcProductDocuments } from "../packages/properties/dist/index.js";

const root = resolve(import.meta.dirname, "..");
const manifest = JSON.parse(await readFile(resolve(root, "references/manifest.json"), "utf8"));
const schema = await readFile(resolve(root, manifest.localPath), "utf8");
if (createHash("sha256").update(schema).digest("hex") !== manifest.sha256) throw new Error("Pinned schema hash mismatch");
const model = compileSchema(parseSchema(schema));
const source = await readFile(resolve(root, "fixtures/small-building.ifc"), "utf8");
const entities = readStepFile(source, model).entities;
const guid = (id) => id.toString(36).padStart(22, "0");
entities.push(...createDocumentEntities({ baseId: 61, identification: "SPEC-001", name: "Slab specification",
  description: "Synthetic document example", location: "https://example.org/spec-001.pdf", revision: "B",
  status: "FINAL", targetIds: [24], relationGlobalId: guid(63) }));
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error("Invalid document Writer fixture: " + JSON.stringify(validation));
const content = writeStepFile(model, entities, { fileName: "document-writer-building.ifc", timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/document-writer-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const result = readIfcProductDocuments(readStepFile(content, model).entities, 24);
if (result.issues.length || result.assignments[0]?.identification !== "SPEC-001" || result.assignments[0]?.revision !== "B") {
  throw new Error("Document Writer→Reader readback failed: " + JSON.stringify(result.issues));
}
console.log(JSON.stringify({ output, records: entities.length, assignments: result.assignments }, null, 2));
