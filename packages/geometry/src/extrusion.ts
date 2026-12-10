import type { StepValue } from "@jakkelab-aec/ifc-step-codec";
import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";
import { transformTessellation, type Point3, type TriangleMesh } from "./index.js";
import { resolveIfcAxis2Placement3D } from "./placement.js";

function record(byId: Map<number, StepEntity>, value: StepValue | undefined, type: string): StepEntity {
  const entity = value?.kind === "reference" ? byId.get(value.id) : undefined;
  if (!entity || entity.type.toUpperCase() !== type.toUpperCase()) throw new Error(`Expected ${type} reference`);
  return entity;
}

function components(value: StepValue | undefined, size: number, label: string): number[] {
  if (value?.kind !== "aggregate" || value.values.length !== size || value.values.some((entry) =>
    (entry.kind !== "integer" && entry.kind !== "real") || !Number.isFinite(entry.value))) {
    throw new Error(`Invalid ${label}`);
  }
  return value.values.map((entry) => (entry as { value: number }).value);
}

function positive(value: StepValue | undefined, label: string): number {
  if ((value?.kind !== "real" && value?.kind !== "integer") || !Number.isFinite(value.value) || value.value <= 0) {
    throw new Error(`Invalid ${label}`);
  }
  return value.value;
}

function convexClosedPolyline(byId: Map<number, StepEntity>, curve: StepValue | undefined):
  Array<readonly [number, number]> {
  const polyline = record(byId, curve, "IfcPolyline");
  const pointsValue = polyline.attributes.Points;
  if (pointsValue?.kind !== "aggregate" || pointsValue.values.length < 4) {
    throw new Error("Closed profile requires at least three polyline vertices");
  }
  const vertices = pointsValue.values.map((point) => components(
    record(byId, point, "IfcCartesianPoint").attributes.Coordinates, 2, "polyline point"));
  const first = vertices[0];
  const last = vertices.at(-1)!;
  if (Math.hypot(first[0] - last[0], first[1] - last[1]) > 1e-9) {
    throw new Error("IfcPolyline profile must be closed");
  }
  vertices.pop();
  const area2 = vertices.reduce((sum, [x, y], index) => {
    const next = vertices[(index + 1) % vertices.length];
    return sum + x * next[1] - next[0] * y;
  }, 0);
  if (Math.abs(area2) < 1e-12) throw new Error("Degenerate polyline profile");
  if (area2 < 0) vertices.reverse();
  for (let index = 0; index < vertices.length; index++) {
    const a = vertices[index];
    const b = vertices[(index + 1) % vertices.length];
    const c = vertices[(index + 2) % vertices.length];
    const turn = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (turn <= 1e-12) throw new Error("Non-convex or degenerate polyline profile");
  }
  return vertices as Array<[number, number]>;
}

