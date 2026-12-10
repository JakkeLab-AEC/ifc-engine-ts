import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { readStepFile } from "../packages/step-reader/dist/index.js";
import { validateStepEntityValues, writeStepFile } from "../packages/step-writer/dist/index.js";
import { resolveIfcProductMeshesReport } from "../packages/geometry/dist/index.js";

const root = resolve(import.meta.dirname, "..");
const manifest = JSON.parse(await readFile(resolve(root, "references/manifest.json"), "utf8"));
const schema = await readFile(resolve(root, manifest.localPath), "utf8");
if (createHash("sha256").update(schema).digest("hex") !== manifest.sha256) throw new Error("Pinned schema hash mismatch");
const model = compileSchema(parseSchema(schema));
const source = await readFile(resolve(root, "fixtures/rectangle-extrusion.ifc"), "utf8");
const ref = (id) => ({ kind: "reference", id });
const real = (value) => ({ kind: "real", value });
const list = (values) => ({ kind: "aggregate", values });
const str = (value) => ({ kind: "string", value });
const area = { kind: "enum", value: "AREA" };
const entities = readStepFile(source, model).entities.map((entity) => entity.id === 60 ? {
  ...entity, attributes: { ...entity.attributes,
    RelatedElements: list([...entity.attributes.RelatedElements.values, ref(73)]) },
} : entity);
entities.push(
  { id: 65, type: "IfcRectangleProfileDef", attributes: { ProfileType: area, XDim: real(0.8), YDim: real(0.8) } },
  { id: 66, type: "IfcRectangleProfileDef", attributes: { ProfileType: area, XDim: real(0.4), YDim: real(0.4) } },
  { id: 67, type: "IfcCartesianPoint", attributes: { Coordinates: list([real(4), real(-1), real(0)]) } },
  { id: 68, type: "IfcAxis2Placement3D", attributes: { Location: ref(67) } },
  { id: 69, type: "IfcDirection", attributes: { DirectionRatios: list([real(0), real(0), real(1)]) } },
  { id: 70, type: "IfcExtrudedAreaSolidTapered", attributes: {
    SweptArea: ref(65), Position: ref(68), ExtrudedDirection: ref(69), Depth: real(3), EndSweptArea: ref(66),
  } },
  { id: 71, type: "IfcShapeRepresentation", attributes: {
    ContextOfItems: ref(3), RepresentationIdentifier: str("Body"),
    RepresentationType: str("SweptSolid"), Items: list([ref(70)]),
  } },
  { id: 72, type: "IfcProductDefinitionShape", attributes: { Representations: list([ref(71)]) } },
  { id: 73, type: "IfcColumn", attributes: { GlobalId: str("0000000000000000000021"),
    Name: str("Tapered entrance column"), ObjectPlacement: ref(19), Representation: ref(72),
    PredefinedType: { kind: "enum", value: "COLUMN" },
  } },
);
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) {
  throw new Error("Invalid tapered column values: " + JSON.stringify(validation));
}
const content = writeStepFile(model, entities, { fileName: "tapered-column-building.ifc",
  timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/tapered-column-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const report = resolveIfcProductMeshesReport(readStepFile(content, model).entities);
const triangles = report.meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0);
if (report.issues.length || report.meshes.length !== 9 || triangles !== 108) {
  throw new Error("Tapered column scene failed: " + JSON.stringify(report));
}
console.log(JSON.stringify({ output, records: entities.length, meshes: report.meshes.length,
  triangles, columnTriangles: report.meshes.find((mesh) => mesh.productId === 73)?.triangles.length }, null, 2));
