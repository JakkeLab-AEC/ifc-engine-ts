import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parseSchema } from "@jakkelab-aec/ifc-express-parser";
import { compileSchema } from "@jakkelab-aec/ifc-schema-model";
import { readStepFile } from "@jakkelab-aec/ifc-step-reader";
import { createIfcRectangleExtrusion, resolveIfcMappedItem, resolveIfcProductMeshes, resolveIfcProductMeshesReport,
  resolveIfcTessellatedProducts, createIfcSweptDiskSolid, createWallWithRectangularOpening } from "@jakkelab-aec/ifc-geometry";

test("semantic small building writes slabs, walls and a colored door with spatial containment", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/semantic-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 74);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "semantic-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  assert.equal(entities.filter((entity) => entity.type.toUpperCase() === "IFCWALL").length, 6);
  assert.equal(entities.filter((entity) => entity.type.toUpperCase() === "IFCSLAB").length, 2);
  const door = entities.find((entity) => entity.type.toUpperCase() === "IFCDOOR");
  assert.equal(door?.id, 73);
  assert.equal(door.attributes.OverallHeight.value, 2.15);
  assert.ok(entities.find((entity) => entity.id === 60).attributes.RelatedElements.values.some((value) => value.id === 73));
  const meshes = resolveIfcProductMeshes(entities);
  assert.equal(meshes.length, 9);
  assert.equal(meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0), 108);
  assert.deepEqual(meshes.find((mesh) => mesh.productId === 73)?.color, [0.9, 0.64, 0.15]);
});

test("front wall assembly voids an entrance opening filled by the door", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/opening-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 79);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.deepEqual(validateIfcRelationships(entities), []);
  assert.equal(writeStepFile(model, entities, { fileName: "opening-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const relation = (id) => entities.find((entity) => entity.id === id).attributes;
  assert.deepEqual(relation(76).RelatedObjects.values.map((value) => value.id), [44, 49, 54]);
  assert.equal(relation(78).RelatingBuildingElement.id, 75);
  assert.equal(relation(78).RelatedOpeningElement.id, 77);
  assert.equal(relation(79).RelatedBuildingElement.id, 73);
  assert.deepEqual(relation(60).RelatedElements.values.map((value) => value.id).slice(-2), [73, 75]);
  const meshes = resolveIfcProductMeshes(entities);
  assert.equal(meshes.length, 9);
  assert.equal(meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0), 108);
});

test("side wall has a geometric window void and a related blue IfcWindow", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/window-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 91);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.deepEqual(validateIfcRelationships(entities), []);
  assert.equal(writeStepFile(model, entities, { fileName: "window-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const relation = (id) => entities.find((entity) => entity.id === id).attributes;
  assert.equal(relation(86).RelatingBuildingElement.id, 39);
  assert.equal(relation(86).RelatedOpeningElement.id, 85);
  assert.equal(relation(87).RelatedBuildingElement.id, 84);
  assert.ok(relation(60).RelatedElements.values.some((value) => value.id === 84));
  const meshes = resolveIfcProductMeshes(entities);
  assert.equal(meshes.length, 10);
  assert.equal(meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0), 140);
  const wall = meshes.find((mesh) => mesh.productId === 39);
  assert.equal(wall?.triangles.length, 32);
  assert.ok(wall.triangles.every((face) => {
    const centroid = face.map((id) => wall.points[id - 1]).reduce((sum, point) =>
      sum.map((value, axis) => value + point[axis] / 3), [0, 0, 0]);
    return !(centroid[1] > 2 && centroid[1] < 4 && centroid[2] > 1 && centroid[2] < 2.2);
  }));
  assert.deepEqual(meshes.find((mesh) => mesh.productId === 84)?.color, [0.18, 0.58, 0.85]);
  assert.ok(Math.abs(meshes.find((mesh) => mesh.productId === 84)?.opacity - 0.45) < 1e-12);
  const edges = new Map();
  let volume = 0;
  for (const [a, b, c] of wall.triangles) {
    const p = wall.points[a - 1], q = wall.points[b - 1], r = wall.points[c - 1];
    volume += (p[0] * (q[1] * r[2] - q[2] * r[1]) +
      p[1] * (q[2] * r[0] - q[0] * r[2]) + p[2] * (q[0] * r[1] - q[1] * r[0])) / 6;
    for (const [u, v] of [[a, b], [b, c], [c, a]]) {
      const key = [Math.min(u, v), Math.max(u, v)].join("-");
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  }
  assert.ok([...edges.values()].every((count) => count === 2));
  assert.ok(Math.abs(volume - 3.12) < 1e-9);
});

test("wall opening mesh rejects an opening that touches the outside", () => {
  assert.throws(() => createWallWithRectangularOpening({ wallMin: [0, 0, 0], wallMax: [0.2, 6, 3],
    openingMin: [0, 1], openingMax: [4, 2],
  }), /Invalid wall or rectangular opening bounds/);
});

test("straight hollow IfcSweptDiskSolid fixture is closed and validates", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/swept-disk-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 75);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "swept-disk-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const meshes = resolveIfcProductMeshes(entities);
  assert.equal(meshes.length, 9);
  const pipe = meshes.find((mesh) => mesh.productId === 72);
  assert.equal(pipe?.itemType, "IfcSweptDiskSolid");
  assert.equal(pipe?.closed, true);
  assert.equal(pipe?.triangles.length, 256);
  assert.deepEqual(pipe?.points[0], [4.2, -1, 0]);
  const edges = new Map();
  for (const triangle of pipe.triangles) for (let i = 0; i < 3; i++) {
    const a = triangle[i], b = triangle[(i + 1) % 3];
    const key = [Math.min(a, b), Math.max(a, b)].join("-");
    edges.set(key, (edges.get(key) ?? 0) + 1);
  }
  assert.equal([...edges.values()].every((count) => count === 2), true);
  const volume = pipe.triangles.reduce((sum, [a, b, c]) => {
    const p = pipe.points[a - 1], q = pipe.points[b - 1], r = pipe.points[c - 1];
    return sum + (p[0] * (q[1] * r[2] - q[2] * r[1]) +
      p[1] * (q[2] * r[0] - q[0] * r[2]) + p[2] * (q[0] * r[1] - q[1] * r[0])) / 6;
  }, 0);
  assert.ok(Math.abs(volume - 3 * 32 * Math.sin(2 * Math.PI / 32) * (0.2 ** 2 - 0.12 ** 2) / 2) < 1e-9);
  const invalid = entities.map((entity) => entity.id === 69 ? { ...entity,
    attributes: { ...entity.attributes, InnerRadius: real(0.3) } } : entity);
  assert.match(resolveIfcProductMeshesReport(invalid).issues[0].message, /InnerRadius/);
  const extended = entities.map((entity) => entity.id === 75 ? { ...entity,
    attributes: { Points: aggregate([ref(73), ref(74), ref(73)]) } } : entity);
  assert.throws(() => createIfcSweptDiskSolid(extended, 69), /too sharp/);
  const solid = entities.map((entity) => entity.id === 69 ? { ...entity,
    attributes: { ...entity.attributes, InnerRadius: { kind: "null" } } } : entity.id === 74 ? { ...entity,
    attributes: { Coordinates: aggregate([real(7), real(-1), real(4)]) } } : entity);
  const solidMesh = createIfcSweptDiskSolid(solid, 69);
  assert.equal(solidMesh.triangles.length, 124);
  assert.ok(solidMesh.points.every((point) => point.every(Number.isFinite)));
  const badParam = entities.map((entity) => entity.id === 69 ? { ...entity,
    attributes: { ...entity.attributes, StartParam: real(0) } } : entity);
  assert.throws(() => createIfcSweptDiskSolid(badParam, 69), /StartParam/);
});