/** Tessellate IFC4 rectangle, ellipse, circle and convex polyline profile extrusions. */
export function createIfcProfileExtrusion(entities: readonly StepEntity[], itemId: number): TriangleMesh {
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  const item = byId.get(itemId);
  if (item?.type.toUpperCase() !== "IFCEXTRUDEDAREASOLID") throw new Error(`Expected IfcExtrudedAreaSolid #${itemId}`);
  const profile = item.attributes.SweptArea?.kind === "reference" ? byId.get(item.attributes.SweptArea.id) : undefined;
  const profileType = profile?.type.toUpperCase();
  if (!profile || !["IFCRECTANGLEPROFILEDEF", "IFCCIRCLEPROFILEDEF", "IFCELLIPSEPROFILEDEF",
    "IFCARBITRARYCLOSEDPROFILEDEF"].includes(profileType!)) {
    throw new Error("Unsupported extrusion profile");
  }
  if (profile.attributes.ProfileType?.kind !== "enum" || profile.attributes.ProfileType.value.toUpperCase() !== "AREA") {
    throw new Error("Extrusion requires AREA profile");
  }
  const outline: Array<readonly [number, number]> = profileType === "IFCRECTANGLEPROFILEDEF" ? (() => {
    const width = positive(profile.attributes.XDim, "rectangle XDim");
    const height = positive(profile.attributes.YDim, "rectangle YDim");
    return [[-width / 2, -height / 2], [width / 2, -height / 2],
      [width / 2, height / 2], [-width / 2, height / 2]];
  })() : profileType === "IFCCIRCLEPROFILEDEF" || profileType === "IFCELLIPSEPROFILEDEF" ? (() => {
    const radiusX = profileType === "IFCCIRCLEPROFILEDEF" ? positive(profile.attributes.Radius, "circle Radius") :
      positive(profile.attributes.SemiAxis1, "ellipse SemiAxis1");
    const radiusY = profileType === "IFCCIRCLEPROFILEDEF" ? radiusX :
      positive(profile.attributes.SemiAxis2, "ellipse SemiAxis2");
    return Array.from({ length: 32 }, (_, index) => {
      const angle = index * 2 * Math.PI / 32;
      return [radiusX * Math.cos(angle), radiusY * Math.sin(angle)];
    });
  })() : convexClosedPolyline(byId, profile.attributes.OuterCurve);
  const depth = positive(item.attributes.Depth, "extrusion Depth");
  const direction = components(record(byId, item.attributes.ExtrudedDirection, "IfcDirection")
    .attributes.DirectionRatios, 3, "extrusion direction");
  const length = Math.hypot(...direction);
  if (length < 1e-12 || Math.abs(direction[2]) < 1e-12) throw new Error("Invalid extrusion direction");
  const displacement = direction.map((component) => component * depth / length);

  let origin = [0, 0];
  let xAxis = [1, 0];
  const profilePosition = profile.attributes.Position;
  if (profilePosition && profilePosition.kind !== "null") {
    const placement = record(byId, profilePosition, "IfcAxis2Placement2D");
    origin = components(record(byId, placement.attributes.Location, "IfcCartesianPoint")
      .attributes.Coordinates, 2, "profile position");
    const reference = placement.attributes.RefDirection;
    if (reference && reference.kind !== "null") {
      const axis = components(record(byId, reference, "IfcDirection").attributes.DirectionRatios, 2, "profile direction");
      const magnitude = Math.hypot(...axis);
      if (magnitude < 1e-12) throw new Error("Invalid profile direction");
      xAxis = axis.map((component) => component / magnitude);
    }
  }
  const corners: Point3[] = outline.map(([x, y]) =>
    [origin[0] + xAxis[0] * x - xAxis[1] * y, origin[1] + xAxis[1] * x + xAxis[0] * y, 0]);
  const points: Point3[] = [...corners, ...corners.map(([x, y, z]) =>
    [x + displacement[0], y + displacement[1], z + displacement[2]] as Point3)];
  const count = corners.length;
  const triangles: Array<readonly [number, number, number]> = [];
  for (let index = 2; index < count; index++) {
    triangles.push([1, index + 1, index], [count + 1, count + index, count + index + 1]);
  }
  for (let index = 0; index < count; index++) {
    const a = index + 1;
    const b = (index + 1) % count + 1;
    triangles.push([a, b, b + count], [a, b + count, a + count]);
  }
  const mesh: TriangleMesh = { points, triangles: direction[2] > 0 ? triangles :
    triangles.map(([a, b, c]) => [a, c, b]) };
  const position = item.attributes.Position;
  if (!position || position.kind === "null") return mesh;
  if (position.kind !== "reference") throw new Error("Invalid extrusion Position");
  return transformTessellation(mesh, { matrix: resolveIfcAxis2Placement3D(entities, position.id) });
}

/** Compatibility helper restricted to IfcRectangleProfileDef. */
export function createIfcRectangleExtrusion(entities: readonly StepEntity[], itemId: number): TriangleMesh {
  const item = entities.find((entity) => entity.id === itemId);
  const sweptArea = item?.attributes.SweptArea;
  const profile = sweptArea?.kind === "reference" ?
    entities.find((entity) => entity.id === sweptArea.id) : undefined;
  if (profile?.type.toUpperCase() !== "IFCRECTANGLEPROFILEDEF") throw new Error("Expected IfcRectangleProfileDef");
  return createIfcProfileExtrusion(entities, itemId);
}
