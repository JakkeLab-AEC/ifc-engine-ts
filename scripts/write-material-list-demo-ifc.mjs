import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { readStepFile } from "../packages/step-reader/dist/index.js";
import { validateStepEntityValues, writeStepFile } from "../packages/step-writer/dist/index.js";
import { readIfcProductMaterials } from "../packages/properties/dist/index.js";

const root = resolve(import.meta.dirname, "..");
const manifest = JSON.parse(await readFile(resolve(root, "references/manifest.json"), "utf8"));
const schema = await readFile(resolve(root, manifest.localPath), "utf8");
if (createHash("sha256").update(schema).digest("hex") !== manifest.sha256) throw new Error("Pinned schema hash mismatch");
const model = compileSchema(parseSchema(schema));
const source = await readFile(resolve(root, "fixtures/small-building.ifc"), "utf8");
const entities = readStepFile(source, model).entities;
const str = (value) => ({ kind: "string", value });
const ref = (id) => ({ kind: "reference", id });
const aggregate = (values) => ({ kind: "aggregate", values });
const guid = (id) => id.toString(36).padStart(22, "0");
entities.push(
  { id: 61, type: "IfcMaterial", attributes: { Name: str("Concrete") } },
  { id: 62, type: "IfcMaterial", attributes: { Name: str("Steel") } },
  { id: 63, type: "IfcMaterialList", attributes: { Materials: aggregate([ref(61), ref(62)]) } },
  { id: 64, type: "IfcRelAssociatesMaterial", attributes: {
    GlobalId: str(guid(64)), RelatedObjects: aggregate([ref(24)]), RelatingMaterial: ref(63),
  } },
);
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error("Invalid material list fixture");
const content = writeStepFile(model, entities, { fileName: "material-list-building.ifc", timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/material-list-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const materials = readIfcProductMaterials(readStepFile(content, model).entities, 24);
if (materials.issues.length || materials.assignments[0]?.parts.length !== 2) throw new Error("Material list readback failed");
console.log(JSON.stringify({ output, sha256: createHash("sha256").update(content).digest("hex"),
  records: entities.length, materialNames: materials.assignments[0].parts.map((part) => part.name) }, null, 2));