test("bent IfcSweptDiskSolid joins 3D polyline rings into one hollow shell", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/bent-pipe-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 76);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "bent-pipe-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const pipe = resolveIfcProductMeshes(entities).find((mesh) => mesh.productId === 72);
  assert.equal(pipe?.triangles.length, 384);
  assert.equal(pipe?.closed, true);
  assert.ok(pipe.points.some((point) => point[0] === 6 && point[2] > 3.1));
  const edges = new Map();
  for (const triangle of pipe.triangles) for (let i = 0; i < 3; i++) {
    const a = triangle[i], b = triangle[(i + 1) % 3];
    const key = [Math.min(a, b), Math.max(a, b)].join("-");
    edges.set(key, (edges.get(key) ?? 0) + 1);
  }
  assert.equal([...edges.values()].every((count) => count === 2), true);
  const duplicate = entities.map((entity) => entity.id === 76 ? { ...entity,
    attributes: { Coordinates: aggregate([real(4), real(-1), real(3)]) } } : entity);
  assert.match(resolveIfcProductMeshesReport(duplicate).issues[0].message, /Degenerate swept disk/);
});
import { validateIfcRelationships, validateStepEntityValues, writeStepFile } from "@jakkelab-aec/ifc-step-writer";

const ref = (id) => ({ kind: "reference", id });
const real = (value) => ({ kind: "real", value });
const integer = (value) => ({ kind: "integer", value });
const aggregate = (values) => ({ kind: "aggregate", values });

test("scene resolver follows building products to eight world-metre face sets", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/small-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  const products = resolveIfcTessellatedProducts(entities);
  assert.equal(products.length, 8);
  assert.equal(products.reduce((sum, product) => sum + product.triangles.length, 0), 96);
  assert.deepEqual(products[0].points[0], [0, 0, -0.25]);
  assert.equal(products[0].name, "Floor slab");
  assert.equal(products[0].closed, true);
  assert.equal(products[0].productId, 24);

  const millimetres = entities.map((item) => item.id === 4 ? {
    ...item, attributes: { ...item.attributes, Prefix: { kind: "enum", value: "MILLI" } },
  } : item.id === 19 ? {
    ...item, attributes: { ...item.attributes, RelativePlacement: ref(62) },
  } : item);
  millimetres.push({ id: 61, type: "IfcCartesianPoint", attributes: { Coordinates: aggregate([real(1000), real(0), real(0)]) } });
  millimetres.push({ id: 62, type: "IfcAxis2Placement3D", attributes: { Location: ref(61) } });
  const relocated = resolveIfcTessellatedProducts(millimetres);
  assert.deepEqual(relocated[0].points[0], [1, 0, -0.00025]);
  assert.deepEqual(relocated[0].points[1], [1.008, 0, -0.00025]);
});

test("scene resolver applies optional PnIndex indirection", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/small-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities.map((item) => item.id === 21 ? {
    ...item, attributes: { ...item.attributes, PnIndex: aggregate([2, 1, 3, 4, 5, 6, 7, 8].map((value) => ({ kind: "integer", value }))) },
  } : item);
  assert.deepEqual(resolveIfcTessellatedProducts(entities)[0].triangles[0], [2, 3, 1]);
});

test("scene resolver triangulates convex IfcPolygonalFaceSet quads", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/small-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities.map((item) => item.id === 21 ? {
    ...item, type: "IfcPolygonalFaceSet", attributes: {
      Coordinates: ref(20), Closed: { kind: "enum", value: "T" },
      Faces: aggregate([61, 62, 63, 64, 65, 66].map(ref)),
    },
  } : item);
  const quads = [[1, 4, 3, 2], [5, 6, 7, 8], [1, 2, 6, 5],
    [2, 3, 7, 6], [3, 4, 8, 7], [4, 1, 5, 8]];
  for (const [index, quad] of quads.entries()) entities.push({
    id: 61 + index, type: "IfcIndexedPolygonalFace",
    attributes: { CoordIndex: aggregate(quad.map((value) => ({ kind: "integer", value }))) },
  });
  const products = resolveIfcTessellatedProducts(entities);
  assert.equal(products.length, 8);
  assert.equal(products[0].triangles.length, 12);
  assert.equal(products[0].triangles.slice(0, 2).flat().every((index) => [1, 2, 3, 4].includes(index)), true);
  assert.equal(products[0].closed, true);

  const indirect = entities.map((item) => item.id === 21 ? {
    ...item, attributes: { ...item.attributes,
      PnIndex: aggregate([2, 1, 3, 4, 5, 6, 7, 8].map((value) => ({ kind: "integer", value }))) },
  } : item.type === "IfcIndexedPolygonalFace" ? {
    ...item, attributes: { CoordIndex: aggregate(item.attributes.CoordIndex.values.map((entry) => ({
      kind: "integer", value: entry.value === 1 ? 2 : entry.value === 2 ? 1 : entry.value,
    }))) },
  } : item);
  assert.deepEqual(resolveIfcTessellatedProducts(indirect)[0].triangles, products[0].triangles);

  const invalid = entities.map((item) => item.id === 61 ? {
    ...item, attributes: { CoordIndex: aggregate([1, 3, 4, 2].map((value) => ({ kind: "integer", value }))) },
  } : item);
  assert.throws(() => resolveIfcTessellatedProducts(invalid), /polygon/);
});

test("concave IfcIndexedPolygonalFace fixture retains its notch", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/concave-face-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 61);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "concave-face-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const meshes = resolveIfcProductMeshes(entities);
  assert.equal(meshes.length, 8);
  assert.equal(meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0), 87);
  const roof = meshes.find((mesh) => mesh.productId === 59);
  assert.equal(roof?.itemType, "IfcPolygonalFaceSet");
  assert.equal(roof?.closed, false);
  assert.equal(roof?.triangles.length, 3);
  const area = roof.triangles.reduce((sum, [a, b, c]) => {
    const p = roof.points[a - 1];
    const q = roof.points[b - 1];
    const r = roof.points[c - 1];
    return sum + Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])) / 2;
  }, 0);
  assert.equal(area, 36);
  const nonPlanar = entities.map((item) => item.id === 55 ? {
    ...item, attributes: { CoordList: aggregate(item.attributes.CoordList.values.map((point, index) =>
      index === 3 ? aggregate([real(4), real(3), real(3.4)]) : point)) },
  } : item);
  const report = resolveIfcProductMeshesReport(nonPlanar);
  assert.equal(report.meshes.length, 7);
  assert.match(report.issues[0].message, /Non-planar polygonal face/);
});

test("IfcIndexedPolygonalFaceWithVoids leaves the roof aperture open", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/roof-hole-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 61);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "roof-hole-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const roof = resolveIfcProductMeshes(entities).find((mesh) => mesh.productId === 59);
  assert.equal(roof?.triangles.length, 8);
  assert.equal(roof?.closed, false);
  const area = roof.triangles.reduce((sum, [a, b, c]) => {
    const p = roof.points[a - 1], q = roof.points[b - 1], r = roof.points[c - 1];
    return sum + ((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])) / 2;
  }, 0);
  assert.equal(area, 44);
  const invalid = entities.map((item) => item.id === 55 ? { ...item,
    attributes: { CoordList: aggregate(item.attributes.CoordList.values.map((value, i) =>
      i === 7 ? aggregate([real(3), real(4), real(4)]) : value)) } } : item);
  assert.match(resolveIfcProductMeshesReport(invalid).issues[0].message, /Non-planar polygonal face/);
});

