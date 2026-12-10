import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parseSchema } from "@jakkelab-aec/ifc-express-parser";
import { createIfcProfileExtrusion, createIfcProfileRevolution, createIfcRectangleRevolution, resolveIfcProductMeshes, resolveIfcProductMeshesReport } from "@jakkelab-aec/ifc-geometry";
import { compileSchema } from "@jakkelab-aec/ifc-schema-model";
import { readStepFile } from "@jakkelab-aec/ifc-step-reader";
import { validateStepEntityValues, writeStepFile } from "@jakkelab-aec/ifc-step-writer";

function signedVolume(mesh) {
  return mesh.triangles.reduce((sum, [a, b, c]) => {
    const p = mesh.points[a - 1], q = mesh.points[b - 1], r = mesh.points[c - 1];
    return sum + (p[0] * (q[1] * r[2] - q[2] * r[1]) +
      p[1] * (q[2] * r[0] - q[0] * r[2]) + p[2] * (q[0] * r[1] - q[1] * r[0])) / 6;
  }, 0);
}

test("revolved rectangle creates a closed roof ring with product and solid placement", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/revolved-ring-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 72);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "revolved-ring-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const meshes = resolveIfcProductMeshes(entities);
  assert.equal(meshes.length, 9);
  const ring = meshes.find((mesh) => mesh.productId === 70);
  assert.equal(ring?.itemType, "IfcRevolvedAreaSolid");
  assert.equal(ring?.closed, true);
  assert.equal(ring?.points.length, 128);
  assert.equal(ring?.triangles.length, 256);
  assert.deepEqual(ring?.points[0], [4.85, 2.75, 4]);
  const edges = new Map();
  for (const triangle of ring.triangles) for (let i = 0; i < 3; i++) {
    const a = triangle[i], b = triangle[(i + 1) % 3];
    const key = [Math.min(a, b), Math.max(a, b)].join("-");
    edges.set(key, (edges.get(key) ?? 0) + 1);
  }
  assert.equal([...edges.values()].every((count) => count === 2), true);
  assert.ok(signedVolume(ring) > 0);

  const quarter = entities.map((entity) => entity.id === 67 ? { ...entity,
    attributes: { ...entity.attributes, Angle: { kind: "real", value: Math.PI / 2 } } } : entity);
  const quarterMesh = createIfcRectangleRevolution(quarter, 67);
  assert.equal(quarterMesh.points.length, 36);
  assert.equal(quarterMesh.triangles.length, 68);
  assert.ok(signedVolume(quarterMesh) > 0);
  const invalid = entities.map((entity) => entity.id === 65 ? { ...entity,
    attributes: { ...entity.attributes, DirectionRatios: { kind: "aggregate", values: [
      { kind: "real", value: 0 }, { kind: "real", value: 0 }, { kind: "real", value: 1 },
    ] } } } : entity);
  assert.match(resolveIfcProductMeshesReport(invalid).issues[0].message, /XY plane/);
});

test("circular profile revolution creates a closed torus and capped quarter torus", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/circular-revolved-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 72);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "circular-revolved-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const torus = resolveIfcProductMeshes(entities).find((mesh) => mesh.productId === 70);
  assert.equal(torus?.itemType, "IfcRevolvedAreaSolid");
  assert.equal(torus?.closed, true);
  assert.equal(torus?.points.length, 768);
  assert.equal(torus?.triangles.length, 1536);
  assert.ok(signedVolume(torus) > 1);
  const edges = new Map();
  for (const triangle of torus.triangles) for (let i = 0; i < 3; i++) {
    const a = triangle[i], b = triangle[(i + 1) % 3];
    const key = [Math.min(a, b), Math.max(a, b)].join("-");
    edges.set(key, (edges.get(key) ?? 0) + 1);
  }
  assert.equal([...edges.values()].every((count) => count === 2), true);
  const quarter = entities.map((entity) => entity.id === 67 ? { ...entity,
    attributes: { ...entity.attributes, Angle: { kind: "real", value: Math.PI / 2 } } } : entity);
  const quarterMesh = createIfcProfileRevolution(quarter, 67);
  assert.equal(quarterMesh.points.length, 216);
  assert.equal(quarterMesh.triangles.length, 428);
  assert.ok(signedVolume(quarterMesh) > 0);
  assert.throws(() => createIfcRectangleRevolution(entities, 67), /IfcRectangleProfileDef/);
});

test("elliptical profile revolution preserves both semi-axes and reports invalid geometry", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/elliptical-revolved-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "elliptical-revolved-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const torus = resolveIfcProductMeshes(entities).find((mesh) => mesh.productId === 70);
  assert.equal(torus?.points.length, 768);
  assert.equal(torus?.triangles.length, 1536);
  assert.deepEqual(torus?.points[0], [5.4, 3, 4]);
  assert.deepEqual(torus?.points[6], [5, 3.2, 4]);
  assert.ok(signedVolume(torus) > 1.3);
  const quarter = entities.map((entity) => entity.id === 67 ? { ...entity,
    attributes: { ...entity.attributes, Angle: { kind: "real", value: Math.PI / 2 } } } : entity);
  assert.equal(createIfcProfileRevolution(quarter, 67).triangles.length, 428);
  const invalid = entities.map((entity) => entity.id === 63 ? { ...entity,
    attributes: { ...entity.attributes, SemiAxis2: { kind: "real", value: 0 } } } : entity);
  assert.match(resolveIfcProductMeshesReport(invalid).issues[0].message, /radii must be positive/);
});

