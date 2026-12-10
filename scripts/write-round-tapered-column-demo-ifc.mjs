import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { readStepFile } from "../packages/step-reader/dist/index.js";
import { validateStepEntityValues, writeStepFile } from "../packages/step-writer/dist/index.js";
import { resolveIfcProductMeshesReport } from "../packages/geometry/dist/index.js";

const root = resolve(import.meta.dirname, "..");
const schema = await readFile(resolve(root, "references/ifc4/IFC4_ADD2_TC1.exp"), "utf8");
const model = compileSchema(parseSchema(schema));
const source = await readFile(resolve(root, "fixtures/tapered-column-building.ifc"), "utf8");
const ref = (id) => ({ kind: "reference", id });
const real = (value) => ({ kind: "real", value });
const list = (values) => ({ kind: "aggregate", values });
const str = (value) => ({ kind: "string", value });
const entities = readStepFile(source, model).entities.map((entity) => entity.id === 60 ? {
  ...entity, attributes: { ...entity.attributes,
    RelatedElements: list([...entity.attributes.RelatedElements.values, ref(82)]) },
} : entity);
entities.push(
  { id: 74, type: "IfcCircleProfileDef", attributes: { ProfileType: { kind: "enum", value: "AREA" }, Radius: real(0.35) } },
  { id: 75, type: "IfcCircleProfileDef", attributes: { ProfileType: { kind: "enum", value: "AREA" }, Radius: real(0.2) } },
  { id: 76, type: "IfcCartesianPoint", attributes: { Coordinates: list([real(5.2), real(-1), real(0)]) } },
  { id: 77, type: "IfcAxis2Placement3D", attributes: { Location: ref(76) } },
  { id: 78, type: "IfcDirection", attributes: { DirectionRatios: list([real(0), real(0), real(1)]) } },
  { id: 79, type: "IfcExtrudedAreaSolidTapered", attributes: {
    SweptArea: ref(74), Position: ref(77), ExtrudedDirection: ref(78), Depth: real(3), EndSweptArea: ref(75),
  } },
  { id: 80, type: "IfcShapeRepresentation", attributes: {
    ContextOfItems: ref(3), RepresentationIdentifier: str("Body"),
    RepresentationType: str("SweptSolid"), Items: list([ref(79)]),
  } },
  { id: 81, type: "IfcProductDefinitionShape", attributes: { Representations: list([ref(80)]) } },
  { id: 82, type: "IfcColumn", attributes: { GlobalId: str("0000000000000000000022"),
    Name: str("Round tapered entrance column"), ObjectPlacement: ref(19), Representation: ref(81),
    PredefinedType: { kind: "enum", value: "COLUMN" },
  } },
);
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error(JSON.stringify(validation));
const content = writeStepFile(model, entities, { fileName: "round-tapered-column-building.ifc",
  timestamp: "2026-12-11T00:00:00" });
const report = resolveIfcProductMeshesReport(readStepFile(content, model).entities);
const triangles = report.meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0);
if (report.issues.length || report.meshes.length !== 10 || triangles !== 232) {
  throw new Error("Round tapered column scene failed: " + JSON.stringify(report));
}
const output = resolve(root, process.argv[2] ?? "fixtures/round-tapered-column-building.ifc");
await writeFile(output, content);
console.log(JSON.stringify({ output, records: entities.length, meshes: report.meshes.length,
  triangles, columnTriangles: report.meshes.find((mesh) => mesh.productId === 82)?.triangles.length }, null, 2));
