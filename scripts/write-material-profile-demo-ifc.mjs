import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { readStepFile } from "../packages/step-reader/dist/index.js";
import { validateStepEntityValues, writeStepFile } from "../packages/step-writer/dist/index.js";
import { createMaterialProfileSetEntities, readIfcProductMaterials } from "../packages/properties/dist/index.js";

const root = resolve(import.meta.dirname, "..");
const manifest = JSON.parse(await readFile(resolve(root, "references/manifest.json"), "utf8"));
const schema = await readFile(resolve(root, manifest.localPath), "utf8");
if (createHash("sha256").update(schema).digest("hex") !== manifest.sha256) throw new Error("Pinned schema hash mismatch");
const model = compileSchema(parseSchema(schema));
const source = await readFile(resolve(root, "fixtures/material-building.ifc"), "utf8");
const entities = readStepFile(source, model).entities;
const guid = (id) => id.toString(36).padStart(22, "0");
const real = (value) => ({ kind: "real", value });
entities.push({ id: 85, type: "IfcRectangleProfileDef", attributes: { ProfileType: { kind: "enum", value: "AREA" },
  XDim: real(0.3), YDim: real(0.4) } });
entities.push(...createMaterialProfileSetEntities({ baseId: 86, name: "Frame section", targetIds: [34],
  cardinalPoint: 5, relationGlobalId: guid(90), profiles: [
    { name: "Steel section", materialName: "Steel", profileId: 85 },
  ] }));
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error("Invalid material profile fixture: " + JSON.stringify(validation.issues));
const content = writeStepFile(model, entities, { fileName: "material-profile-building.ifc", timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/material-profile-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const roundTrip = readStepFile(content, model).entities;
const product = readIfcProductMaterials(roundTrip, 34);
if (product.issues.length || product.assignments[0]?.kind !== "profile-set-usage" ||
  product.assignments[0].parts[0]?.profileId !== 85) {
  throw new Error("Material profile readback failed");
}
console.log(JSON.stringify({ output, sha256: createHash("sha256").update(content).digest("hex"),
  records: entities.length, assignments: product.assignments.length, profiles: product.assignments[0].parts.length }, null, 2));
