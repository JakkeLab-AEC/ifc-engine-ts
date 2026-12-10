import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parseSchema } from "@jakkelab-aec/ifc-express-parser";
import { compileSchema } from "@jakkelab-aec/ifc-schema-model";
import { readStepFile } from "@jakkelab-aec/ifc-step-reader";
import { createIfcTaperedRectangleExtrusion, resolveIfcProductMeshesReport } from "@jakkelab-aec/ifc-geometry";

const ref = (id) => ({ kind: "reference", id });
const real = (value) => ({ kind: "real", value });
const rect = (id, width, height) => ({ id, type: "IfcRectangleProfileDef", attributes: {
  ProfileType: { kind: "enum", value: "AREA" }, XDim: real(width), YDim: real(height),
} });
const entities = [rect(1, 2, 2), rect(2, 1, 1),
  { id: 3, type: "IfcDirection", attributes: { DirectionRatios: {
    kind: "aggregate", values: [real(0), real(0), real(1)],
  } } },
  { id: 4, type: "IfcExtrudedAreaSolidTapered", attributes: {
    SweptArea: ref(1), EndSweptArea: ref(2), ExtrudedDirection: ref(3), Depth: real(3),
  } },
];

test("rectangular tapered extrusion is closed and has frustum volume", () => {
  const mesh = createIfcTaperedRectangleExtrusion(entities, 4);
  assert.equal(mesh.points.length, 8);
  assert.equal(mesh.triangles.length, 12);
  assert.deepEqual(mesh.points.slice(0, 2), [[-1, -1, 0], [1, -1, 0]]);
  assert.deepEqual(mesh.points.slice(4, 6), [[-0.5, -0.5, 3], [0.5, -0.5, 3]]);
  const volume = mesh.triangles.reduce((sum, [a, b, c]) => {
    const p = mesh.points[a - 1], q = mesh.points[b - 1], r = mesh.points[c - 1];
    return sum + (p[0] * (q[1] * r[2] - q[2] * r[1]) +
      p[1] * (q[2] * r[0] - q[0] * r[2]) + p[2] * (q[0] * r[1] - q[1] * r[0])) / 6;
  }, 0);
  assert.ok(Math.abs(Math.abs(volume) - 7) < 1e-9);
  const edges = new Map();
  for (const [a, b, c] of mesh.triangles) for (const [x, y] of [[a, b], [b, c], [c, a]]) {
    const key = [x, y].sort((left, right) => left - right).join("-");
    edges.set(key, (edges.get(key) ?? 0) + 1);
  }
  assert.ok([...edges.values()].every((count) => count === 2));
});

test("tapered extrusion rejects unsupported profile shape and different profile axes", () => {
  assert.throws(() => createIfcTaperedRectangleExtrusion([
    entities[0], { ...entities[1], type: "IfcCircleProfileDef" }, ...entities.slice(2),
  ], 4), /Unsupported tapered extrusion profile/);
  assert.throws(() => createIfcTaperedRectangleExtrusion([
    { ...entities[0], attributes: { ...entities[0].attributes, Position: ref(9) } },
    ...entities.slice(1),
  ], 4), /position change/);
});

test("tapered column building resolves alongside the other building products", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/tapered-column-building.ifc", import.meta.url), "utf8");
  const report = resolveIfcProductMeshesReport(readStepFile(source, model).entities);
  assert.deepEqual(report.issues, []);
  assert.equal(report.meshes.length, 9);
  const column = report.meshes.find((mesh) => mesh.productId === 73);
  assert.equal(column?.itemType, "IfcExtrudedAreaSolidTapered");
  assert.equal(column.triangles.length, 12);
  assert.equal(column.closed, true);
});
