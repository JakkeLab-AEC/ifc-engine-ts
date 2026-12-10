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
const ref = (id) => ({ kind: "reference", id });
const str = (value) => ({ kind: "string", value });
const aggregate = (values) => ({ kind: "aggregate", values });
const label = (value) => ({ kind: "typed", type: "IfcLabel", value: str(value) });
const entities = readStepFile(source, model).entities.map((item) => item.id === 64 ? {
  ...item, attributes: { ...item.attributes, HasProperties: aggregate([ref(61), ref(62), ref(63), ref(71), ref(73)]) },
} : item);
entities.push(
  { id: 71, type: "IfcPropertyListValue", attributes: {
    Name: str("FireCompartments"), ListValues: aggregate([label("A"), label("B")]),
  } },
  { id: 72, type: "IfcPropertyEnumeration", attributes: {
    Name: str("DesignStatusOptions"), EnumerationValues: aggregate([label("Proposed"), label("Approved")]),
  } },
  { id: 73, type: "IfcPropertyEnumeratedValue", attributes: {
    Name: str("DesignStatus"), EnumerationValues: aggregate([label("Approved")]), EnumerationReference: ref(72),
  } },
);
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error("Invalid property values fixture");
const content = writeStepFile(model, entities, { fileName: "property-values-building.ifc", timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/property-values-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const readback = readIfcProductProperties(readStepFile(content, model).entities, 24);
if (readback.issues.length || readback.sets.length !== 2 || readback.sets[0].entries.length !== 5) {
  throw new Error("Property readback failed");
}
console.log(JSON.stringify({ output, sha256: createHash("sha256").update(content).digest("hex"),
  records: entities.length, propertySets: readback.sets.length,
  entries: readback.sets.reduce((sum, set) => sum + set.entries.length, 0) }, null, 2));
