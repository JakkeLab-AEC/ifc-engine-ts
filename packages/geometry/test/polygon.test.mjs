import assert from "node:assert/strict";
import test from "node:test";
import { triangulatePolygonWithHoles, triangulateSimplePolygon } from "../dist/polygon.js";

test("polygon holes retain outer winding and reject overlap", () => {
  const outer = [[0, 0], [8, 0], [8, 6], [0, 6]];
  const hole = [[3, 2], [5, 2], [5, 4], [3, 4]];
  const vertices = [...outer, ...hole];
  const triangles = triangulatePolygonWithHoles(outer, [hole]);
  assert.equal(triangles.length, 8);
  assert.ok(triangles.every((triangle) => triangleArea(vertices, triangle) > 0));
  assert.equal(triangles.reduce((area, triangle) => area + triangleArea(vertices, triangle), 0), 44);
  const second = [[0.5, 0.5], [1.5, 0.5], [1.5, 1.5], [0.5, 1.5]];
  const twoHoles = triangulatePolygonWithHoles(outer, [hole, second]);
  const all = [...vertices, ...second];
  assert.equal(twoHoles.length, 14);
  assert.equal(twoHoles.reduce((area, triangle) => area + triangleArea(all, triangle), 0), 43);
  assert.throws(() => triangulatePolygonWithHoles(outer, [[[7, 2], [9, 2], [9, 4], [7, 4]]]), /inside outline/);
  assert.throws(() => triangulatePolygonWithHoles(outer, [hole, [[4, 2.5], [6, 2.5], [6, 4.5], [4, 4.5]]]), /overlap/);
});

function triangleArea(points, [a, b, c]) {
  const first = points[a], second = points[b], third = points[c];
  return ((second[0] - first[0]) * (third[1] - first[1]) -
    (second[1] - first[1]) * (third[0] - first[0])) / 2;
}

test("ear clipping preserves a concave polygon's area and winding", () => {
  const outline = [[0, 0], [4, 0], [4, 4], [2, 2], [0, 4]];
  const triangles = triangulateSimplePolygon(outline);
  assert.equal(triangles.length, 3);
  assert.ok(triangles.every((triangle) => triangleArea(outline, triangle) > 0));
  assert.equal(triangles.reduce((area, triangle) => area + triangleArea(outline, triangle), 0), 12);
  const reversed = [...outline].reverse();
  const inverse = triangulateSimplePolygon(reversed);
  assert.ok(inverse.every((triangle) => triangleArea(reversed, triangle) < 0));
  assert.equal(inverse.reduce((area, triangle) => area + triangleArea(reversed, triangle), 0), -12);
});

test("polygon triangulation rejects intersecting and degenerate boundaries", () => {
  assert.throws(() => triangulateSimplePolygon([[0, 0], [3, 0], [0, 3], [3, 3]]),
    /polygon outline/);
  assert.throws(() => triangulateSimplePolygon([[0, 0], [1, 0], [1, 0], [0, 1]]),
    /polygon vertex/);
  assert.throws(() => triangulateSimplePolygon([[0, 0], [1, 0], [2, 0], [0, 1]]),
    /Collinear/);
  assert.throws(() => triangulateSimplePolygon([[0, 0], [2, 0], [2, 2], [1, 0], [0, 2]]),
    /polygon outline/);
  assert.throws(() => triangulateSimplePolygon(Array.from({ length: 513 }, (_, index) =>
    [Math.cos(index), Math.sin(index)])), /Invalid polygon outline/);
});
