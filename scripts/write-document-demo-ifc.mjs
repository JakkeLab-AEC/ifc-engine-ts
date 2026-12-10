import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { readStepFile } from "../packages/step-reader/dist/index.js";
import { validateStepEntityValues, writeStepFile } from "../packages/step-writer/dist/index.js";
import { readIfcProductDocuments } from "../packages/properties/dist/index.js";

const root = resolve(import.meta.dirname, "..");
const manifest = JSON.parse(await readFile(resolve(root, "references/manifest.json"), "utf8"));
const schema = await readFile(resolve(root, manifest.localPath), "utf8");
if (createHash("sha256").update(schema).digest("hex") !== manifest.sha256) throw new Error("Pinned schema hash mismatch");
const model = compileSchema(parseSchema(schema));
const source = await readFile(resolve(root, "fixtures/small-building.ifc"), "utf8");
const entities = readStepFile(source, model).entities;
const str = (value) => ({ kind: "string", value });
const ref = (id) => ({ kind: "reference", id });
const aggregate = (values) => ({ kind: "aggregate", values });
const guid = (id) => id.toString(36).padStart(22, "0");
entities.push(
  { id: 61, type: "IfcDocumentInformation", attributes: { Identification: str("SPEC-001"),
    Name: str("Slab specification"), Description: str("Synthetic document example"),
    Revision: str("B"), Status: { kind: "enum", value: "FINAL" } } },
  { id: 62, type: "IfcDocumentReference", attributes: {
    Identification: str("SPEC-001"), Location: str("https://example.org/spec-001.pdf"), ReferencedDocument: ref(61),
  } },
  { id: 63, type: "IfcRelAssociatesDocument", attributes: {
    GlobalId: str(guid(63)), RelatedObjects: aggregate([ref(24)]), RelatingDocument: ref(62),
  } },
  { id: 64, type: "IfcBuildingElementProxyType", attributes: {
    GlobalId: str(guid(64)), Name: str("Slab type"), PredefinedType: { kind: "enum", value: "NOTDEFINED" },
  } },
  { id: 65, type: "IfcRelDefinesByType", attributes: {
    GlobalId: str(guid(65)), RelatedObjects: aggregate([ref(24)]), RelatingType: ref(64),
  } },
  { id: 66, type: "IfcDocumentInformation", attributes: { Identification: str("QA-002"),
    Name: str("Quality checklist"), Revision: str("1"), Status: { kind: "enum", value: "DRAFT" } } },
  { id: 67, type: "IfcRelAssociatesDocument", attributes: {
    GlobalId: str(guid(67)), RelatedObjects: aggregate([ref(64)]), RelatingDocument: ref(66),
  } },
);
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error("Invalid document fixture");
const content = writeStepFile(model, entities, { fileName: "document-building.ifc", timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/document-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const documents = readIfcProductDocuments(readStepFile(content, model).entities, 24);
if (documents.issues.length || documents.assignments.length !== 2 ||
  documents.assignments[0].identification !== "SPEC-001" || documents.assignments[1].source !== "type") {
  throw new Error("Document readback failed");
}
console.log(JSON.stringify({ output, sha256: createHash("sha256").update(content).digest("hex"),
  records: entities.length, assignments: documents.assignments }, null, 2));
