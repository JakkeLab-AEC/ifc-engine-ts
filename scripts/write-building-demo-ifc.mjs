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
if (createHash("sha256").update(source).digest("hex") !== manifest.sha256) throw new Error("Schema hash mismatch");
const model = compileSchema(parseSchema(source));
const ref = (id) => ({ kind: "reference", id });
const str = (value) => ({ kind: "string", value });
const enumeration = (value) => ({ kind: "enum", value });
const real = (value) => ({ kind: "real", value });
const integer = (value) => ({ kind: "integer", value });
const aggregate = (values) => ({ kind: "aggregate", values });
const entity = (id, type, attributes) => ({ id, type, attributes });
const rootEntity = (id, type, attributes) => entity(id, type, {
  GlobalId: str(id.toString(36).padStart(22, "0")), ...attributes,
});
const relation = (id, parent, child) => rootEntity(id, "IfcRelAggregates", {
  RelatingObject: ref(parent), RelatedObjects: aggregate([ref(child)]),
});

const entities = [
  entity(1, "IfcCartesianPoint", { Coordinates: aggregate([real(0), real(0), real(0)]) }),
  entity(2, "IfcAxis2Placement3D", { Location: ref(1) }),
  entity(3, "IfcGeometricRepresentationContext", {
    ContextType: str("Model"), CoordinateSpaceDimension: integer(3), Precision: real(0.00001),
    WorldCoordinateSystem: ref(2),
  }),
  entity(4, "IfcSIUnit", { UnitType: enumeration("LENGTHUNIT"), Name: enumeration("METRE") }),
  entity(5, "IfcSIUnit", { UnitType: enumeration("AREAUNIT"), Name: enumeration("SQUARE_METRE") }),
  entity(6, "IfcSIUnit", { UnitType: enumeration("VOLUMEUNIT"), Name: enumeration("CUBIC_METRE") }),
  entity(7, "IfcSIUnit", { UnitType: enumeration("PLANEANGLEUNIT"), Name: enumeration("RADIAN") }),
  entity(8, "IfcUnitAssignment", { Units: aggregate([4, 5, 6, 7].map(ref)) }),
  rootEntity(9, "IfcProject", {
    Name: str("Small building rendering test"), RepresentationContexts: aggregate([ref(3)]), UnitsInContext: ref(8),
  }),
  entity(10, "IfcLocalPlacement", { RelativePlacement: ref(2) }),
  rootEntity(11, "IfcSite", { Name: str("Site"), ObjectPlacement: ref(10), CompositionType: enumeration("ELEMENT") }),
  entity(12, "IfcLocalPlacement", { PlacementRelTo: ref(10), RelativePlacement: ref(2) }),
  rootEntity(13, "IfcBuilding", { Name: str("Small building"), ObjectPlacement: ref(12), CompositionType: enumeration("ELEMENT") }),
  entity(14, "IfcLocalPlacement", { PlacementRelTo: ref(12), RelativePlacement: ref(2) }),
  rootEntity(15, "IfcBuildingStorey", {
    Name: str("Ground floor"), ObjectPlacement: ref(14), CompositionType: enumeration("ELEMENT"), Elevation: real(0),
  }),
  relation(16, 9, 11), relation(17, 11, 13), relation(18, 13, 15),
  entity(19, "IfcLocalPlacement", { PlacementRelTo: ref(14), RelativePlacement: ref(2) }),
];

// Coordinates are already in world space for the development tester, which does not apply IfcLocalPlacement.
const components = [
  ["Floor slab", [0, 0, -0.25], [8, 6, 0]],
  ["Back wall", [0, 5.8, 0], [8, 6, 3]],
  ["Left wall", [0, 0, 0], [0.2, 6, 3]],
  ["Right wall", [7.8, 0, 0], [8, 6, 3]],
  ["Front wall left of door", [0, 0, 0], [3, 0.2, 3]],
  ["Front wall right of door", [5, 0, 0], [8, 0.2, 3]],
  ["Front wall over door", [3, 0, 2.2], [5, 0.2, 3]],
  ["Roof slab", [-0.2, -0.2, 3], [8.2, 6.2, 3.3]],
];
const triangles = [
  [1, 3, 2], [1, 4, 3], [5, 6, 7], [5, 7, 8],
  [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6],
  [3, 4, 8], [3, 8, 7], [4, 1, 5], [4, 5, 8],
];
const products = [];
for (const [index, [name, min, max]] of components.entries()) {
  const base = 20 + index * 5;
  const [x0, y0, z0] = min;
  const [x1, y1, z1] = max;
  const points = [
    [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
    [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1],
  ];
  entities.push(entity(base, "IfcCartesianPointList3D", {
    CoordList: aggregate(points.map((point) => aggregate(point.map(real)))),
  }));
  entities.push(entity(base + 1, "IfcTriangulatedFaceSet", {
    Coordinates: ref(base), Closed: enumeration("T"),
    CoordIndex: aggregate(triangles.map((row) => aggregate(row.map(integer)))),
  }));
  entities.push(entity(base + 2, "IfcShapeRepresentation", {
    ContextOfItems: ref(3), RepresentationIdentifier: str("Body"),
    RepresentationType: str("Tessellation"), Items: aggregate([ref(base + 1)]),
  }));
  entities.push(entity(base + 3, "IfcProductDefinitionShape", { Representations: aggregate([ref(base + 2)]) }));
  entities.push(rootEntity(base + 4, "IfcBuildingElementProxy", {
    Name: str(name), ObjectPlacement: ref(19), Representation: ref(base + 3),
    PredefinedType: enumeration("NOTDEFINED"),
  }));
  products.push(base + 4);
}
entities.push(rootEntity(60, "IfcRelContainedInSpatialStructure", {
  RelatedElements: aggregate(products.map(ref)), RelatingStructure: ref(15),
}));
const header = {
  fileName: "small-building.ifc", timestamp: "2026-12-10T23:55:00",
  descriptions: ["Small building with slab, walls, door opening and roof; raw tessellation preview fixture"],
};
const content = writeStepFile(model, entities, header);
const inspection = inspectIfc(content);
if (inspection.issues.length || inspection.records.length !== entities.length) {
  throw new Error("Structural inspection failed: " + JSON.stringify(inspection.issues));
}
const parsed = readStepFile(content, model);
if (writeStepFile(model, parsed.entities, header) !== content) throw new Error("Reader/Writer round trip failed");
const target = resolve(root, "generated/small-building.ifc");
await mkdir(dirname(target), { recursive: true });
await writeFile(target, content, "utf8");
console.log(JSON.stringify({ output: target, records: entities.length,
  components: components.length, triangles: components.length * triangles.length,
  sha256: createHash("sha256").update(content).digest("hex") }, null, 2));