test("rectangle extrusion uses profile, solid and product placements in world metres", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/small-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities.map((item) => item.id === 22 ? {
    ...item, attributes: { ...item.attributes, RepresentationType: { kind: "string", value: "SweptSolid" } },
  } : item.id === 21 ? {
    ...item, type: "IfcExtrudedAreaSolid", attributes: {
      SweptArea: ref(63), Position: ref(62), ExtrudedDirection: ref(64), Depth: real(0.25),
    },
  } : item);
  entities.push(
    { id: 61, type: "IfcCartesianPoint", attributes: { Coordinates: aggregate([real(4), real(3), real(-0.25)]) } },
    { id: 62, type: "IfcAxis2Placement3D", attributes: { Location: ref(61) } },
    { id: 63, type: "IfcRectangleProfileDef", attributes: {
      ProfileType: { kind: "enum", value: "AREA" }, XDim: real(8), YDim: real(6),
    } },
    { id: 64, type: "IfcDirection", attributes: { DirectionRatios: aggregate([real(0), real(0), real(1)]) } },
  );
  const validation = validateStepEntityValues(model, entities);
  assert.deepEqual(validation.issues, []);
  assert.deepEqual(validation.uncheckedAttributes, []);
  const written = writeStepFile(model, entities, { fileName: "rectangle-extrusion.ifc", timestamp: "2026-12-11T00:00:00" });
  assert.equal(written, await readFile(new URL("../../../fixtures/rectangle-extrusion.ifc", import.meta.url), "utf8"));
  const roundTrip = readStepFile(written, model).entities;
  const products = resolveIfcProductMeshes(roundTrip);
  assert.equal(products.length, 8);
  assert.equal(products[0].itemId, 21);
  assert.equal(products[0].itemType, "IfcExtrudedAreaSolid");
  assert.equal(products[0].triangles.length, 12);
  assert.deepEqual(products[0].points[0], [0, 0, -0.25]);
  assert.deepEqual(products[0].points[6], [8, 6, 0]);
  assert.equal(resolveIfcTessellatedProducts(roundTrip).length, 7);

  const inverted = roundTrip.map((item) => item.id === 64 ? {
    ...item, attributes: { DirectionRatios: aggregate([real(0), real(0), real(-1)]) },
  } : item);
  assert.deepEqual(createIfcRectangleExtrusion(inverted, 21).triangles[0], [1, 2, 3]);
  assert.deepEqual(resolveIfcProductMeshes(inverted)[0].points[4], [0, 0, -0.5]);

  const rotated = [...roundTrip.map((item) => item.id === 63 ? {
    ...item, attributes: { ...item.attributes, Position: ref(67) },
  } : item),
    { id: 65, type: "IfcCartesianPoint", attributes: { Coordinates: aggregate([real(0), real(0)]) } },
    { id: 66, type: "IfcDirection", attributes: { DirectionRatios: aggregate([real(0), real(1)]) } },
    { id: 67, type: "IfcAxis2Placement2D", attributes: { Location: ref(65), RefDirection: ref(66) } },
  ];
  assert.deepEqual(resolveIfcProductMeshes(rotated)[0].points[0], [7, -1, -0.25]);
  const invalidProfile = roundTrip.map((item) => item.id === 63 ? {
    ...item, attributes: { ...item.attributes, ProfileType: { kind: "enum", value: "CURVE" } },
  } : item);
  assert.throws(() => resolveIfcProductMeshes(invalidProfile), /AREA profile/);
});

test("IfcCsgSolid block fixture uses primitive corner and product placement", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/block-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 63);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "block-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const meshes = resolveIfcProductMeshes(entities);
  assert.equal(meshes.length, 8);
  assert.equal(meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0), 96);
  const floor = meshes.find((mesh) => mesh.productId === 24);
  assert.equal(floor?.itemId, 21);
  assert.equal(floor?.sourceItemId, 63);
  assert.equal(floor?.itemType, "IfcBlock");
  assert.equal(floor?.closed, true);
  assert.deepEqual(floor?.points[0], [0, 0, -0.25]);
  assert.deepEqual(floor?.points[6], [8, 6, 0]);
  assert.equal(resolveIfcTessellatedProducts(entities).length, 7);
  const invalid = entities.map((item) => item.id === 63 ? {
    ...item, attributes: { ...item.attributes, ZLength: real(0) },
  } : item);
  assert.match(resolveIfcProductMeshesReport(invalid).issues[0].message, /Invalid IfcBlock ZLength/);
  const direct = entities.map((item) => item.id === 21 ? {
    ...item, type: "IfcBlock", attributes: entities.find((entry) => entry.id === 63).attributes,
  } : item);
  assert.equal(resolveIfcProductMeshes(direct).find((mesh) => mesh.productId === 24)?.sourceItemId, 21);
});

test("CSG rectangular pyramid fixture makes a pitched roof", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/csg-pyramid-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 63);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "csg-pyramid-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const meshes = resolveIfcProductMeshes(entities);
  assert.equal(meshes.length, 8);
  assert.equal(meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0), 90);
  const roof = meshes.find((mesh) => mesh.productId === 59);
  assert.equal(roof?.itemId, 56);
  assert.equal(roof?.sourceItemId, 63);
  assert.equal(roof?.itemType, "IfcRectangularPyramid");
  assert.equal(roof?.closed, true);
  assert.equal(roof?.points.length, 5);
  assert.equal(roof?.triangles.length, 6);
  assert.ok(Math.abs(roof.points[0][0] + 0.2) < 1e-12);
  assert.ok(Math.abs(roof.points[0][1] + 0.2) < 1e-12);
  assert.deepEqual(roof?.points[4], [4, 3, 4.7]);
  assert.equal(resolveIfcTessellatedProducts(entities).length, 7);
  const invalid = entities.map((item) => item.id === 63 ? {
    ...item, attributes: { ...item.attributes, Height: real(0) },
  } : item);
  assert.match(resolveIfcProductMeshesReport(invalid).issues[0].message, /Invalid IfcRectangularPyramid Height/);
});

test("circle profile extrusion creates a closed column mesh", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/rectangle-extrusion.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities.map((item) => item.id === 63 ? {
    ...item, type: "IfcCircleProfileDef", attributes: {
      ProfileType: { kind: "enum", value: "AREA" }, Radius: real(0.4),
    },
  } : item.id === 21 ? {
    ...item, attributes: { ...item.attributes, Depth: real(3) },
  } : item.id === 61 ? {
    ...item, attributes: { Coordinates: aggregate([real(1), real(1), real(0)]) },
  } : item);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  const mesh = resolveIfcProductMeshes(entities)[0];
  assert.equal(mesh.points.length, 64);
  assert.equal(mesh.triangles.length, 124);
  assert.equal(mesh.closed, true);
  assert.deepEqual(mesh.points[0], [1.4, 1, 0]);
  assert.deepEqual(mesh.points[32], [1.4, 1, 3]);
  assert.throws(() => createIfcRectangleExtrusion(entities, 21), /IfcRectangleProfileDef/);
});

test("CSG cylinder matches the circular profile extrusion", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/csg-cylinder-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 73);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "csg-cylinder-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const meshes = resolveIfcProductMeshes(entities);
  assert.equal(meshes.length, 9);
  assert.equal(meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0), 220);
  const cylinder = meshes.find((mesh) => mesh.productId === 72);
  assert.equal(cylinder?.itemId, 69);
  assert.equal(cylinder?.sourceItemId, 73);
  assert.equal(cylinder?.itemType, "IfcRightCircularCylinder");
  assert.equal(cylinder?.closed, true);
  assert.equal(cylinder?.points.length, 64);
  assert.equal(cylinder?.triangles.length, 124);
  const roundSource = await readFile(new URL("../../../fixtures/round-column-building.ifc", import.meta.url), "utf8");
  const round = resolveIfcProductMeshes(readStepFile(roundSource, model).entities).find((mesh) => mesh.productId === 72);
  assert.deepEqual(cylinder?.points, round?.points);
  assert.deepEqual(cylinder?.triangles, round?.triangles);
  assert.equal(resolveIfcTessellatedProducts(entities).length, 7);
  const invalid = entities.map((item) => item.id === 73 ? {
    ...item, attributes: { ...item.attributes, Radius: real(0) },
  } : item);
  assert.match(resolveIfcProductMeshesReport(invalid).issues[0].message, /Invalid IfcRightCircularCylinder Radius/);
});

test("CSG cone fixture has a closed base and one apex", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/csg-cone-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 73);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "csg-cone-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const meshes = resolveIfcProductMeshes(entities);
  assert.equal(meshes.length, 9);
  assert.equal(meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0), 158);
  const cone = meshes.find((mesh) => mesh.productId === 72);
  assert.equal(cone?.itemId, 69);
  assert.equal(cone?.sourceItemId, 73);
  assert.equal(cone?.itemType, "IfcRightCircularCone");
  assert.equal(cone?.closed, true);
  assert.equal(cone?.points.length, 33);
  assert.equal(cone?.triangles.length, 62);
  assert.deepEqual(cone?.points[32], [4, -1, 3]);
  assert.equal(cone?.triangles.filter((triangle) => triangle.includes(33)).length, 32);
  assert.equal(resolveIfcTessellatedProducts(entities).length, 7);
  const invalid = entities.map((item) => item.id === 73 ? {
    ...item, attributes: { ...item.attributes, BottomRadius: real(0) },
  } : item);
  assert.match(resolveIfcProductMeshesReport(invalid).issues[0].message, /Invalid IfcRightCircularCone BottomRadius/);
});

