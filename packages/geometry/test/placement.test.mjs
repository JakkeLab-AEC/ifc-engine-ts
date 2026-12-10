import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parseSchema } from "@jakkelab-aec/ifc-express-parser";
import { compileSchema } from "@jakkelab-aec/ifc-schema-model";
import { readStepFile } from "@jakkelab-aec/ifc-step-reader";
import { resolveIfcLengthUnitScale, resolveIfcLocalPlacement, transformTessellation } from "@jakkelab-aec/ifc-geometry";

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
