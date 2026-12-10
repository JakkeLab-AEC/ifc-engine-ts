import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { readStepFile } from "../packages/step-reader/dist/index.js";
import { validateStepEntityValues, writeStepFile } from "../packages/step-writer/dist/index.js";
import { createPropertySetEntities, readIfcProductProperties } from "../packages/properties/dist/index.js";

const root = resolve(import.meta.dirname, "..");
const manifest = JSON.parse(await readFile(resolve(root, "references/manifest.json"), "utf8"));
const schema = await readFile(resolve(root, manifest.localPath), "utf8");
if (createHash("sha256").update(schema).digest("hex") !== manifest.sha256) throw new Error("Pinned schema hash mismatch");
const model = compileSchema(parseSchema(schema));
const source = await readFile(resolve(root, "fixtures/small-building.ifc"), "utf8");
const entities = readStepFile(source, model).entities;
const str = (value) => ({ kind: "string", value });
const ref = (id) => ({ kind: "reference", id });
const guid = (id) => id.toString(36).padStart(22, "0");
entities.push(
  { id: 61, type: "IfcMaterial", attributes: { Name: str("Concrete C30") } },
  { id: 62, type: "IfcClassification", attributes: { Name: str("Lab Classification") } },
  { id: 63, type: "IfcClassificationReference", attributes: { Identification: str("A-01"),
    Name: str("Structural slab"), ReferencedSource: ref(62) } },
  { id: 64, type: "IfcDocumentReference", attributes: { Identification: str("DOC-01"),
    Name: str("Inspection sheet"), Location: str("https://example.org/doc-01.pdf") } },
  ...createPropertySetEntities({ baseId: 65, name: "Pset_ReferenceLinks", targetIds: [24],
    setGlobalId: guid(68), relationGlobalId: guid(69), properties: [
      { name: "SpecificationMaterial", value: { kind: "reference", targetId: 61, usageName: "primary" } },
      { name: "ClassificationLink", value: { kind: "reference", targetId: 63 } },
      { name: "InspectionDocument", value: { kind: "reference", targetId: 64 } },
    ] }),
);
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error("Invalid reference property writer fixture");
const content = writeStepFile(model, entities, { fileName: "reference-property-writer-building.ifc",
  timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/reference-property-writer-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const result = readIfcProductProperties(readStepFile(content, model).entities, 24);
if (result.issues.length || result.sets[0]?.entries.filter((entry) => entry.reference).length !== 3) {
  throw new Error("Reference property Writer→Reader readback failed");
}
console.log(JSON.stringify({ output, sha256: createHash("sha256").update(content).digest("hex"),
  records: entities.length, references: result.sets[0].entries.map(({ value, reference }) => ({ value, reference })) }, null, 2));