test("CSG sphere fixture has outward triangles and shared poles", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/csg-sphere-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 75);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "csg-sphere-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const meshes = resolveIfcProductMeshes(entities);
  assert.equal(meshes.length, 9);
  assert.equal(meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0), 1056);
  const sphere = meshes.find((mesh) => mesh.productId === 72);
  assert.equal(sphere?.itemId, 69);
  assert.equal(sphere?.sourceItemId, 73);
  assert.equal(sphere?.itemType, "IfcSphere");
  assert.equal(sphere?.closed, true);
  assert.equal(sphere?.points.length, 482);
  assert.equal(sphere?.triangles.length, 960);
  const center = [4, -1.2, 1.2];
  assert.deepEqual(sphere?.points[0], [4, -1.2, 2.1]);
  assert.ok(Math.abs(sphere.points.at(-1)[2] - 0.3) < 1e-12);
  for (const point of sphere.points) {
    assert.ok(Math.abs(Math.hypot(...point.map((value, axis) => value - center[axis])) - 0.9) < 1e-12);
  }
  for (const [a, b, c] of sphere.triangles) {
    const p = sphere.points[a - 1], q = sphere.points[b - 1], r = sphere.points[c - 1];
    const u = q.map((value, axis) => value - p[axis]);
    const v = r.map((value, axis) => value - p[axis]);
    const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2],
      u[0] * v[1] - u[1] * v[0]];
    assert.ok(normal.reduce((sum, value, axis) => sum + value * (p[axis] - center[axis]), 0) > 0);
  }
  assert.equal(resolveIfcTessellatedProducts(entities).length, 7);
  const invalid = entities.map((item) => item.id === 73 ? {
    ...item, attributes: { ...item.attributes, Radius: real(0) },
  } : item);
  assert.match(resolveIfcProductMeshesReport(invalid).issues[0].message, /Invalid IfcSphere Radius/);
});

test("ellipse profile extrusion uses both radii and the profile placement", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/round-column-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities.map((item) => item.id === 65 ? {
    ...item, type: "IfcEllipseProfileDef", attributes: {
      ProfileType: { kind: "enum", value: "AREA" }, SemiAxis1: real(0.4), SemiAxis2: real(0.2),
    },
  } : item);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  const column = resolveIfcProductMeshes(entities).find((item) => item.productId === 72);
  assert.equal(column?.points.length, 64);
  assert.equal(column?.triangles.length, 124);
  assert.deepEqual(column?.points[0], [4.4, -1, 0]);
  assert.ok(Math.abs(column.points[8][1] - (-0.8)) < 1e-12);
  const rotated = [...entities.map((item) => item.id === 65 ? {
    ...item, attributes: { ...item.attributes, Position: ref(82) },
  } : item),
    { id: 80, type: "IfcCartesianPoint", attributes: { Coordinates: aggregate([real(0), real(0)]) } },
    { id: 81, type: "IfcDirection", attributes: { DirectionRatios: aggregate([real(0), real(1)]) } },
    { id: 82, type: "IfcAxis2Placement2D", attributes: { Location: ref(80), RefDirection: ref(81) } },
  ];
  assert.deepEqual(validateStepEntityValues(model, rotated).issues, []);
  const turned = resolveIfcProductMeshes(rotated).find((item) => item.productId === 72);
  assert.deepEqual(turned?.points[0], [4, -0.6, 0]);
  assert.ok(Math.abs(turned.points[8][0] - 3.8) < 1e-12);
  const invalid = entities.map((item) => item.id === 65 ? {
    ...item, attributes: { ...item.attributes, SemiAxis2: real(0) },
  } : item);
  assert.throws(() => resolveIfcProductMeshes(invalid), /ellipse SemiAxis2/);
});

test("ellipse column building fixture round-trips and resolves in world metres", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/ellipse-column-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 72);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "ellipse-column-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const products = resolveIfcProductMeshes(entities);
  assert.equal(products.length, 9);
  assert.equal(products.reduce((sum, item) => sum + item.triangles.length, 0), 220);
  const column = products.find((item) => item.productId === 72);
  assert.deepEqual(column?.points[0], [4.6, -1, 0]);
  assert.ok(Math.abs(column.points[8][1] - (-0.75)) < 1e-12);
});

test("round column building fixture has a linked circular extrusion", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/round-column-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 72);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  const products = resolveIfcProductMeshes(entities);
  assert.equal(products.length, 9);
  assert.equal(products.reduce((sum, mesh) => sum + mesh.triangles.length, 0), 220);
  const column = products.find((mesh) => mesh.productId === 72);
  assert.equal(column?.name, "Entrance column");
  assert.equal(column?.productType, "IfcColumn");
  assert.equal(column?.itemId, 69);
  assert.equal(column?.triangles.length, 124);
  assert.deepEqual(column?.points[0], [4.2, -1, 0]);
  assert.deepEqual(column?.points[32], [4.2, -1, 3]);
  const containment = entities.find((entity) => entity.id === 60);
  assert.equal(containment?.attributes.RelatedElements.values.at(-1).id, 72);
});

test("convex closed polyline profile extrudes a five-sided building column", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/polygon-column-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 78);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  const products = resolveIfcProductMeshes(entities);
  assert.equal(products.length, 9);
  assert.equal(products.reduce((sum, item) => sum + item.triangles.length, 0), 112);
  const column = products.find((item) => item.productId === 72);
  assert.equal(column?.closed, true);
  assert.equal(column?.points.length, 10);
  assert.equal(column?.triangles.length, 16);
  assert.deepEqual(column?.points[0], [3.5, -1.4, 0]);
  assert.deepEqual(column?.points[5], [3.5, -1.4, 3]);
  assert.equal(writeStepFile(model, entities, { fileName: "polygon-column-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);

  const clockwise = entities.map((item) => item.id === 78 ? {
    ...item, attributes: { Points: aggregate([ref(73), ref(77), ref(76), ref(75), ref(74), ref(73)]) },
  } : item);
  assert.deepEqual(resolveIfcProductMeshes(clockwise).find((item) => item.productId === 72)?.points[0],
    [4.5, -1.4, 0]);
  const open = entities.map((item) => item.id === 78 ? {
    ...item, attributes: { Points: aggregate([ref(73), ref(74), ref(75), ref(76), ref(77)]) },
  } : item);
  assert.match(resolveIfcProductMeshesReport(open).issues[0].message, /must be closed/);
  assert.equal(resolveIfcProductMeshesReport(open).meshes.length, 8);
  const concave = entities.map((item) => item.id === 75 ? {
    ...item, attributes: { Coordinates: aggregate([real(0), real(0)]) },
  } : item);
  const indentedColumn = resolveIfcProductMeshes(concave).find((item) => item.productId === 72);
  assert.equal(indentedColumn?.triangles.length, 16);
  assert.deepEqual(indentedColumn?.points[2], [4, -1, 0]);
  const selfIntersecting = entities.map((item) => item.id === 78 ? {
    ...item, attributes: { Points: aggregate([ref(73), ref(75), ref(74), ref(76), ref(77), ref(73)]) },
  } : item);
  assert.throws(() => resolveIfcProductMeshes(selfIntersecting), /polygon outline/);
});

test("concave closed profile building fixture round-trips without filling its notch", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/concave-column-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "concave-column-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const products = resolveIfcProductMeshes(entities);
  assert.equal(products.length, 9);
  assert.equal(products.reduce((sum, item) => sum + item.triangles.length, 0), 112);
  const column = products.find((item) => item.productId === 72);
  assert.deepEqual(column?.points[2], [4, -1, 0]);
  assert.equal(column?.triangles.length, 16);
});

test("I-shape column fixture retains web and flange area", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/i-column-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "i-column-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const meshes = resolveIfcProductMeshes(entities);
  assert.equal(meshes.length, 9);
  assert.equal(meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0), 140);
  const column = meshes.find((mesh) => mesh.productId === 72);
  assert.equal(column?.triangles.length, 44);
  assert.equal(column?.points.length, 24);
  const capArea = column.triangles.slice(0, 20).filter((_, index) => index % 2 === 0)
    .reduce((sum, [a, b, c]) => {
      const p = column.points[a - 1];
      const q = column.points[b - 1];
      const r = column.points[c - 1];
      return sum + Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])) / 2;
    }, 0);
  assert.ok(Math.abs(capArea - 0.2304) < 1e-12);
  const invalid = entities.map((item) => item.id === 65 ? {
    ...item, attributes: { ...item.attributes, WebThickness: real(0.7) },
  } : item);
  assert.throws(() => resolveIfcProductMeshes(invalid), /Invalid I-shape thickness/);
});

