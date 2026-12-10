import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { readStepFile } from "../packages/step-reader/dist/index.js";
import { validateStepEntityValues, writeStepFile } from "../packages/step-writer/dist/index.js";
import { createMaterialConstituentSetEntities, readIfcProductMaterials } from "../packages/properties/dist/index.js";

const root = resolve(import.meta.dirname, "..");
const manifest = JSON.parse(await readFile(resolve(root, "references/manifest.json"), "utf8"));
const schema = await readFile(resolve(root, manifest.localPath), "utf8");
if (createHash("sha256").update(schema).digest("hex") !== manifest.sha256) throw new Error("Pinned schema hash mismatch");
const model = compileSchema(parseSchema(schema));
const source = await readFile(resolve(root, "fixtures/material-profile-building.ifc"), "utf8");
const entities = readStepFile(source, model).entities;
const guid = (id) => id.toString(36).padStart(22, "0");
entities.push(...createMaterialConstituentSetEntities({ baseId: 91, name: "Window assembly", targetIds: [39],
  relationGlobalId: guid(96), constituents: [
    { name: "Frame", materialName: "Aluminium", fraction: 0.3 },
    { name: "Glazing", materialName: "Glass", fraction: 0.7 },
  ] }));
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error("Invalid material constituent fixture: " + JSON.stringify(validation.issues));
const content = writeStepFile(model, entities, { fileName: "material-constituent-building.ifc", timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/material-constituent-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const roundTrip = readStepFile(content, model).entities;
const product = readIfcProductMaterials(roundTrip, 39);
if (product.issues.length || product.assignments[0]?.kind !== "constituent-set" ||
  product.assignments[0].parts.length !== 2) {
  throw new Error("Material constituent readback failed");
}
console.log(JSON.stringify({ output, sha256: createHash("sha256").update(content).digest("hex"),
  records: entities.length, assignments: product.assignments.length, constituents: product.assignments[0].parts.length }, null, 2));
