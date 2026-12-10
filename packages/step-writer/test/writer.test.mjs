import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parseSchema } from "@jakkelab-aec/ifc-express-parser";
import { compileSchema } from "@jakkelab-aec/ifc-schema-model";
import { inspectIfc } from "@jakkelab-aec/ifc-step-inspect";
import { writeStepFile } from "../dist/index.js";

const source = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
const model = compileSchema(parseSchema(source));
const aggregate = (values) => ({ kind: "aggregate", values });
const real = (value) => ({ kind: "real", value });
const integer = (value) => ({ kind: "integer", value });
const enumeration = (value) => ({ kind: "enum", value });
const reference = (id) => ({ kind: "reference", id });
const header = { fileName: "mini.ifc", timestamp: "2026-12-10T23:30:00", authors: ["홍길동"] };
const points = [
  [0, 0, 0], [2, 0, 0], [2, 2, 0], [0, 2, 0], [1, 1, 1],
].map((point) => aggregate(point.map(real)));
const triangles = [
  [1, 2, 5], [2, 3, 5], [3, 4, 5], [4, 1, 5], [1, 4, 3], [1, 3, 2],
].map((triangle) => aggregate(triangle.map(integer)));
const entities = [
  { id: 2, type: "IfcTriangulatedFaceSet", attributes: {
    Coordinates: reference(1), Closed: enumeration("T"), CoordIndex: aggregate(triangles),
  } },
  { id: 1, type: "IfcCartesianPointList3D", attributes: { CoordList: aggregate(points) } },
];

test("writes sorted IFC4 STEP instances with schema slot order and Unicode header", () => {
  const output = writeStepFile(model, entities, header);
  assert.equal(output, writeStepFile(model, [...entities].reverse(), header));
  assert.match(output, /FILE_SCHEMA\(\('IFC4'\)\);/);
  assert.match(output, /\\X2\\D64D\\X0\\\\X2\\AE38\\X0\\\\X2\\B3D9\\X0\\/);
  assert.match(output, /#1=IFCCARTESIANPOINTLIST3D\(/);
  assert.match(output, /#2=IFCTRIANGULATEDFACESET\(#1,\$,.T.,\(\(1,2,5\)/);
  assert.ok(output.indexOf("#1=") < output.indexOf("#2="));
  const inspected = inspectIfc(output);
  assert.deepEqual(inspected.schemaIdentifiers, ["IFC4"]);
  assert.equal(inspected.records.length, 2);
  assert.deepEqual(inspected.issues, []);
});

test("writes inherited derived slot as asterisk", () => {
  const output = writeStepFile(model, [{ id: 1, type: "IfcSIUnit", attributes: {
    UnitType: enumeration("LENGTHUNIT"), Name: enumeration("METRE"),
  } }], header);
  assert.match(output, /#1=IFCSIUNIT\(\*,\.LENGTHUNIT\.,\$,\.METRE\.\);/);
});

test("rejects invalid instances before output", () => {
  const valid = entities[1];
  assert.throws(() => writeStepFile(model, [valid, valid], header), /Duplicate entity id/);
  assert.throws(() => writeStepFile(model, [{ ...valid, attributes: {} }], header), /Missing required attribute/);
  assert.throws(() => writeStepFile(model, [entities[0]], header), /Dangling reference/);
  assert.throws(() => writeStepFile(model, [{ ...valid, type: "IfcRoot" }], header), /abstract entity/);
  assert.throws(() => writeStepFile(model, [{ ...valid, attributes: { CoordList: aggregate(points), Fake: integer(1) } }], header), /Unknown attribute/);
  assert.throws(() => writeStepFile(model, [
    ...entities,
    { id: 3, type: "IfcSIUnit", attributes: {
      UnitType: enumeration("LENGTHUNIT"), Name: enumeration("METRE"),
    } },
    { ...entities[0], id: 4, attributes: { ...entities[0].attributes, Coordinates: reference(3) } },
  ], header), /Reference type mismatch #4.Coordinates/);
});

test("validates opaque records before retaining them", () => {
  const valid = entities[1];
  assert.throws(() => writeStepFile(model, [valid], header, { opaqueRecords: [
    { id: 2, type: "IfcUnknown", raw: "#2=IFCUNKNOWN(#99);" },
  ] }), /Dangling reference/);
  assert.throws(() => writeStepFile(model, [valid], header, { opaqueRecords: [
    { id: 2, type: "IfcUnknown", raw: "#2=IFCUNKNOWN('x');#3=IFCUNKNOWN('y');" },
  ] }), /Invalid opaque STEP record/);
  assert.throws(() => writeStepFile(model, [valid], header, { opaqueRecords: [
    { id: 2, type: "IfcCartesianPointList3D", raw: "#2=IFCCARTESIANPOINTLIST3D($);" },
  ] }), /Known entity cannot be opaque/);
  assert.throws(() => writeStepFile(model, [valid], header, { opaqueRecords: [
    { id: 2, type: "IfcUnknown", raw: "#2=IFCUNKNOWN('x');", sourceRaw: "#2=IFCUNKNOWN('y');" },
  ] }), /Invalid opaque STEP record/);
});

test("checks aggregate entity references against inherited IFC entity types", () => {
  assert.throws(() => writeStepFile(model, [
    { id: 1, type: "IfcProject", attributes: {
      GlobalId: { kind: "string", value: "0000000000000000000001" },
    } },
    { id: 2, type: "IfcSIUnit", attributes: {
      UnitType: enumeration("LENGTHUNIT"), Name: enumeration("METRE"),
    } },
    { id: 3, type: "IfcRelAggregates", attributes: {
      GlobalId: { kind: "string", value: "0000000000000000000003" },
      RelatingObject: reference(1), RelatedObjects: aggregate([reference(2)]),
    } },
  ], header), /Reference type mismatch #3.RelatedObjects/);
});
