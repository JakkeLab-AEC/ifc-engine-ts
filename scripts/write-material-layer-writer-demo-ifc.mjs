import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { readStepFile } from "../packages/step-reader/dist/index.js";
import { validateStepEntityValues, writeStepFile } from "../packages/step-writer/dist/index.js";
import { createMaterialLayerSetEntities, readIfcProductMaterials } from "../packages/properties/dist/index.js";

const root = resolve(import.meta.dirname, "..");
const manifest = JSON.parse(await readFile(resolve(root, "references/manifest.json"), "utf8"));
const schema = await readFile(resolve(root, manifest.localPath), "utf8");
if (createHash("sha256").update(schema).digest("hex") !== manifest.sha256) throw new Error("Pinned schema hash mismatch");
const model = compileSchema(parseSchema(schema));
const source = await readFile(resolve(root, "fixtures/small-building.ifc"), "utf8");
const entities = readStepFile(source, model).entities;
const guid = (id) => id.toString(36).padStart(22, "0");
entities.push(...createMaterialLayerSetEntities({ baseId: 61, name: "External wall", targetIds: [29],
  relationGlobalId: guid(67), layers: [
    { materialName: "Brick", layerName: "Brick outer", thickness: 0.12 },
    { materialName: "Insulation", layerName: "Thermal layer", thickness: 0.08 },
  ] }));
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error("Invalid material layer Writer fixture: " + JSON.stringify(validation));
const content = writeStepFile(model, entities, { fileName: "material-layer-writer-building.ifc", timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/material-layer-writer-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const result = readIfcProductMaterials(readStepFile(content, model).entities, 29);
if (result.issues.length || result.assignments[0]?.parts.map(({ thickness }) => thickness).join("/") !== "0.12/0.08") {
  throw new Error("Material layer Writer→Reader readback failed: " + JSON.stringify(result.issues));
}
console.log(JSON.stringify({ output, records: entities.length, assignments: result.assignments }, null, 2));
