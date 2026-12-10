import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { readStepFile } from "../packages/step-reader/dist/index.js";
import { validateStepEntityValues, writeStepFile } from "../packages/step-writer/dist/index.js";
import { readIfcProductProperties } from "../packages/properties/dist/index.js";

const root = resolve(import.meta.dirname, "..");
const manifest = JSON.parse(await readFile(resolve(root, "references/manifest.json"), "utf8"));
const schema = await readFile(resolve(root, manifest.localPath), "utf8");
if (createHash("sha256").update(schema).digest("hex") !== manifest.sha256) throw new Error("Pinned schema hash mismatch");
const model = compileSchema(parseSchema(schema));
const source = await readFile(resolve(root, "fixtures/building-properties.ifc"), "utf8");
const entities = readStepFile(source, model).entities;
const guid = (id) => id.toString(36).padStart(22, "0");
const str = (value) => ({ kind: "string", value });
const ref = (id) => ({ kind: "reference", id });
const aggregate = (values) => ({ kind: "aggregate", values });
entities.push(
  { id: 71, type: "IfcPropertySingleValue", attributes: {
    Name: str("FireRating"), NominalValue: { kind: "typed", type: "IfcLabel", value: str("120min") },
  } },
  { id: 72, type: "IfcPropertySet", attributes: {
    GlobalId: str(guid(72)), Name: str("Pset_TypeFire"), HasProperties: aggregate([ref(71)]),
  } },
  { id: 73, type: "IfcBuildingElementProxyType", attributes: {
    GlobalId: str(guid(73)), Name: str("Slab type"), HasPropertySets: aggregate([ref(72)]),
    PredefinedType: { kind: "enum", value: "NOTDEFINED" },
  } },
  { id: 74, type: "IfcRelDefinesByType", attributes: {
    GlobalId: str(guid(74)), RelatedObjects: aggregate([ref(24)]), RelatingType: ref(73),
  } },
);
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error("Invalid typed property fixture: " + JSON.stringify(validation.issues));
const content = writeStepFile(model, entities, { fileName: "typed-properties-building.ifc", timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/typed-properties-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const readback = readIfcProductProperties(readStepFile(content, model).entities, 24);
if (readback.issues.length || readback.sets.length !== 3 || readback.sets[2].source !== "type") {
  throw new Error("Typed property readback failed");
}
console.log(JSON.stringify({ output, sha256: createHash("sha256").update(content).digest("hex"),
  records: entities.length, propertySets: readback.sets.length,
  entries: readback.sets.reduce((sum, set) => sum + set.entries.length, 0) }, null, 2));
