import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { readStepFile } from "../packages/step-reader/dist/index.js";
import { validateIfcRelationships, validateStepEntityValues, writeStepFile } from "../packages/step-writer/dist/index.js";
import { resolveIfcProductMeshes } from "../packages/geometry/dist/index.js";

const root = resolve(import.meta.dirname, "..");
const manifest = JSON.parse(await readFile(resolve(root, "references/manifest.json"), "utf8"));
const schema = await readFile(resolve(root, manifest.localPath), "utf8");
if (createHash("sha256").update(schema).digest("hex") !== manifest.sha256) throw new Error("Pinned schema hash mismatch");
const model = compileSchema(parseSchema(schema));
const source = await readFile(resolve(root, "fixtures/small-building.ifc"), "utf8");
const entities = readStepFile(source, model).entities;
const ref = (id) => ({ kind: "reference", id });
const real = (value) => ({ kind: "real", value });
const list = (...values) => ({ kind: "aggregate", values });
const str = (value) => ({ kind: "string", value });
const existingContainment = entities.find((entity) => entity.id === 60);
existingContainment.attributes.RelatedElements.values.push(ref(70));
entities.push(
  { id: 61, type: "IfcCartesianPoint", attributes: { Coordinates: list(real(1), real(0)) } },
  { id: 62, type: "IfcAxis2Placement2D", attributes: { Location: ref(61) } },
  { id: 63, type: "IfcRectangleProfileDef", attributes: {
    ProfileType: { kind: "enum", value: "AREA" }, Position: ref(62), XDim: real(0.3), YDim: real(0.5),
  } },
  { id: 64, type: "IfcCartesianPoint", attributes: { Coordinates: list(real(0), real(0), real(0)) } },
  { id: 65, type: "IfcDirection", attributes: { DirectionRatios: list(real(0), real(1), real(0)) } },
  { id: 66, type: "IfcAxis1Placement", attributes: { Location: ref(64), Axis: ref(65) } },
  { id: 67, type: "IfcRevolvedAreaSolid", attributes: {
    SweptArea: ref(63), Position: ref(72), Axis: ref(66), Angle: real(2 * Math.PI),
  } },
  { id: 68, type: "IfcShapeRepresentation", attributes: {
    ContextOfItems: ref(3), RepresentationIdentifier: str("Body"),
    RepresentationType: str("SweptSolid"), Items: list(ref(67)),
  } },
  { id: 69, type: "IfcProductDefinitionShape", attributes: { Representations: list(ref(68)) } },
  { id: 70, type: "IfcBuildingElementProxy", attributes: {
    GlobalId: str((70).toString(36).padStart(22, "0")), Name: str("Revolved roof ring"),
    ObjectPlacement: ref(19), Representation: ref(69), PredefinedType: { kind: "enum", value: "NOTDEFINED" },
  } },
  { id: 71, type: "IfcCartesianPoint", attributes: { Coordinates: list(real(4), real(3), real(4)) } },
  { id: 72, type: "IfcAxis2Placement3D", attributes: { Location: ref(71) } },
);
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length || validateIfcRelationships(entities).length) {
  throw new Error("Invalid revolved demo: " + JSON.stringify(validation.issues));
}
const content = writeStepFile(model, entities, { fileName: "revolved-ring-building.ifc", timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/revolved-ring-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const meshes = resolveIfcProductMeshes(readStepFile(content, model).entities);
const ring = meshes.find((mesh) => mesh.productId === 70);
if (meshes.length !== 9 || ring?.triangles.length !== 256) throw new Error("Revolved ring tessellation failed");
console.log(JSON.stringify({ output, records: entities.length, meshes: meshes.length,
  triangles: meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0), ringTriangles: ring.triangles.length }, null, 2));
