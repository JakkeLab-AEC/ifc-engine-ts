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
const source = await readFile(resolve(root, "fixtures/material-building.ifc"), "utf8");
const entities = readStepFile(source, model).entities;
const guid = (id) => id.toString(36).padStart(22, "0");
const str = (value) => ({ kind: "string", value });
const ref = (id) => ({ kind: "reference", id });
const real = (value) => ({ kind: "real", value });
const aggregate = (values) => ({ kind: "aggregate", values });
entities.push(
  { id: 85, type: "IfcRectangleProfileDef", attributes: { ProfileType: { kind: "enum", value: "AREA" },
    XDim: real(0.3), YDim: real(0.4) } },
  { id: 86, type: "IfcMaterial", attributes: { Name: str("Steel") } },
  { id: 87, type: "IfcMaterialProfile", attributes: { Name: str("Steel section"), Material: ref(86), Profile: ref(85) } },
  { id: 88, type: "IfcMaterialProfileSet", attributes: { Name: str("Frame section"), MaterialProfiles: aggregate([ref(87)]) } },
  { id: 89, type: "IfcMaterialProfileSetUsage", attributes: { ForProfileSet: ref(88), CardinalPoint: { kind: "integer", value: 5 } } },
  { id: 90, type: "IfcRelAssociatesMaterial", attributes: { GlobalId: str(guid(90)),
    RelatedObjects: aggregate([ref(34)]), RelatingMaterial: ref(89) } },
);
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
