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
const source = await readFile(resolve(root, "fixtures/rectangle-extrusion.ifc"), "utf8");
const ref = (id) => ({ kind: "reference", id });
const real = (value) => ({ kind: "real", value });
const aggregate = (values) => ({ kind: "aggregate", values });
const str = (value) => ({ kind: "string", value });
const entities = readStepFile(source, model).entities.map((item) => item.id === 60 ? {
  ...item, attributes: { ...item.attributes,
    RelatedElements: aggregate([...item.attributes.RelatedElements.values, ref(72)]) },
} : item);
entities.push(
  { id: 65, type: "IfcCircleProfileDef", attributes: { ProfileType: { kind: "enum", value: "AREA" }, Radius: real(0.2) } },
  { id: 66, type: "IfcCartesianPoint", attributes: { Coordinates: aggregate([real(4), real(-1), real(0)]) } },
  { id: 67, type: "IfcAxis2Placement3D", attributes: { Location: ref(66) } },
  { id: 68, type: "IfcDirection", attributes: { DirectionRatios: aggregate([real(0), real(0), real(1)]) } },
  { id: 69, type: "IfcExtrudedAreaSolid", attributes: {
    SweptArea: ref(65), Position: ref(67), ExtrudedDirection: ref(68), Depth: real(3),
  } },
  { id: 70, type: "IfcShapeRepresentation", attributes: {
    ContextOfItems: ref(3), RepresentationIdentifier: str("Body"),
    RepresentationType: str("SweptSolid"), Items: aggregate([ref(69)]),
  } },
  { id: 71, type: "IfcProductDefinitionShape", attributes: { Representations: aggregate([ref(70)]) } },
  { id: 72, type: "IfcColumn", attributes: {
    GlobalId: str("0000000000000000000020"), Name: str("Entrance column"),
    ObjectPlacement: ref(19), Representation: ref(71), PredefinedType: { kind: "enum", value: "COLUMN" },
  } },
);
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error("Invalid circular column demo values");
const content = writeStepFile(model, entities, { fileName: "round-column-building.ifc", timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/round-column-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const meshes = resolveIfcProductMeshes(readStepFile(content, model).entities);
console.log(JSON.stringify({ output, sha256: createHash("sha256").update(content).digest("hex"),
  records: entities.length, meshes: meshes.length, triangles: meshes.reduce((sum, item) => sum + item.triangles.length, 0),
  circleProfiles: entities.filter((item) => item.type === "IfcCircleProfileDef").length }, null, 2));
