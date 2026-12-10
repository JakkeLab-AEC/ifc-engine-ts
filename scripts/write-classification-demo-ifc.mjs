import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { readStepFile } from "../packages/step-reader/dist/index.js";
import { validateStepEntityValues, writeStepFile } from "../packages/step-writer/dist/index.js";
import { readIfcProductClassifications } from "../packages/properties/dist/index.js";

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
  { id: 61, type: "IfcClassification", attributes: { Name: str("Lab Classification"),
    Source: str("JakkeLab test"), Edition: str("1"), Location: str("https://example.org/classification") } },
  { id: 62, type: "IfcClassificationReference", attributes: { Identification: str("A"),
    Name: str("Building elements"), ReferencedSource: ref(61) } },
  { id: 63, type: "IfcClassificationReference", attributes: { Identification: str("A-01"),
    Name: str("Floor slab"), Description: str("Synthetic classification example"), ReferencedSource: ref(62) } },
  { id: 64, type: "IfcRelAssociatesClassification", attributes: {
    GlobalId: str(guid(64)), RelatedObjects: aggregate([ref(24)]), RelatingClassification: ref(63),
  } },
  { id: 65, type: "IfcBuildingElementProxyType", attributes: {
    GlobalId: str(guid(65)), Name: str("Slab type"), PredefinedType: { kind: "enum", value: "NOTDEFINED" },
  } },
  { id: 66, type: "IfcRelDefinesByType", attributes: {
    GlobalId: str(guid(66)), RelatedObjects: aggregate([ref(24)]), RelatingType: ref(65),
  } },
  { id: 67, type: "IfcClassificationReference", attributes: { Identification: str("B-02"),
    Name: str("Typed construction"), ReferencedSource: ref(61) } },
  { id: 68, type: "IfcRelAssociatesClassification", attributes: {
    GlobalId: str(guid(68)), RelatedObjects: aggregate([ref(65)]), RelatingClassification: ref(67),
  } },
);
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error("Invalid classification fixture");
const content = writeStepFile(model, entities, { fileName: "classification-building.ifc", timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/classification-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const classifications = readIfcProductClassifications(readStepFile(content, model).entities, 24);
if (classifications.issues.length || classifications.assignments.length !== 2 ||
  classifications.assignments[0].codePath.join("/") !== "A/A-01" ||
  classifications.assignments[1].source !== "type") throw new Error("Classification readback failed");
console.log(JSON.stringify({ output, sha256: createHash("sha256").update(content).digest("hex"),
  records: entities.length, assignments: classifications.assignments }, null, 2));
