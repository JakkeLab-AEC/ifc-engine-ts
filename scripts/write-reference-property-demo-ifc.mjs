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
const list = (values) => ({ kind: "aggregate", values });
const entities = readStepFile(source, model).entities.map((entity) => entity.id === 64 ? {
  ...entity, attributes: { ...entity.attributes, HasProperties: list([61, 62, 63, 75, 76, 77].map(ref)) },
} : entity);
entities.push(
  { id: 71, type: "IfcMaterial", attributes: { Name: str("Concrete C30") } },
  { id: 72, type: "IfcClassification", attributes: { Name: str("Lab Classification") } },
  { id: 73, type: "IfcClassificationReference", attributes: { Identification: str("A-01"),
    Name: str("Structural slab"), ReferencedSource: ref(72) } },
  { id: 74, type: "IfcDocumentReference", attributes: { Identification: str("DOC-01"),
    Name: str("Inspection sheet"), Location: str("https://example.org/doc-01.pdf") } },
  { id: 75, type: "IfcPropertyReferenceValue", attributes: { Name: str("SpecificationMaterial"),
    UsageName: str("primary"), PropertyReference: ref(71) } },
  { id: 76, type: "IfcPropertyReferenceValue", attributes: { Name: str("ClassificationLink"),
    PropertyReference: ref(73) } },
  { id: 77, type: "IfcPropertyReferenceValue", attributes: { Name: str("InspectionDocument"),
    PropertyReference: ref(74) } },
);
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error("Invalid reference property fixture");
const content = writeStepFile(model, entities, { fileName: "reference-property-building.ifc", timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/reference-property-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const properties = readIfcProductProperties(readStepFile(content, model).entities, 24);
const references = properties.sets[0]?.entries.filter((entry) => entry.reference);
if (properties.issues.length || references?.length !== 3 || references[0].value !== "Concrete C30") {
  throw new Error("Reference property readback failed");
}
console.log(JSON.stringify({ output, sha256: createHash("sha256").update(content).digest("hex"),
  records: entities.length, references: references.map(({ name, value, reference }) => ({ name, value, reference })) }, null, 2));