test("T-shape column fixture keeps the flange and web without filling side voids", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/t-column-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 72);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "t-column-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const meshes = resolveIfcProductMeshes(entities);
  assert.equal(meshes.length, 9);
  assert.equal(meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0), 124);
  const column = meshes.find((mesh) => mesh.productId === 72);
  assert.equal(column?.triangles.length, 28);
  const capArea = column.triangles.slice(0, 12).filter((_, index) => index % 2 === 0)
    .reduce((sum, [a, b, c]) => {
      const p = column.points[a - 1], q = column.points[b - 1], r = column.points[c - 1];
      return sum + Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])) / 2;
    }, 0);
  assert.ok(Math.abs(capArea - 0.1632) < 1e-12);
  const invalid = entities.map((item) => item.id === 65 ? {
    ...item, attributes: { ...item.attributes, WebThickness: real(0.7) },
  } : item);
  assert.throws(() => resolveIfcProductMeshes(invalid), /Invalid T-shape thickness/);
  const curved = entities.map((item) => item.id === 65 ? {
    ...item, attributes: { ...item.attributes, FilletRadius: real(0.02) },
  } : item);
  assert.throws(() => resolveIfcProductMeshes(curved), /Unsupported T-shape FilletRadius/);
});

test("L-shape column fixture keeps its inner corner open", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/l-column-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 72);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "l-column-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const meshes = resolveIfcProductMeshes(entities);
  assert.equal(meshes.length, 9);
  assert.equal(meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0), 116);
  const column = meshes.find((mesh) => mesh.productId === 72);
  assert.equal(column?.triangles.length, 20);
  const capArea = column.triangles.slice(0, 8).filter((_, index) => index % 2 === 0)
    .reduce((sum, [a, b, c]) => {
      const p = column.points[a - 1], q = column.points[b - 1], r = column.points[c - 1];
      return sum + Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])) / 2;
    }, 0);
  assert.ok(Math.abs(capArea - 0.1536) < 1e-12);
  assert.throws(() => resolveIfcProductMeshes(entities.map((item) => item.id === 65 ? {
    ...item, attributes: { ...item.attributes, Width: { kind: "null" } },
  } : item)), /Invalid L-shape Width/);
  assert.throws(() => resolveIfcProductMeshes(entities.map((item) => item.id === 65 ? {
    ...item, attributes: { ...item.attributes, Thickness: real(0.7) },
  } : item)), /Invalid L-shape thickness/);
  assert.throws(() => resolveIfcProductMeshes(entities.map((item) => item.id === 65 ? {
    ...item, attributes: { ...item.attributes, EdgeRadius: real(0.01) },
  } : item)), /Unsupported L-shape EdgeRadius/);
});

test("U-shape column fixture preserves the open channel", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/u-column-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 72);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "u-column-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const meshes = resolveIfcProductMeshes(entities);
  assert.equal(meshes.length, 9);
  assert.equal(meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0), 124);
  const column = meshes.find((mesh) => mesh.productId === 72);
  assert.equal(column?.triangles.length, 28);
  const capArea = column.triangles.slice(0, 12).filter((_, index) => index % 2 === 0)
    .reduce((sum, [a, b, c]) => {
      const p = column.points[a - 1], q = column.points[b - 1], r = column.points[c - 1];
      return sum + Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])) / 2;
    }, 0);
  assert.ok(Math.abs(capArea - 0.192) < 1e-12);
  assert.throws(() => resolveIfcProductMeshes(entities.map((item) => item.id === 65 ? {
    ...item, attributes: { ...item.attributes, FlangeThickness: real(0.41) },
  } : item)), /Invalid U-shape thickness/);
  assert.throws(() => resolveIfcProductMeshes(entities.map((item) => item.id === 65 ? {
    ...item, attributes: { ...item.attributes, FilletRadius: real(0.01) },
  } : item)), /Unsupported U-shape FilletRadius/);
});

test("Z-shape column fixture preserves opposing flanges", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/z-column-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 72);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "z-column-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const meshes = resolveIfcProductMeshes(entities);
  assert.equal(meshes.length, 9);
  assert.equal(meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0), 124);
  const column = meshes.find((mesh) => mesh.productId === 72);
  assert.equal(column?.triangles.length, 28);
  const capArea = column.triangles.slice(0, 12).filter((_, index) => index % 2 === 0)
    .reduce((sum, [a, b, c]) => {
      const p = column.points[a - 1], q = column.points[b - 1], r = column.points[c - 1];
      return sum + Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])) / 2;
    }, 0);
  assert.ok(Math.abs(capArea - 0.192) < 1e-12);
  assert.ok(Math.abs(column.points[0][0] - column.points[3][0]) > 1);
  assert.throws(() => resolveIfcProductMeshes(entities.map((item) => item.id === 65 ? {
    ...item, attributes: { ...item.attributes, FlangeThickness: real(0.41) },
  } : item)), /Invalid Z-shape thickness/);
  assert.throws(() => resolveIfcProductMeshes(entities.map((item) => item.id === 65 ? {
    ...item, attributes: { ...item.attributes, EdgeRadius: real(0.01) },
  } : item)), /Unsupported Z-shape EdgeRadius/);
});

test("C-shape column fixture preserves inward girth lips", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/c-column-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 72);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "c-column-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const meshes = resolveIfcProductMeshes(entities);
  assert.equal(meshes.length, 9);
  assert.equal(meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0), 140);
  const column = meshes.find((mesh) => mesh.productId === 72);
  assert.equal(column?.triangles.length, 44);
  const capArea = column.triangles.slice(0, 20).filter((_, index) => index % 2 === 0)
    .reduce((sum, [a, b, c]) => {
      const p = column.points[a - 1], q = column.points[b - 1], r = column.points[c - 1];
      return sum + Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])) / 2;
    }, 0);
  assert.ok(Math.abs(capArea - 0.1664) < 1e-12);
  assert.throws(() => resolveIfcProductMeshes(entities.map((item) => item.id === 65 ? {
    ...item, attributes: { ...item.attributes, Girth: real(0.04) },
  } : item)), /Invalid C-shape thickness or girth/);
  assert.throws(() => resolveIfcProductMeshes(entities.map((item) => item.id === 65 ? {
    ...item, attributes: { ...item.attributes, InternalFilletRadius: real(0.02) },
  } : item)), /Unsupported C-shape InternalFilletRadius/);
});

test("trapezium column fixture places the top edge by its signed offset", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/trapezium-column-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 72);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "trapezium-column-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const meshes = resolveIfcProductMeshes(entities);
  assert.equal(meshes.length, 9);
  assert.equal(meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0), 108);
  const column = meshes.find((mesh) => mesh.productId === 72);
  assert.equal(column?.triangles.length, 12);
  assert.ok(Math.abs(column.points[3][0] - column.points[0][0] - 0.15) < 1e-12);
  assert.ok(Math.abs(column.points[2][0] - column.points[3][0] - 0.4) < 1e-12);
  const capArea = column.triangles.slice(0, 4).filter((_, index) => index % 2 === 0)
    .reduce((sum, [a, b, c]) => {
      const p = column.points[a - 1], q = column.points[b - 1], r = column.points[c - 1];
      return sum + Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])) / 2;
    }, 0);
  assert.ok(Math.abs(capArea - 0.3) < 1e-12);
  const negative = entities.map((item) => item.id === 65 ? {
    ...item, attributes: { ...item.attributes, TopXOffset: real(-0.2) },
  } : item);
  const shifted = resolveIfcProductMeshes(negative).find((mesh) => mesh.productId === 72);
  assert.ok(Math.abs(shifted.points[3][0] - shifted.points[0][0] + 0.2) < 1e-12);
  assert.throws(() => resolveIfcProductMeshes(entities.map((item) => item.id === 65 ? {
    ...item, attributes: { ...item.attributes, TopXOffset: { kind: "null" } },
  } : item)), /Invalid trapezium TopXOffset/);
});

