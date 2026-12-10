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
entities.push(...createPropertySetEntities({
  baseId: 61, name: "Pset_OperatingLimits", targetIds: [24], setGlobalId: guid(64), relationGlobalId: guid(65),
  properties: [
    { name: "OperatingTemperature", value: { kind: "bounded",
      lower: { kind: "real", value: 18 }, upper: { kind: "real", value: 26 }, setPoint: { kind: "real", value: 22 } } },
    { name: "AllowedDeflection", value: { kind: "bounded",
      lower: { kind: "length", value: 0 }, upper: { kind: "length", value: 0.02 } } },
  ],
}));
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error("Invalid bounded property fixture");
const content = writeStepFile(model, entities, { fileName: "bounded-property-building.ifc", timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/bounded-property-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const readback = readIfcProductProperties(readStepFile(content, model).entities, 24);
if (readback.issues.length || readback.sets.length !== 1 || readback.sets[0].entries.length !== 2) {
  throw new Error("Bounded property readback failed");
}
console.log(JSON.stringify({ output, sha256: createHash("sha256").update(content).digest("hex"),
  records: entities.length, properties: readback.sets[0].entries.length }, null, 2));
