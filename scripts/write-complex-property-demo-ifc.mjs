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
const source = await readFile(resolve(root, "fixtures/small-building.ifc"), "utf8");
const entities = readStepFile(source, model).entities;
const str = (value) => ({ kind: "string", value });
const ref = (id) => ({ kind: "reference", id });
const list = (ids) => ({ kind: "aggregate", values: ids.map(ref) });
const label = (value) => ({ kind: "typed", type: "IfcLabel", value: str(value) });
const real = (value) => ({ kind: "typed", type: "IfcReal", value: { kind: "real", value } });
const guid = (id) => id.toString(36).padStart(22, "0");
entities.push(
  { id: 61, type: "IfcPropertySingleValue", attributes: { Name: str("Manufacturer"), NominalValue: label("JakkeLab") } },
  { id: 62, type: "IfcPropertySingleValue", attributes: { Name: str("Model"), NominalValue: label("SL-01") } },
  { id: 63, type: "IfcComplexProperty", attributes: { Name: str("Identity"), UsageName: str("catalog"), HasProperties: list([61, 62]) } },
  { id: 64, type: "IfcPropertySingleValue", attributes: { Name: str("DesignLoad"), NominalValue: real(5.5) } },
  { id: 65, type: "IfcComplexProperty", attributes: { Name: str("Specification"), UsageName: str("slab"), HasProperties: list([63, 64]) } },
  { id: 66, type: "IfcPropertySet", attributes: { GlobalId: str(guid(66)), Name: str("Pset_NestedSpecification"), HasProperties: list([65]) } },
  { id: 67, type: "IfcRelDefinesByProperties", attributes: { GlobalId: str(guid(67)), RelatedObjects: list([24]), RelatingPropertyDefinition: ref(66) } },
);
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error("Invalid complex property fixture: " + JSON.stringify(validation));
const content = writeStepFile(model, entities, { fileName: "complex-property-building.ifc", timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/complex-property-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const result = readIfcProductProperties(readStepFile(content, model).entities, 24);
if (result.issues.length || result.sets[0]?.entries[0]?.children?.[0]?.children?.length !== 2) {
  throw new Error("Complex property readback failed: " + JSON.stringify(result.issues));
}
console.log(JSON.stringify({ output, records: entities.length, entry: result.sets[0].entries[0] }, null, 2));