test("faceted BRep roof resolves a closed six-face shell", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/faceted-brep-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 87);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "faceted-brep-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const meshes = resolveIfcProductMeshes(entities);
  assert.equal(meshes.length, 8);
  assert.equal(meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0), 96);
  const roof = meshes.find((mesh) => mesh.sourceItemId === 56);
  assert.equal(roof?.itemType, "IfcFacetedBrep");
  assert.equal(roof?.closed, true);
  assert.equal(roof?.points.length, 8);
  assert.equal(roof?.triangles.length, 12);
  assert.equal(resolveIfcTessellatedProducts(entities).length, 7);
  const open = entities.map((item) => item.id === 87 ? {
    ...item, attributes: { ...item.attributes, CfsFaces: aggregate([ref(81), ref(82), ref(83), ref(84), ref(85)]) },
  } : item);
  assert.match(resolveIfcProductMeshesReport(open).issues[0].message, /Open or inconsistently oriented BRep shell/);
  const reversed = entities.map((item) => item.id === 75 ? {
    ...item, attributes: { ...item.attributes, Orientation: { kind: "enum", value: "F" } },
  } : item);
  assert.match(resolveIfcProductMeshesReport(reversed).issues[0].message, /Open or inconsistently oriented BRep shell/);
  const nonPlanar = entities.map((item) => item.id === 61 ? {
    ...item, attributes: { ...item.attributes, Coordinates: aggregate([real(-0.2), real(-0.2), real(3.1)]) },
  } : item);
  assert.match(resolveIfcProductMeshesReport(nonPlanar).issues[0].message, /Non-planar BRep face/);
});

test("faceted BRep with voids keeps inward cavity faces", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/brep-void-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 118);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "brep-void-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const meshes = resolveIfcProductMeshes(entities);
  assert.equal(meshes.length, 8);
  assert.equal(meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0), 108);
  const roof = meshes.find((mesh) => mesh.sourceItemId === 56);
  assert.equal(roof?.itemType, "IfcFacetedBrepWithVoids");
  assert.equal(roof?.closed, true);
  assert.equal(roof?.points.length, 16);
  assert.equal(roof?.triangles.length, 24);
  assert.ok(Math.abs(roof.opacity - 0.45) < 1e-12);
  const volume = roof.triangles.reduce((sum, [a, b, c]) => {
    const p = roof.points[a - 1], q = roof.points[b - 1], r = roof.points[c - 1];
    return sum + (p[0] * (q[1] * r[2] - q[2] * r[1]) +
      p[1] * (q[2] * r[0] - q[0] * r[2]) + p[2] * (q[0] * r[1] - q[1] * r[0])) / 6;
  }, 0);
  assert.ok(Math.abs(volume - 6.528) < 1e-9);
  assert.equal(resolveIfcTessellatedProducts(entities).length, 7);
  const outwardVoid = entities.map((item) => item.id >= 96 && item.id <= 101 ? {
    ...item, attributes: { Polygon: aggregate(item.attributes.Polygon.values.toReversed()) },
  } : item);
  assert.match(resolveIfcProductMeshesReport(outwardVoid).issues[0].message,
    /Invalid void BRep shell orientation/);
  const outside = entities.map((item) => item.id >= 88 && item.id <= 95 ? {
    ...item, attributes: { Coordinates: aggregate(item.attributes.Coordinates.values.map((value, index) =>
      index === 0 ? real(value.value - 1) : value)) },
  } : item);
  assert.match(resolveIfcProductMeshesReport(outside).issues[0].message, /exceeds outer bounds/);
});

test("face-based surface model keeps an open roof face", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/face-surface-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 87);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "face-surface-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const meshes = resolveIfcProductMeshes(entities);
  assert.equal(meshes.length, 8);
  assert.equal(meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0), 86);
  const roof = meshes.find((mesh) => mesh.sourceItemId === 56);
  assert.equal(roof?.itemType, "IfcFaceBasedSurfaceModel");
  assert.equal(roof?.closed, null);
  assert.equal(roof?.points.length, 4);
  assert.equal(roof?.triangles.length, 2);
  assert.equal(resolveIfcTessellatedProducts(entities).length, 7);
  const wronglyClosed = entities.map((item) => item.id === 87 ? {
    ...item, type: "IfcClosedShell",
  } : item);
  assert.match(resolveIfcProductMeshesReport(wronglyClosed).issues[0].message,
    /Open or inconsistently oriented BRep shell/);
  const invalid = entities.map((item) => item.id === 82 ? {
    ...item, attributes: { Bounds: aggregate([ref(76), ref(77)]) },
  } : item);
  assert.match(resolveIfcProductMeshesReport(invalid).issues[0].message, /inner bounds/);
});

test("shell-based surface model combines two open roof shells", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/shell-surface-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 88);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "shell-surface-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const meshes = resolveIfcProductMeshes(entities);
  assert.equal(meshes.length, 8);
  assert.equal(meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0), 88);
  const roof = meshes.find((mesh) => mesh.sourceItemId === 56);
  assert.equal(roof?.itemType, "IfcShellBasedSurfaceModel");
  assert.equal(roof?.closed, null);
  assert.equal(roof?.points.length, 8);
  assert.equal(roof?.triangles.length, 4);
  assert.equal(resolveIfcTessellatedProducts(entities).length, 7);
  const wronglyClosed = entities.map((item) => item.id === 88 ? {
    ...item, type: "IfcClosedShell",
  } : item);
  assert.match(resolveIfcProductMeshesReport(wronglyClosed).issues[0].message,
    /Open or inconsistently oriented BRep shell/);
  const missing = entities.map((item) => item.id === 56 ? {
    ...item, attributes: { SbsmBoundary: aggregate([ref(999)]) },
  } : item);
  assert.match(resolveIfcProductMeshesReport(missing).issues[0].message,
    /Expected IfcOpenShell or IfcClosedShell reference/);
});

test("styled items supply IFC surface colours without changing geometry", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/styled-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 68);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "styled-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const meshes = resolveIfcProductMeshes(entities);
  assert.equal(meshes.length, 8);
  assert.equal(meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0), 96);
  assert.deepEqual(meshes.find((mesh) => mesh.sourceItemId === 56)?.color, [0.8, 0.2, 0.16]);
  assert.equal(meshes.find((mesh) => mesh.sourceItemId === 56)?.opacity, 1);
  assert.deepEqual(meshes.find((mesh) => mesh.sourceItemId === 51)?.color, [0.9, 0.64, 0.15]);
  assert.equal(meshes.find((mesh) => mesh.sourceItemId === 21)?.color, undefined);
  const assigned = entities.map((item) => item.id === 68 ? {
    ...item, attributes: { ...item.attributes, Styles: aggregate([ref(69)]) },
  } : item);
  assigned.push({ id: 69, type: "IfcPresentationStyleAssignment", attributes: { Styles: aggregate([ref(67)]) } });
  assert.deepEqual(resolveIfcProductMeshes(assigned).find((mesh) => mesh.sourceItemId === 51)?.color,
    [0.9, 0.64, 0.15]);
  const invalid = entities.map((item) => item.id === 61 ? {
    ...item, attributes: { ...item.attributes, Red: real(1.2) },
  } : item);
  assert.equal(resolveIfcProductMeshes(invalid).find((mesh) => mesh.sourceItemId === 56)?.color, undefined);
});

test("indexed colour map assigns one RGB colour per roof triangle", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/indexed-colour-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "indexed-colour-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const meshes = resolveIfcProductMeshes(entities);
  assert.equal(meshes.length, 8);
  assert.equal(meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0), 96);
  const roof = meshes.find((mesh) => mesh.productId === 59);
  assert.deepEqual(roof?.faceColors?.slice(0, 6), [
    [0.92, 0.24, 0.2], [0.92, 0.24, 0.2], [0.16, 0.52, 0.9],
    [0.16, 0.52, 0.9], [0.94, 0.76, 0.19], [0.94, 0.76, 0.19],
  ]);
  assert.equal(roof?.opacity, 0.9);
  const invalid = entities.map((item) => item.id === 62 ? {
    ...item, attributes: { ...item.attributes, ColourIndex: aggregate([real(4), ...Array(11).fill(real(1))]) },
  } : item);
  assert.match(resolveIfcProductMeshesReport(invalid).issues[0].message, /Invalid ColourIndex/);
  const outOfPalette = entities.map((item) => item.id === 62 ? {
    ...item, attributes: { ...item.attributes, ColourIndex: aggregate([integer(4), ...Array(11).fill(integer(1))]) },
  } : item);
  assert.match(resolveIfcProductMeshesReport(outOfPalette).issues[0].message, /does not match triangles/);
});

