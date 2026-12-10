import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { writeStepFile } from "../packages/step-writer/dist/index.js";
import { readStepFile } from "../packages/step-reader/dist/index.js";
import { inspectIfc } from "../packages/step-inspect/dist/index.js";

const root = resolve(import.meta.dirname, "..");
const manifest = JSON.parse(await readFile(resolve(root, "references/manifest.json"), "utf8"));
const source = await readFile(resolve(root, manifest.localPath), "utf8");
if (createHash("sha256").update(source).digest("hex") !== manifest.sha256) {
  throw new Error("Pinned EXPRESS schema hash mismatch");
}
const model = compileSchema(parseSchema(source));
const ref = (id) => ({ kind: "reference", id });
const str = (value) => ({ kind: "string", value });
const enumeration = (value) => ({ kind: "enum", value });
const real = (value) => ({ kind: "real", value });
const integer = (value) => ({ kind: "integer", value });
const aggregate = (values) => ({ kind: "aggregate", values });
const guid = (id) => id.toString(36).padStart(22, "0");
const entity = (id, type, attributes) => ({ id, type, attributes });
const rootEntity = (id, type, attributes) => entity(id, type, { GlobalId: str(guid(id)), ...attributes });
const relation = (id, parent, child, name) => rootEntity(id, "IfcRelAggregates", {
  Name: str(name), RelatingObject: ref(parent), RelatedObjects: aggregate([ref(child)]),
});

const points = [[0, 0, 0], [2, 0, 0], [2, 2, 0], [0, 2, 0], [1, 1, 1]];
const triangles = [[1, 2, 5], [2, 3, 5], [3, 4, 5], [4, 1, 5], [1, 4, 3], [1, 3, 2]];
const entities = [
  entity(1, "IfcCartesianPoint", { Coordinates: aggregate([real(0), real(0), real(0)]) }),
  entity(2, "IfcAxis2Placement3D", { Location: ref(1) }),
  entity(3, "IfcGeometricRepresentationContext", {
    ContextType: str("Model"), CoordinateSpaceDimension: integer(3),
    Precision: real(0.00001), WorldCoordinateSystem: ref(2),
  }),
  entity(4, "IfcSIUnit", { UnitType: enumeration("LENGTHUNIT"), Name: enumeration("METRE") }),
  entity(5, "IfcSIUnit", { UnitType: enumeration("AREAUNIT"), Name: enumeration("SQUARE_METRE") }),
  entity(6, "IfcSIUnit", { UnitType: enumeration("VOLUMEUNIT"), Name: enumeration("CUBIC_METRE") }),
  entity(7, "IfcSIUnit", { UnitType: enumeration("PLANEANGLEUNIT"), Name: enumeration("RADIAN") }),
  entity(8, "IfcUnitAssignment", { Units: aggregate([4, 5, 6, 7].map(ref)) }),
  rootEntity(9, "IfcProject", {
    Name: str("Tessellation project"),
    RepresentationContexts: aggregate([ref(3)]), UnitsInContext: ref(8),
  }),
  entity(10, "IfcLocalPlacement", { RelativePlacement: ref(2) }),
  rootEntity(11, "IfcSite", {
    Name: str("Demo site"), ObjectPlacement: ref(10), CompositionType: enumeration("ELEMENT"),
  }),
  entity(12, "IfcLocalPlacement", { PlacementRelTo: ref(10), RelativePlacement: ref(2) }),
  rootEntity(13, "IfcBuilding", {
    Name: str("Demo building"), ObjectPlacement: ref(12), CompositionType: enumeration("ELEMENT"),
  }),
  entity(14, "IfcLocalPlacement", { PlacementRelTo: ref(12), RelativePlacement: ref(2) }),
  rootEntity(15, "IfcBuildingStorey", {
    Name: str("Ground floor"), ObjectPlacement: ref(14), CompositionType: enumeration("ELEMENT"),
    Elevation: real(0),
  }),
  relation(16, 9, 11, "Project contains site"),
  relation(17, 11, 13, "Site contains building"),
  relation(18, 13, 15, "Building contains storey"),
  entity(19, "IfcLocalPlacement", { PlacementRelTo: ref(14), RelativePlacement: ref(2) }),
  entity(20, "IfcCartesianPointList3D", {
    CoordList: aggregate(points.map((point) => aggregate(point.map(real)))),
  }),
  entity(21, "IfcTriangulatedFaceSet", {
    Coordinates: ref(20), Closed: enumeration("T"),
    CoordIndex: aggregate(triangles.map((triangle) => aggregate(triangle.map(integer)))),
  }),
  entity(22, "IfcShapeRepresentation", {
    ContextOfItems: ref(3), RepresentationIdentifier: str("Body"),
    RepresentationType: str("Tessellation"), Items: aggregate([ref(21)]),
  }),
  entity(23, "IfcProductDefinitionShape", { Representations: aggregate([ref(22)]) }),
  rootEntity(24, "IfcBuildingElementProxy", {
    Name: str("Test pyramid"), ObjectPlacement: ref(19), Representation: ref(23),
    PredefinedType: enumeration("NOTDEFINED"),
  }),
  rootEntity(25, "IfcRelContainedInSpatialStructure", {
    Name: str("Ground floor elements"), RelatedElements: aggregate([ref(24)]), RelatingStructure: ref(15),
  }),
];
const header = {
  fileName: "project-tessellation.ifc",
  timestamp: "2026-12-10T23:40:00",
  descriptions: ["Deterministic IFC4 project, spatial structure and tessellated proxy demo"],
};
const content = writeStepFile(model, entities, header);
const inspection = inspectIfc(content);
if (inspection.issues.length || inspection.records.length !== entities.length) {
  throw new Error("Generated IFC failed structural inspection: " + JSON.stringify(inspection.issues));
}
const parsed = readStepFile(content, model);
if (parsed.entities.length !== entities.length || writeStepFile(model, parsed.entities, header) !== content) {
  throw new Error("Generated IFC failed Reader/Writer round trip");
}
const target = resolve(root, "generated/project-tessellation.ifc");
await mkdir(dirname(target), { recursive: true });
await writeFile(target, content, "utf8");
console.log(JSON.stringify({ output: target, records: inspection.records.length,
  schema: inspection.schemaIdentifiers, triangles: triangles.length }, null, 2));
