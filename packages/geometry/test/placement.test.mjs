import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parseSchema } from "@jakkelab-aec/ifc-express-parser";
import { compileSchema } from "@jakkelab-aec/ifc-schema-model";
import { readStepFile } from "@jakkelab-aec/ifc-step-reader";
import { validateStepEntityValues, writeStepFile } from "@jakkelab-aec/ifc-step-writer";
import { resolveIfcLengthUnitScale, resolveIfcLocalPlacement, resolveIfcProductMeshes,
  resolveIfcAxis2Placement3D, transformTessellation } from "@jakkelab-aec/ifc-geometry";

const ref = (id) => ({ kind: "reference", id });
const number = (value) => ({ kind: "real", value });
const coordinates = (values) => ({ kind: "aggregate", values: values.map(number) });
const entity = (id, type, attributes) => ({ id, type, attributes });

test("nested IfcLocalPlacement applies parent rotation and child translation", () => {
  const entities = [
    entity(1, "IfcCartesianPoint", { Coordinates: coordinates([10, 0, 0]) }),
    entity(2, "IfcDirection", { DirectionRatios: coordinates([0, 1, 0]) }),
    entity(3, "IfcAxis2Placement3D", { Location: ref(1), RefDirection: ref(2) }),
    entity(4, "IfcLocalPlacement", { RelativePlacement: ref(3) }),
    entity(5, "IfcCartesianPoint", { Coordinates: coordinates([0, 2, 0]) }),
    entity(6, "IfcAxis2Placement3D", { Location: ref(5) }),
    entity(7, "IfcLocalPlacement", { PlacementRelTo: ref(4), RelativePlacement: ref(6) }),
  ];
  const matrix = resolveIfcLocalPlacement(entities, 7);
  assert.deepEqual(matrix.slice(12, 15), [8, 0, 0]);
  const transformed = transformTessellation({ points: [[0, 0, 0], [1, 0, 0], [0, 1, 0]], triangles: [[1, 2, 3]] },
    { matrix, unitScale: 0.001 });
  assert.deepEqual(transformed.points, [[0.008, 0, 0], [0.008, 0.001, 0], [0.007, 0, 0]]);
  assert.throws(() => resolveIfcLocalPlacement([entities[0], ...entities.slice(1, 3),
    { ...entities[3], attributes: { ...entities[3].attributes, PlacementRelTo: ref(7) } }, ...entities.slice(4)], 7), /Cyclic/);
});

test("2D local placement rotates XY under a 3D parent while preserving Z", () => {
  const entities = [
    entity(1, "IfcCartesianPoint", { Coordinates: coordinates([3, 4, 5]) }),
    entity(2, "IfcAxis2Placement3D", { Location: ref(1) }),
    entity(3, "IfcLocalPlacement", { RelativePlacement: ref(2) }),
    entity(4, "IfcCartesianPoint", { Coordinates: coordinates([10, 2]) }),
    entity(5, "IfcDirection", { DirectionRatios: coordinates([0, 2]) }),
    entity(6, "IfcAxis2Placement2D", { Location: ref(4), RefDirection: ref(5) }),
    entity(7, "IfcLocalPlacement", { PlacementRelTo: ref(3), RelativePlacement: ref(6) }),
  ];
  const matrix = resolveIfcLocalPlacement(entities, 7);
  assert.deepEqual(transformTessellation({ points: [[0, 0, -0.25], [8, 0, 0], [0, 6, 1]],
    triangles: [[1, 2, 3]] }, { matrix }).points,
    [[13, 6, 4.75], [13, 14, 5], [7, 6, 6]]);
  assert.throws(() => resolveIfcAxis2Placement3D(entities, 6), /Expected IfcAxis2Placement3D/);
  assert.throws(() => resolveIfcLocalPlacement(entities.map((item) => item.id === 4 ?
    { ...item, attributes: { Coordinates: coordinates([10, 2, 0]) } } : item), 7), /Expected 2D placement point/);
  assert.throws(() => resolveIfcLocalPlacement(entities.map((item) => item.id === 5 ?
    { ...item, attributes: { DirectionRatios: coordinates([0, 0]) } } : item), 7), /Degenerate/);
});

test("2D placement building fixture reads and writes with world coordinates", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/2d-placement-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 63);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "2d-placement-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const floor = resolveIfcProductMeshes(entities)[0];
  assert.deepEqual(floor.points[0], [10, 2, -0.25]);
  assert.deepEqual(floor.points[1], [10, 10, -0.25]);
});

test("IFC SI length unit resolves from Reader entities", async () => {
  const source = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(source));
  const building = await readFile(new URL("../../../fixtures/small-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(building, model).entities;
  assert.equal(resolveIfcLengthUnitScale(entities), 1);
  assert.deepEqual(resolveIfcLocalPlacement(entities, 19), [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  const millimetres = entities.map((item) => item.id === 4 ? {
    ...item, attributes: { ...item.attributes, Prefix: { kind: "enum", value: "MILLI" } },
  } : item);
  assert.equal(resolveIfcLengthUnitScale(millimetres), 0.001);
});

test("conversion-based foot unit scales product geometry to metres", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/feet-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 63);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "feet-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  assert.equal(resolveIfcLengthUnitScale(entities), 0.3048);
  const floor = resolveIfcProductMeshes(entities)[0];
  assert.deepEqual(floor.points[0], [0, 0, -0.0762]);
  assert.deepEqual(floor.points[1], [2.4384, 0, -0.0762]);
  const cyclic = entities.map((item) => item.id === 62 ? {
    ...item, attributes: { ...item.attributes, UnitComponent: ref(63) },
  } : item);
  assert.throws(() => resolveIfcLengthUnitScale(cyclic), /Cyclic IFC length unit/);
  const invalid = entities.map((item) => item.id === 62 ? {
    ...item, attributes: { ...item.attributes, ValueComponent: {
      kind: "typed", type: "IfcLengthMeasure", value: number(0),
    } },
  } : item);
  assert.throws(() => resolveIfcLengthUnitScale(invalid), /Invalid length conversion factor/);
});