test("polygonal face colour index expands across each triangulated quad", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/polygon-colour-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "polygon-colour-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const roof = resolveIfcProductMeshes(entities).find((mesh) => mesh.productId === 59);
  assert.equal(roof?.itemType, "IfcPolygonalFaceSet");
  assert.equal(roof?.triangles.length, 12);
  assert.deepEqual(roof?.faceColors, [
    [0.92, 0.24, 0.2], [0.92, 0.24, 0.2],
    [0.16, 0.52, 0.9], [0.16, 0.52, 0.9],
    [0.94, 0.76, 0.19], [0.94, 0.76, 0.19],
    [0.92, 0.24, 0.2], [0.92, 0.24, 0.2],
    [0.16, 0.52, 0.9], [0.16, 0.52, 0.9],
    [0.94, 0.76, 0.19], [0.94, 0.76, 0.19],
  ]);
  const invalid = entities.map((item) => item.id === 68 ? {
    ...item, attributes: { ...item.attributes, ColourIndex: aggregate([1, 2, 3].map(integer)) },
  } : item);
  assert.match(resolveIfcProductMeshesReport(invalid).issues[0].message, /does not match triangles/);
});

test("IFC surface transparency becomes scene opacity", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/transparent-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 68);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "transparent-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const roof = resolveIfcProductMeshes(entities).find((mesh) => mesh.sourceItemId === 56);
  assert.deepEqual(roof?.color, [0.8, 0.2, 0.16]);
  assert.equal(roof?.opacity, 0.55);
  const invalid = entities.map((item) => item.id === 62 ? {
    ...item, attributes: { ...item.attributes, Transparency: real(1.2) },
  } : item);
  assert.equal(resolveIfcProductMeshes(invalid).find((mesh) => mesh.sourceItemId === 56)?.opacity, 1);
});

test("scene report preserves valid building meshes when one product fails", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/round-column-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities.map((item) => item.id === 65 ? {
    ...item, type: "IfcIShapeProfileDef", attributes: {
      ProfileType: { kind: "enum", value: "AREA" }, OverallWidth: real(0.4),
      OverallDepth: real(0.5), WebThickness: real(0.08), FlangeThickness: real(0.1),
      FilletRadius: real(0.02),
    },
  } : item);
  const report = resolveIfcProductMeshesReport(entities);
  assert.equal(report.meshes.length, 8);
  assert.deepEqual(report.issues.map((issue) => [issue.productId, issue.itemId, issue.code]),
    [[72, 69, "INVALID_ITEM"]]);
  assert.match(report.issues[0].message, /Unsupported I-shape FilletRadius/);
  assert.throws(() => resolveIfcProductMeshes(entities), /Unsupported I-shape FilletRadius/);

  const missingPlacement = entities.map((item) => item.id === 72 ? {
    ...item, attributes: { ...item.attributes, ObjectPlacement: ref(999) },
  } : item);
  assert.deepEqual(resolveIfcProductMeshesReport(missingPlacement).issues.map((issue) => issue.code),
    ["INVALID_PRODUCT"]);
});

test("mapped column applies target times inverse origin and product placement", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/round-column-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities.map((item) => item.id === 70 ? {
    ...item, attributes: { ...item.attributes, RepresentationType: { kind: "string", value: "MappedRepresentation" },
      Items: aggregate([ref(79)]) },
  } : item);
  entities.push(
    { id: 73, type: "IfcCartesianPoint", attributes: { Coordinates: aggregate([real(0), real(0), real(1)]) } },
    { id: 74, type: "IfcAxis2Placement3D", attributes: { Location: ref(73) } },
    { id: 75, type: "IfcShapeRepresentation", attributes: {
      ContextOfItems: ref(3), RepresentationIdentifier: { kind: "string", value: "Body" },
      RepresentationType: { kind: "string", value: "SweptSolid" }, Items: aggregate([ref(69)]),
    } },
    { id: 76, type: "IfcRepresentationMap", attributes: { MappingOrigin: ref(74), MappedRepresentation: ref(75) } },
    { id: 77, type: "IfcCartesianPoint", attributes: { Coordinates: aggregate([real(2), real(0), real(1)]) } },
    { id: 78, type: "IfcCartesianTransformationOperator3D", attributes: { LocalOrigin: ref(77) } },
    { id: 79, type: "IfcMappedItem", attributes: { MappingSource: ref(76), MappingTarget: ref(78) } },
  );
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  const written = writeStepFile(model, entities, { fileName: "mapped-column-building.ifc", timestamp: "2026-12-11T00:00:00" });
  assert.equal(written, await readFile(new URL("../../../fixtures/mapped-column-building.ifc", import.meta.url), "utf8"));
  const roundTrip = readStepFile(written, model).entities;
  const mapping = resolveIfcMappedItem(roundTrip, 79);
  assert.equal(mapping.representationId, 75);
  assert.deepEqual([mapping.matrix[12], mapping.matrix[13], mapping.matrix[14]], [2, 0, 0]);
  const products = resolveIfcProductMeshes(roundTrip);
  const column = products.find((item) => item.productId === 72);
  assert.equal(products.length, 9);
  assert.equal(column?.itemId, 79);
  assert.equal(column?.sourceItemId, 69);
  assert.deepEqual(column?.points[0], [6.2, -1, 0]);

  const nonuniform = roundTrip.map((item) => item.id === 78 ? {
    ...item, type: "IfcCartesianTransformationOperator3DnonUniform", attributes: {
      LocalOrigin: ref(77), Axis1: ref(80), Axis2: ref(81), Axis3: ref(82),
      Scale: real(2), Scale2: real(0.5), Scale3: real(1),
    },
  } : item);
  nonuniform.push(
    { id: 80, type: "IfcDirection", attributes: { DirectionRatios: aggregate([real(0), real(1), real(0)]) } },
    { id: 81, type: "IfcDirection", attributes: { DirectionRatios: aggregate([real(-1), real(0), real(0)]) } },
    { id: 82, type: "IfcDirection", attributes: { DirectionRatios: aggregate([real(0), real(0), real(1)]) } },
  );
  const moved = resolveIfcProductMeshes(nonuniform).find((item) => item.productId === 72);
  assert.ok(Math.abs(moved.points[0][0] - 2.5) < 1e-9);
  assert.ok(Math.abs(moved.points[0][1] - 8.4) < 1e-9);
  assert.equal(moved.points[0][2], 0);

  const reflected = [...roundTrip.map((item) => item.id === 78 ? {
    ...item, attributes: { ...item.attributes, Axis1: ref(80) },
  } : item),
    { id: 80, type: "IfcDirection", attributes: { DirectionRatios: aggregate([real(-1), real(0), real(0)]) } },
  ];
  assert.deepEqual(resolveIfcProductMeshes(reflected).find((item) => item.productId === 72)?.triangles[0], [1, 2, 3]);

  const cyclic = roundTrip.map((item) => item.id === 75 ? {
    ...item, attributes: { ...item.attributes, Items: aggregate([ref(79)]) },
  } : item);
  assert.throws(() => resolveIfcProductMeshes(cyclic), /Cyclic IfcMappedItem/);
  assert.equal(resolveIfcProductMeshesReport(cyclic).meshes.length, 8);
  assert.match(resolveIfcProductMeshesReport(cyclic).issues[0].message, /Cyclic IfcMappedItem/);
});

test("Box representation fills missing Body without duplicating detailed geometry", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/box-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "box-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const meshes = resolveIfcProductMeshes(entities);
  assert.equal(meshes.length, 8);
  assert.equal(meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0), 96);
  assert.equal(meshes.filter((mesh) => mesh.itemType === "IfcBoundingBox").length, 1);
  const roof = meshes.find((mesh) => mesh.productId === 59);
  assert.equal(roof?.sourceItemId, 62);
  assert.deepEqual(roof?.points[0], [-0.2, -0.2, 3]);
  assert.ok(roof?.points[6].every((value, index) => Math.abs(value - [8.2, 6.2, 3.3][index]) < 1e-9));
  assert.equal(roof?.closed, true);
  assert.equal(meshes.find((mesh) => mesh.productId === 24)?.sourceItemId, 21);

  const invalid = entities.map((item) => item.id === 62 ? {
    ...item, attributes: { ...item.attributes, XDim: real(0) },
  } : item);
  assert.throws(() => resolveIfcProductMeshes(invalid), /Invalid IfcBoundingBox XDim/);
  const report = resolveIfcProductMeshesReport(invalid);
  assert.equal(report.meshes.length, 7);
  assert.deepEqual(report.issues.map((issue) => [issue.productId, issue.itemId, issue.code]),
    [[59, 62, "INVALID_ITEM"]]);
});

