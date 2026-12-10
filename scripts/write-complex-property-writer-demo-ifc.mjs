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
const guid = (id) => id.toString(36).padStart(22, "0");
entities.push(...createPropertySetEntities({ baseId: 61, name: "Pset_NestedWriter", targetIds: [24],
  setGlobalId: guid(66), relationGlobalId: guid(67), properties: [
    { name: "Specification", value: { kind: "complex", usageName: "slab", properties: [
      { name: "Identity", value: { kind: "complex", usageName: "catalog", properties: [
        { name: "Manufacturer", value: { kind: "label", value: "JakkeLab" } },
        { name: "Model", value: { kind: "label", value: "SL-01" } },
      ] } },
      { name: "DesignLoad", value: { kind: "real", value: 5.5 } },
    ] } },
  ] }));
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error("Invalid complex Writer fixture: " + JSON.stringify(validation));
const content = writeStepFile(model, entities, { fileName: "complex-property-writer-building.ifc", timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/complex-property-writer-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const result = readIfcProductProperties(readStepFile(content, model).entities, 24);
if (result.issues.length || result.sets[0]?.entries[0]?.children?.[0]?.children?.length !== 2) {
  throw new Error("Complex property Writer→Reader readback failed: " + JSON.stringify(result.issues));
}
console.log(JSON.stringify({ output, records: entities.length, entry: result.sets[0].entries[0] }, null, 2));