test("concave closed polyline profile revolves with a triangulated partial cap", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/arbitrary-revolved-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 79);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "arbitrary-revolved-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const ring = resolveIfcProductMeshes(entities).find((mesh) => mesh.productId === 70);
  assert.equal(ring?.points.length, 192);
  assert.equal(ring?.triangles.length, 384);
  assert.ok(signedVolume(ring) > 0);
  const quarter = entities.map((entity) => entity.id === 67 ? { ...entity,
    attributes: { ...entity.attributes, Angle: { kind: "real", value: Math.PI / 2 } } } : entity);
  const quarterMesh = createIfcProfileRevolution(quarter, 67);
  assert.equal(quarterMesh.points.length, 54);
  assert.equal(quarterMesh.triangles.length, 104);
  assert.ok(signedVolume(quarterMesh) > 0);
  const edges = new Map();
  for (const triangle of quarterMesh.triangles) for (let i = 0; i < 3; i++) {
    const a = triangle[i], b = triangle[(i + 1) % 3];
    const key = [Math.min(a, b), Math.max(a, b)].join("-");
    edges.set(key, (edges.get(key) ?? 0) + 1);
  }
  assert.equal([...edges.values()].every((count) => count === 2), true);
  const unclosed = entities.map((entity) => entity.id === 79 ? { ...entity, attributes: {
    Points: { kind: "aggregate", values: entity.attributes.Points.values.slice(0, -1) },
  } } : entity);
  assert.match(resolveIfcProductMeshesReport(unclosed).issues[0].message, /must be closed/);
});

test("indexed polycurve point list supports revolved and extruded closed profiles", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/indexed-revolved-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 80);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "indexed-revolved-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const torus = resolveIfcProductMeshes(entities).find((mesh) => mesh.productId === 70);
  assert.equal(torus?.triangles.length, 384);
  assert.ok(signedVolume(torus) > 0);
  const segmented = entities.map((entity) => entity.id === 79 ? { ...entity, attributes: { ...entity.attributes,
    Segments: { kind: "aggregate", values: [{ kind: "typed", type: "IfcArcIndex", value: {
      kind: "aggregate", values: [1, 2, 99].map((value) => ({ kind: "integer", value })),
    } }] },
  } } : entity);
  assert.match(resolveIfcProductMeshesReport(segmented).issues[0].message, /out of range/);

  const polygon = await readFile(new URL("../../../fixtures/polygon-column-building.ifc", import.meta.url), "utf8");
  const extrusion = readStepFile(polygon, model).entities.map((entity) => entity.id === 78 ? {
    id: 78, type: "IfcIndexedPolyCurve", attributes: { Points: { kind: "reference", id: 79 } },
  } : entity);
  const coords = [[-0.5, -0.4], [0.5, -0.4], [0.7, 0], [0.5, 0.4], [-0.5, 0.4], [-0.5, -0.4]];
  extrusion.push({ id: 79, type: "IfcCartesianPointList2D", attributes: { CoordList: {
    kind: "aggregate", values: coords.map((xy) => ({ kind: "aggregate", values:
      xy.map((value) => ({ kind: "real", value })) })),
  } } });
  assert.deepEqual(validateStepEntityValues(model, extrusion).issues, []);
  const column = createIfcProfileExtrusion(extrusion, 69);
  assert.equal(column.points.length, 10);
  assert.equal(column.triangles.length, 16);
});

test("consecutive IfcLineIndex segments close a revolved concave profile", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/segmented-revolved-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "segmented-revolved-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const ring = resolveIfcProductMeshes(entities).find((mesh) => mesh.productId === 70);
  assert.equal(ring?.triangles.length, 384);
  assert.ok(signedVolume(ring) > 0);
  const quarter = entities.map((entity) => entity.id === 67 ? { ...entity,
    attributes: { ...entity.attributes, Angle: { kind: "real", value: Math.PI / 2 } } } : entity);
  assert.equal(createIfcProfileRevolution(quarter, 67).triangles.length, 104);
  const broken = entities.map((entity) => entity.id === 79 ? { ...entity, attributes: {
    ...entity.attributes, Segments: { ...entity.attributes.Segments, values: [
      entity.attributes.Segments.values[0],
      { ...entity.attributes.Segments.values[1], value: { kind: "aggregate", values:
        [3, 5, 6, 1].map((value) => ({ kind: "integer", value })) } },
    ] },
  } } : entity);
  assert.match(resolveIfcProductMeshesReport(broken).issues[0].message, /must be consecutive/);
});

test("IfcArcIndex samples a three-point circular arc into a closed revolved profile", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/arc-revolved-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "arc-revolved-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const ring = resolveIfcProductMeshes(entities).find((mesh) => mesh.productId === 70);
  assert.equal(ring?.points.length, 448);
  assert.equal(ring?.triangles.length, 896);
  assert.ok(signedVolume(ring) > 0);
  const quarter = entities.map((entity) => entity.id === 67 ? { ...entity,
    attributes: { ...entity.attributes, Angle: { kind: "real", value: Math.PI / 2 } } } : entity);
  const quarterMesh = createIfcProfileRevolution(quarter, 67);
  assert.equal(quarterMesh.triangles.length, 248);
  assert.ok(signedVolume(quarterMesh) > 0);
  const collinear = entities.map((entity) => entity.id === 80 ? { ...entity, attributes: {
    ...entity.attributes, CoordList: { kind: "aggregate", values: entity.attributes.CoordList.values.map((value, index) =>
      index === 3 ? { kind: "aggregate", values: [1.2, 0.1].map((value) => ({ kind: "real", value })) } : value),
    },
  } } : entity);
  assert.match(resolveIfcProductMeshesReport(collinear).issues[0].message, /Degenerate IfcArcIndex/);
});