test("circular and rectangular hollow profiles retain open cores and closed outward shells", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/hollow-column-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "hollow-column-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const meshes = resolveIfcProductMeshes(entities);
  assert.equal(meshes.length, 10);
  assert.equal(meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0), 384);
  const tube = meshes.find((mesh) => mesh.productId === 72);
  const rectangular = meshes.find((mesh) => mesh.productId === 80);
  assert.equal(tube?.triangles.length, 256);
  assert.equal(rectangular?.triangles.length, 32);
  assert.equal(tube?.closed, true);
  assert.equal(rectangular?.closed, true);
  const signedVolume = (mesh) => mesh.triangles.reduce((sum, [a, b, c]) => {
    const p = mesh.points[a - 1], q = mesh.points[b - 1], r = mesh.points[c - 1];
    return sum + (p[0] * (q[1] * r[2] - q[2] * r[1]) +
      p[1] * (q[2] * r[0] - q[0] * r[2]) +
      p[2] * (q[0] * r[1] - q[1] * r[0])) / 6;
  }, 0);
  const tubeArea = 16 * Math.sin(2 * Math.PI / 32) * (0.2 ** 2 - 0.16 ** 2);
  assert.ok(Math.abs(signedVolume(tube) - tubeArea * 4) < 1e-9);
  assert.ok(Math.abs(signedVolume(rectangular) - 0.32) < 1e-9);
  const badWall = entities.map((item) => item.id === 65 ? {
    ...item, attributes: { ...item.attributes, WallThickness: real(0.2) },
  } : item);
  assert.throws(() => resolveIfcProductMeshes(badWall), /Invalid hollow circle WallThickness/);
  const rounded = entities.map((item) => item.id === 73 ? {
    ...item, attributes: { ...item.attributes, OuterFilletRadius: real(0.02) },
  } : item);
  assert.throws(() => resolveIfcProductMeshes(rounded), /Unsupported hollow rectangle OuterFilletRadius/);
});

test("arbitrary profile with two voids keeps both holes open and a closed shell", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/void-profile-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "void-profile-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const meshes = resolveIfcProductMeshes(entities);
  assert.equal(meshes.length, 9);
  assert.equal(meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0), 140);
  const column = meshes.find((mesh) => mesh.productId === 72);
  assert.equal(column?.closed, true);
  assert.equal(column?.triangles.length, 44);
  const volume = column.triangles.reduce((sum, [a, b, c]) => {
    const p = column.points[a - 1], q = column.points[b - 1], r = column.points[c - 1];
    return sum + (p[0] * (q[1] * r[2] - q[2] * r[1]) +
      p[1] * (q[2] * r[0] - q[0] * r[2]) + p[2] * (q[0] * r[1] - q[1] * r[0])) / 6;
  }, 0);
  assert.ok(Math.abs(volume - 11.7) < 1e-9);
  const top = column.triangles.filter(([a, b, c]) =>
    [a, b, c].every((id) => Math.abs(column.points[id - 1][2] - 3) < 1e-9));
  assert.ok(top.length > 0);
  assert.ok(top.every(([a, b, c]) => {
    const x = (column.points[a - 1][0] + column.points[b - 1][0] + column.points[c - 1][0]) / 3 - 4;
    const y = (column.points[a - 1][1] + column.points[b - 1][1] + column.points[c - 1][1]) / 3 - 3;
    return !((x > -0.75 && x < -0.25 || x > 0.25 && x < 0.75) && y > -0.3 && y < 0.3 &&
      y < 0.3 - Math.abs(x < 0 ? x + 0.5 : x - 0.5) * 2.4);
  }));
  const outside = entities.map((item) => item.id === 79 ? {
    ...item, attributes: { Coordinates: aggregate([real(2), real(2)]) },
  } : item);
  assert.throws(() => resolveIfcProductMeshes(outside), /inside outer curve/);
});

test("rounded rectangle profile approximates four circular corners without square fill", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/rounded-rectangle-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "rounded-rectangle-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const meshes = resolveIfcProductMeshes(entities);
  assert.equal(meshes.length, 9);
  assert.equal(meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0), 236);
  const column = meshes.find((mesh) => mesh.productId === 72);
  assert.equal(column?.triangles.length, 140);
  assert.equal(column?.closed, true);
  const bottom = column.points.slice(0, 36);
  const area = Math.abs(bottom.reduce((sum, [x, y], index) => {
    const next = bottom[(index + 1) % bottom.length];
    return sum + x * next[1] - next[0] * y;
  }, 0)) / 2;
  const exact = 0.8 * 0.5 - (4 - Math.PI) * 0.12 ** 2;
  assert.ok(Math.abs(area - exact) < 0.0005);
  assert.ok(area < 0.8 * 0.5);
  const invalid = entities.map((item) => item.id === 65 ? {
    ...item, attributes: { ...item.attributes, RoundingRadius: real(0.26) },
  } : item);
  assert.throws(() => resolveIfcProductMeshes(invalid), /Invalid rounded rectangle RoundingRadius/);
});

test("2D mapped item composes nonuniform target and inverse source origin", () => {
  const entities = [
    { id: 1, type: "IfcCartesianPoint", attributes: { Coordinates: aggregate([real(1), real(2)]) } },
    { id: 2, type: "IfcDirection", attributes: { DirectionRatios: aggregate([real(0), real(1)]) } },
    { id: 3, type: "IfcAxis2Placement2D", attributes: { Location: ref(1), RefDirection: ref(2) } },
    { id: 4, type: "IfcShapeRepresentation", attributes: {} },
    { id: 5, type: "IfcRepresentationMap", attributes: { MappingOrigin: ref(3), MappedRepresentation: ref(4) } },
    { id: 6, type: "IfcCartesianPoint", attributes: { Coordinates: aggregate([real(4), real(5)]) } },
    { id: 7, type: "IfcDirection", attributes: { DirectionRatios: aggregate([real(0), real(-1)]) } },
    { id: 8, type: "IfcDirection", attributes: { DirectionRatios: aggregate([real(1), real(0)]) } },
    { id: 9, type: "IfcCartesianTransformationOperator2DnonUniform", attributes: {
      LocalOrigin: ref(6), Axis1: ref(7), Axis2: ref(8), Scale: real(2), Scale2: real(0.5),
    } },
    { id: 10, type: "IfcMappedItem", attributes: { MappingSource: ref(5), MappingTarget: ref(9) } },
  ];
  const mapping = resolveIfcMappedItem(entities, 10);
  assert.equal(mapping.representationId, 4);
  const apply = ([x, y, z]) => [mapping.matrix[0] * x + mapping.matrix[4] * y + mapping.matrix[12],
    mapping.matrix[1] * x + mapping.matrix[5] * y + mapping.matrix[13], z];
  assert.deepEqual(apply([1, 2, 0]), [4, 5, 0]);
  assert.deepEqual(apply([1, 3, 0]), [4, 3, 0]);
  assert.deepEqual(apply([0, 2, 0]), [4.5, 5, 0]);
  const inferredAxis = entities.map((item) => item.id === 9 ? {
    ...item, attributes: { ...item.attributes, Axis2: { kind: "null" } },
  } : item);
  assert.deepEqual(resolveIfcMappedItem(inferredAxis, 10).matrix, mapping.matrix);
  const mismatch = entities.map((item) => item.id === 3 ? {
    ...item, type: "IfcAxis2Placement3D",
  } : item);
  assert.throws(() => resolveIfcMappedItem(mismatch, 10), /Mapping dimension mismatch/);
  const nonorthogonal = entities.map((item) => item.id === 8 ? {
    ...item, attributes: { DirectionRatios: aggregate([real(1), real(1)]) },
  } : item);
  assert.throws(() => resolveIfcMappedItem(nonorthogonal, 10), /axes must be orthogonal/);
});
