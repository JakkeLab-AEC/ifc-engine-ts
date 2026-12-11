import assert from 'node:assert/strict';
import test from 'node:test';
import { createIfcProfileExtrusion } from '../dist/index.js';

const ref = (id) => ({ kind: 'reference', id });
const real = (value) => ({ kind: 'real', value });
const list = (values) => ({ kind: 'aggregate', values });
const point = (id, values) => ({ id, type: 'IfcCartesianPoint', attributes: { Coordinates: list(values.map(real)) } });

test('round outer curve and H-section void extrude without polygonal IFC geometry', () => {
  const entities = [
    point(1, [0, 0]),
    { id: 2, type: 'IfcAxis2Placement2D', attributes: { Location: ref(1) } },
    { id: 3, type: 'IfcCircle', attributes: { Position: ref(2), Radius: real(1) } },
    point(4, [-0.2, -0.2]), point(5, [0.2, -0.2]),
    point(6, [0.2, 0.2]), point(7, [-0.2, 0.2]),
    { id: 8, type: 'IfcPolyline', attributes: { Points: list([4, 5, 6, 7, 4].map(ref)) } },
    { id: 9, type: 'IfcArbitraryProfileDefWithVoids', attributes: {
      ProfileType: { kind: 'enum', value: 'AREA' }, OuterCurve: ref(3), InnerCurves: list([ref(8)]),
    } },
    { id: 10, type: 'IfcExtrudedAreaSolid', attributes: {
      SweptArea: ref(9), ExtrudedDirection: ref(11), Depth: real(2),
    } },
    { id: 11, type: 'IfcDirection', attributes: { DirectionRatios: list([0, 0, 1].map(real)) } },
  ];
  const mesh = createIfcProfileExtrusion(entities, 10);
  assert.equal(mesh.points.length, (64 + 4) * 2);
  assert.ok(mesh.triangles.length > 0);
  assert.ok(mesh.points.some(([x, y]) => Math.abs(x - 1) < 1e-9 && Math.abs(y) < 1e-9));
  assert.ok(mesh.points.some(([x, y]) => Math.abs(x - 0.2) < 1e-9 && Math.abs(y - 0.2) < 1e-9));
});
