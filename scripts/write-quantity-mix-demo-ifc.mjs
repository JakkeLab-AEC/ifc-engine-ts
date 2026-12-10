import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { readStepFile } from "../packages/step-reader/dist/index.js";
import { validateStepEntityValues, writeStepFile } from "../packages/step-writer/dist/index.js";
import { createPropertySetEntities, createElementQuantityEntities, readIfcProductProperties } from "../packages/properties/dist/index.js";

const root = resolve(import.meta.dirname, "..");
const manifest = JSON.parse(await readFile(resolve(root, "references/manifest.json"), "utf8"));
const schema = await readFile(resolve(root, manifest.localPath), "utf8");
if (createHash("sha256").update(schema).digest("hex") !== manifest.sha256) throw new Error("Pinned schema hash mismatch");
const model = compileSchema(parseSchema(schema));
const source = await readFile(resolve(root, "fixtures/small-building.ifc"), "utf8");
const entities = readStepFile(source, model).entities;
const guid = (id) => id.toString(36).padStart(22, "0");
entities.push(...createPropertySetEntities({
  baseId: 61, name: "Pset_TestSlab", targetIds: [24], setGlobalId: guid(64), relationGlobalId: guid(65),
  properties: [
    { name: "Material", value: { kind: "label", value: "Concrete" } },
    { name: "LoadBearing", value: { kind: "boolean", value: true } },
    { name: "ReferenceLength", value: { kind: "length", value: 8 } },
  ],
}), ...createElementQuantityEntities({
  baseId: 66, name: "BaseQuantities", targetIds: [24], setGlobalId: guid(72), relationGlobalId: guid(73),
  quantities: [
    { name: "Length", kind: "length", value: 8 },
    { name: "Area", kind: "area", value: 48 },
    { name: "Volume", kind: "volume", value: 12 },
    { name: "PanelCount", kind: "count", value: 4 },
    { name: "Mass", kind: "weight", value: 1250 },
    { name: "InstallTime", kind: "time", value: 7.5 },
  ],
}));
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error("Invalid quantity mix fixture");
const content = writeStepFile(model, entities, { fileName: "quantity-mix-building.ifc", timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/quantity-mix-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const readback = readIfcProductProperties(readStepFile(content, model).entities, 24);
if (readback.issues.length || readback.sets.length !== 2 || readback.sets[1].entries.length !== 6) {
  throw new Error("Quantity readback failed");
}
console.log(JSON.stringify({ output, sha256: createHash("sha256").update(content).digest("hex"),
  records: entities.length, propertySets: readback.sets.length,
  entries: readback.sets.reduce((sum, set) => sum + set.entries.length, 0) }, null, 2));
