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
  baseId: 61, name: "Pset_LoadCurve", targetIds: [24], setGlobalId: guid(62), relationGlobalId: guid(63),
  properties: [{ name: "LoadCurve", value: { kind: "table",
    definingValues: [0, 1, 2].map((value) => ({ kind: "real", value })),
    definedValues: [0, 10, 20].map((value) => ({ kind: "real", value })),
    expression: "y = 10x", curveInterpolation: "LINEAR",
  } }],
}));
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error("Invalid table property fixture");
const content = writeStepFile(model, entities, { fileName: "table-property-building.ifc", timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/table-property-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const readback = readIfcProductProperties(readStepFile(content, model).entities, 24);
if (readback.issues.length || readback.sets.length !== 1 || readback.sets[0].entries.length !== 1 ||
  readback.sets[0].entries[0].table?.rows.length !== 3) throw new Error("Table property readback failed");
console.log(JSON.stringify({ output, sha256: createHash("sha256").update(content).digest("hex"),
  records: entities.length, rows: readback.sets[0].entries[0].table.rows.length }, null, 2));
