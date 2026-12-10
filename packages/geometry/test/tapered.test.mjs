import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parseSchema } from "@jakkelab-aec/ifc-express-parser";
import { compileSchema } from "@jakkelab-aec/ifc-schema-model";
import { readStepFile } from "@jakkelab-aec/ifc-step-reader";
import { createIfcTaperedProfileExtrusion, createIfcTaperedRectangleExtrusion, resolveIfcProductMeshesReport } from "@jakkelab-aec/ifc-geometry";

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

test("circular and elliptical tapered extrusions form closed frusta", () => {
  for (const [type, dimensions, expectedVolume] of [
    ["IfcCircleProfileDef", [{ Radius: real(1) }, { Radius: real(0.5) }], Math.PI * 3 * (1 + 0.5 + 0.25) / 3],
    ["IfcEllipseProfileDef", [{ SemiAxis1: real(1), SemiAxis2: real(0.5) },
      { SemiAxis1: real(0.5), SemiAxis2: real(0.25) }], Math.PI * 3 * (0.5 + 0.25 + 0.125) / 3],
  ]) {
    const profiles = [1, 2].map((id, index) => ({ id, type, attributes: {
      ProfileType: { kind: "enum", value: "AREA" }, ...dimensions[index],
    } }));
    const mesh = createIfcTaperedProfileExtrusion([...profiles, ...entities.slice(2)], 4);
    assert.equal(mesh.points.length, 64);
    assert.equal(mesh.triangles.length, 124);
    const edges = new Map();
    let volume = 0;
    for (const [a, b, c] of mesh.triangles) {
      const p = mesh.points[a - 1], q = mesh.points[b - 1], r = mesh.points[c - 1];
      volume += (p[0] * (q[1] * r[2] - q[2] * r[1]) +
        p[1] * (q[2] * r[0] - q[0] * r[2]) + p[2] * (q[0] * r[1] - q[1] * r[0])) / 6;
      for (const [x, y] of [[a, b], [b, c], [c, a]]) {
        const key = [x, y].sort((left, right) => left - right).join("-");
        edges.set(key, (edges.get(key) ?? 0) + 1);
      }
    }
    assert.ok([...edges.values()].every((count) => count === 2));
    assert.ok(Math.abs(Math.abs(volume) - expectedVolume) / expectedVolume < 0.01);
  }
});

test("general tapered extrusion places a translated end profile", () => {
  const profiles = [
    { id: 1, type: "IfcCircleProfileDef", attributes: {
      ProfileType: { kind: "enum", value: "AREA" }, Radius: real(1),
    } },
    { id: 2, type: "IfcCircleProfileDef", attributes: {
      ProfileType: { kind: "enum", value: "AREA" }, Radius: real(0.5), Position: ref(6),
    } },
  ];
  const point = { id: 5, type: "IfcCartesianPoint", attributes: {
    Coordinates: { kind: "aggregate", values: [real(0.75), real(-0.25)] },
  } };
  const placement = { id: 6, type: "IfcAxis2Placement2D", attributes: { Location: ref(5) } };
  const mesh = createIfcTaperedProfileExtrusion([...profiles, ...entities.slice(2), point, placement], 4);
  assert.deepEqual(mesh.points[0], [1, 0, 0]);
  assert.deepEqual(mesh.points[32], [1.25, -0.25, 3]);
  const edges = new Map();
  for (const [a, b, c] of mesh.triangles) for (const [x, y] of [[a, b], [b, c], [c, a]]) {
    const key = [x, y].sort((left, right) => left - right).join("-");
    edges.set(key, (edges.get(key) ?? 0) + 1);
  }
  assert.ok([...edges.values()].every((count) => count === 2));
});

test("trapezium and rounded rectangle tapered extrusions remain closed", () => {
  for (const [type, dimensions, expectedVolume] of [
    ["IfcTrapeziumProfileDef", [
      { BottomXDim: real(2), TopXDim: real(1), YDim: real(2), TopXOffset: real(0.2) },
      { BottomXDim: real(1), TopXDim: real(0.5), YDim: real(1), TopXOffset: real(0.1) },
    ], 5.25],
    ["IfcRoundedRectangleProfileDef", [
      { XDim: real(2), YDim: real(2), RoundingRadius: real(0.2) },
      { XDim: real(1), YDim: real(1), RoundingRadius: real(0.1) },
    ], (4 - (4 - Math.PI) * 0.2 ** 2) * 1.75],
  ]) {
    const profiles = [1, 2].map((id, index) => ({ id, type, attributes: {
      ProfileType: { kind: "enum", value: "AREA" }, ...dimensions[index],
    } }));
    const mesh = createIfcTaperedProfileExtrusion([...profiles, ...entities.slice(2)], 4);
    assert.equal(mesh.points.length * 2 - 4, mesh.triangles.length);
    const edges = new Map();
    let volume = 0;
    for (const [a, b, c] of mesh.triangles) {
      const p = mesh.points[a - 1], q = mesh.points[b - 1], r = mesh.points[c - 1];
      volume += (p[0] * (q[1] * r[2] - q[2] * r[1]) +
        p[1] * (q[2] * r[0] - q[0] * r[2]) + p[2] * (q[0] * r[1] - q[1] * r[0])) / 6;
      for (const [x, y] of [[a, b], [b, c], [c, a]]) {
        const key = [x, y].sort((left, right) => left - right).join("-");
        edges.set(key, (edges.get(key) ?? 0) + 1);
      }
    }
    assert.ok([...edges.values()].every((count) => count === 2));
    assert.ok(Math.abs(Math.abs(volume) - expectedVolume) / expectedVolume < 0.01);
  }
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

test("round tapered column building resolves as a closed product", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/round-tapered-column-building.ifc", import.meta.url), "utf8");
  const report = resolveIfcProductMeshesReport(readStepFile(source, model).entities);
  assert.deepEqual(report.issues, []);
  assert.equal(report.meshes.length, 10);
  const column = report.meshes.find((mesh) => mesh.productId === 82);
  assert.equal(column?.itemType, "IfcExtrudedAreaSolidTapered");
  assert.equal(column.triangles.length, 124);
  assert.equal(column.closed, true);
});
