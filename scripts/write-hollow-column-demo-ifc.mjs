import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { readStepFile } from "../packages/step-reader/dist/index.js";
import { validateStepEntityValues, writeStepFile } from "../packages/step-writer/dist/index.js";
import { resolveIfcProductMeshes } from "../packages/geometry/dist/index.js";

const root = resolve(import.meta.dirname, "..");
const manifest = JSON.parse(await readFile(resolve(root, "references/manifest.json"), "utf8"));
const schema = await readFile(resolve(root, manifest.localPath), "utf8");
if (createHash("sha256").update(schema).digest("hex") !== manifest.sha256) throw new Error("Pinned schema hash mismatch");
const model = compileSchema(parseSchema(schema));
const source = await readFile(resolve(root, "fixtures/round-column-building.ifc"), "utf8");
const ref = (id) => ({ kind: "reference", id });
const real = (value) => ({ kind: "real", value });
const aggregate = (values) => ({ kind: "aggregate", values });
const str = (value) => ({ kind: "string", value });
const entities = readStepFile(source, model).entities.map((item) => item.id === 60 ? {
  ...item, attributes: { ...item.attributes,
    RelatedElements: aggregate([...item.attributes.RelatedElements.values, ref(80)]) },
} : item.id === 65 ? {
  ...item, type: "IfcCircleHollowProfileDef",
  attributes: { ...item.attributes, WallThickness: real(0.04) },
} : item.id === 69 ? {
  ...item, attributes: { ...item.attributes, Depth: real(4) },
} : item);
entities.push(
  { id: 73, type: "IfcRectangleHollowProfileDef", attributes: {
    ProfileType: { kind: "enum", value: "AREA" }, XDim: real(0.5), YDim: real(0.4),
    WallThickness: real(0.05),
  } },
  { id: 74, type: "IfcCartesianPoint", attributes: { Coordinates: aggregate([real(5.5), real(-1), real(0)]) } },
  { id: 75, type: "IfcAxis2Placement3D", attributes: { Location: ref(74) } },
  { id: 76, type: "IfcExtrudedAreaSolid", attributes: {
    SweptArea: ref(73), Position: ref(75), ExtrudedDirection: ref(68), Depth: real(4),
  } },
  { id: 77, type: "IfcShapeRepresentation", attributes: {
    ContextOfItems: ref(3), RepresentationIdentifier: str("Body"),
    RepresentationType: str("SweptSolid"), Items: aggregate([ref(76)]),
  } },
  { id: 78, type: "IfcProductDefinitionShape", attributes: { Representations: aggregate([ref(77)]) } },
  { id: 80, type: "IfcColumn", attributes: {
    GlobalId: str("0000000000000000000028"), Name: str("Rectangular hollow column"),
    ObjectPlacement: ref(19), Representation: ref(78), PredefinedType: { kind: "enum", value: "COLUMN" },
  } },
);
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error("Invalid hollow column demo values");
const content = writeStepFile(model, entities, { fileName: "hollow-column-building.ifc", timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/hollow-column-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const meshes = resolveIfcProductMeshes(readStepFile(content, model).entities);
console.log(JSON.stringify({ output, sha256: createHash("sha256").update(content).digest("hex"),
  records: entities.length, meshes: meshes.length, triangles: meshes.reduce((sum, item) => sum + item.triangles.length, 0),
  hollowProfiles: entities.filter((item) => item.type.includes("HollowProfileDef")).length }, null, 2));
