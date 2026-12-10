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
const source = await readFile(resolve(root, "fixtures/typed-properties-building.ifc"), "utf8");
const entities = readStepFile(source, model).entities;
const guid = (id) => id.toString(36).padStart(22, "0");
const str = (value) => ({ kind: "string", value });
const ref = (id) => ({ kind: "reference", id });
const real = (value) => ({ kind: "real", value });
const aggregate = (values) => ({ kind: "aggregate", values });
const materialRelation = (id, target, material) => ({ id, type: "IfcRelAssociatesMaterial", attributes: {
  GlobalId: str(guid(id)), RelatedObjects: aggregate([ref(target)]), RelatingMaterial: ref(material),
} });
entities.push(
  { id: 75, type: "IfcMaterial", attributes: { Name: str("Concrete") } },
  materialRelation(76, 24, 75),
  { id: 77, type: "IfcMaterial", attributes: { Name: str("Brick") } },
  { id: 78, type: "IfcMaterialLayer", attributes: { Material: ref(77), LayerThickness: real(0.12), Name: str("Brick outer") } },
  { id: 79, type: "IfcMaterial", attributes: { Name: str("Insulation") } },
  { id: 80, type: "IfcMaterialLayer", attributes: { Material: ref(79), LayerThickness: real(0.08), Name: str("Thermal layer") } },
  { id: 81, type: "IfcMaterialLayerSet", attributes: { MaterialLayers: aggregate([ref(78), ref(80)]), LayerSetName: str("External wall") } },
  { id: 82, type: "IfcMaterialLayerSetUsage", attributes: { ForLayerSet: ref(81),
    LayerSetDirection: { kind: "enum", value: "AXIS2" }, DirectionSense: { kind: "enum", value: "POSITIVE" },
    OffsetFromReferenceLine: real(0) } },
  materialRelation(83, 29, 82),
  materialRelation(84, 73, 75),
);
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error("Invalid material fixture: " + JSON.stringify(validation.issues));
const content = writeStepFile(model, entities, { fileName: "material-building.ifc", timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/material-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const roundTrip = readStepFile(content, model).entities;
const slab = readIfcProductMaterials(roundTrip, 24);
const wall = readIfcProductMaterials(roundTrip, 29);
if (slab.issues.length || wall.issues.length || slab.assignments.length !== 2 || wall.assignments.length !== 1) {
  throw new Error("Material readback failed");
}
console.log(JSON.stringify({ output, sha256: createHash("sha256").update(content).digest("hex"),
  records: entities.length, slabAssignments: slab.assignments.length, wallLayers: wall.assignments[0].parts.length }, null, 2));
