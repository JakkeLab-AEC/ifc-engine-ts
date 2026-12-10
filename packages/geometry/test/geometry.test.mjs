import assert from "node:assert/strict";
import test from "node:test";
import { createTriangulatedRepresentation, transformTessellation } from "@jakkelab-aec/ifc-geometry";

const triangle = { points: [[0, 0, 0], [1000, 0, 0], [0, 1000, 0]], triangles: [[1, 2, 3]] };

test("tessellation applies Z rotation, translation and millimetre scale", () => {
  const matrix = [0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, 2000, 3000, 4000, 1];
  assert.deepEqual(transformTessellation(triangle, { matrix, unitScale: 0.001 }), {
    points: [[2, 3, 4], [2, 4, 4], [1, 3, 4]], triangles: [[1, 2, 3]],
  });
});

test("reflection reverses triangle winding and representation ids stay contiguous", () => {
  const matrix = [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  assert.deepEqual(transformTessellation(triangle, { matrix }).triangles, [[1, 3, 2]]);
  const entities = createTriangulatedRepresentation(triangle, { baseId: 101, contextId: 3, matrix, closed: true });
  assert.deepEqual(entities.map((entity) => entity.id), [101, 102, 103, 104]);
  assert.deepEqual(entities[1].attributes.CoordIndex.values[0].values.map((value) => value.value), [1, 3, 2]);
  assert.deepEqual(entities[1].attributes.Closed, { kind: "enum", value: "T" });
});

test("invalid vertices, indices, units and singular transforms fail before writing", () => {
  assert.throws(() => transformTessellation({ ...triangle, triangles: [[1, 1, 2]] }), /triangle/);
  assert.throws(() => transformTessellation({ ...triangle, points: [[Infinity, 0, 0]] }), /point/);
  assert.throws(() => transformTessellation(triangle, { unitScale: 0 }), /Unit scale/);
  assert.throws(() => transformTessellation(triangle, { matrix: Array(16).fill(0) }), /affine/);
  assert.throws(() => createTriangulatedRepresentation(triangle, { baseId: 0, contextId: 3 }), /entity id/);
});
