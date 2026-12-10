import type { StepValue } from "@jakkelab-aec/ifc-step-codec";
import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";
import { transformTessellation, type Point3, type Triangle, type TriangleMesh } from "./index.js";
import { resolveIfcAxis2Placement2D, resolveIfcAxis2Placement3D } from "./placement.js";
import { triangulateSimplePolygon } from "./polygon.js";

function referenced(byId: Map<number, StepEntity>, value: StepValue | undefined, type: string): StepEntity {
  const item = value?.kind === "reference" ? byId.get(value.id) : undefined;
  if (item?.type.toUpperCase() !== type.toUpperCase()) throw new Error(`Expected ${type} reference`);
  return item;
}

function number(value: StepValue | undefined, label: string): number {
  if ((value?.kind !== "real" && value?.kind !== "integer") || !Number.isFinite(value.value)) {
    throw new Error(`Invalid ${label}`);
  }
  return value.value;
}

function pair(value: StepValue | undefined, size: number, label: string): number[] {
  if (value?.kind !== "aggregate" || value.values.length !== size) throw new Error(`Invalid ${label}`);
  return value.values.map((entry) => number(entry, label));
}

/** Tessellate supported closed AREA profiles around an in-plane axis. */
export function createIfcProfileRevolution(entities: readonly StepEntity[], itemId: number): TriangleMesh {
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  const item = byId.get(itemId);
  if (item?.type.toUpperCase() !== "IFCREVOLVEDAREASOLID") throw new Error(`Expected IfcRevolvedAreaSolid #${itemId}`);
  const profile = item.attributes.SweptArea?.kind === "reference" ? byId.get(item.attributes.SweptArea.id) : undefined;
  const profileType = profile?.type.toUpperCase();
  if (!profile || !["IFCRECTANGLEPROFILEDEF", "IFCCIRCLEPROFILEDEF", "IFCELLIPSEPROFILEDEF",
    "IFCARBITRARYCLOSEDPROFILEDEF"].includes(profileType!)) {
    throw new Error("Unsupported revolution profile");
  }
  if (profile.attributes.ProfileType?.kind !== "enum" || profile.attributes.ProfileType.value.toUpperCase() !== "AREA") {
    throw new Error("Revolution requires AREA profile");
  }
  const angle = number(item.attributes.Angle, "revolution Angle");
  if (angle <= 0 || angle > 2 * Math.PI + 1e-8) throw new Error("Revolution Angle must be in (0, 2π]");
  const full = Math.abs(angle - 2 * Math.PI) <= 1e-8;
  const axis = referenced(byId, item.attributes.Axis, "IfcAxis1Placement");
  const origin = pair(referenced(byId, axis.attributes.Location, "IfcCartesianPoint")
    .attributes.Coordinates, 3, "revolution axis location");
  if (Math.abs(origin[2]) > 1e-9) throw new Error("Revolution axis must lie in profile XY plane");
  const axisDirection = pair(referenced(byId, axis.attributes.Axis, "IfcDirection")
    .attributes.DirectionRatios, 3, "revolution axis direction");
  if (Math.abs(axisDirection[2]) > 1e-9) throw new Error("Revolution axis direction must lie in XY plane");
  const length = Math.hypot(axisDirection[0], axisDirection[1]);
  if (length < 1e-12) throw new Error("Degenerate revolution axis");
  const ux = axisDirection[0] / length, uy = axisDirection[1] / length;
  const corners: Array<readonly [number, number]> = profileType === "IFCRECTANGLEPROFILEDEF" ? (() => {
    const width = number(profile.attributes.XDim, "rectangle XDim");
    const height = number(profile.attributes.YDim, "rectangle YDim");
    if (width <= 0 || height <= 0) throw new Error("Rectangle dimensions must be positive");
    return [[-width / 2, -height / 2], [width / 2, -height / 2],
      [width / 2, height / 2], [-width / 2, height / 2]];
  })() : profileType === "IFCARBITRARYCLOSEDPROFILEDEF" ? (() => {
    const curve = referenced(byId, profile.attributes.OuterCurve, "IfcPolyline");
    const values = curve.attributes.Points;
    if (values?.kind !== "aggregate" || values.values.length < 4) throw new Error("Closed polyline needs at least three vertices");
    const vertices = values.values.map((value) => pair(referenced(byId, value, "IfcCartesianPoint")
      .attributes.Coordinates, 2, "revolution polyline point") as [number, number]);
    const first = vertices[0], last = vertices.at(-1)!;
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) > 1e-9) throw new Error("Revolution polyline must be closed");
    vertices.pop();
    const area2 = vertices.reduce((sum, [x, y], index) => {
      const next = vertices[(index + 1) % vertices.length];
      return sum + x * next[1] - next[0] * y;
    }, 0);
    if (area2 < 0) vertices.reverse();
    triangulateSimplePolygon(vertices);
    return vertices;
  })() : (() => {
    const radiusX = profileType === "IFCCIRCLEPROFILEDEF" ? number(profile.attributes.Radius, "circle Radius") :
      number(profile.attributes.SemiAxis1, "ellipse SemiAxis1");
    const radiusY = profileType === "IFCCIRCLEPROFILEDEF" ? radiusX :
      number(profile.attributes.SemiAxis2, "ellipse SemiAxis2");
    if (radiusX <= 0 || radiusY <= 0) throw new Error("Profile radii must be positive");
    return Array.from({ length: 24 }, (_, index) => {
      const theta = 2 * Math.PI * index / 24;
      return [radiusX * Math.cos(theta), radiusY * Math.sin(theta)] as const;
    });
  })();
  const profilePosition = profile.attributes.Position;
  const matrix = profilePosition && profilePosition.kind !== "null" ?
    resolveIfcAxis2Placement2D(entities, profilePosition.kind === "reference" ? profilePosition.id : -1) : undefined;
  const outline = corners.map(([x, y]): Point3 => matrix ?
    [matrix[0] * x + matrix[4] * y + matrix[12], matrix[1] * x + matrix[5] * y + matrix[13], 0] : [x, y, 0]);
  const sides = outline.map(([x, y]) => ux * (y - origin[1]) - uy * (x - origin[0]));
  if (sides.some((side) => Math.abs(side) < 1e-9) ||
    sides.some((side) => Math.sign(side) !== Math.sign(sides[0]))) {
    throw new Error("Profile must stay on one side of revolution axis");
  }
  const segmentCount = Math.max(8, Math.ceil(angle / (2 * Math.PI) * 32));
  const ringCount = full ? segmentCount : segmentCount + 1;
  const points: Point3[] = [];
  for (let ring = 0; ring < ringCount; ring++) {
    const theta = angle * ring / segmentCount;
    const cosine = Math.cos(theta), sine = Math.sin(theta);
    for (const [x, y] of outline) {
      const rx = x - origin[0], ry = y - origin[1];
      const along = rx * ux + ry * uy;
      const px = rx - along * ux, py = ry - along * uy;
      points.push([origin[0] + along * ux + cosine * px,
        origin[1] + along * uy + cosine * py, sine * (ux * py - uy * px)]);
    }
  }
  const triangles: Triangle[] = [];
  const positiveSide = sides[0] > 0;
  const count = outline.length;
  for (let ring = 0; ring < segmentCount; ring++) {
    const next = (ring + 1) % ringCount;
    for (let edge = 0; edge < count; edge++) {
      const a = ring * count + edge + 1, b = ring * count + (edge + 1) % count + 1;
      const c = next * count + edge + 1, d = next * count + (edge + 1) % count + 1;
      triangles.push(positiveSide ? [a, b, d] : [a, d, b],
        positiveSide ? [a, d, c] : [a, c, d]);
    }
  }
  if (!full) {
    const end = segmentCount * count;
    for (const [a, b, c] of triangulateSimplePolygon(outline.map(([x, y]) => [x, y]))) {
      triangles.push(positiveSide ? [a + 1, c + 1, b + 1] : [a + 1, b + 1, c + 1],
        positiveSide ? [end + a + 1, end + b + 1, end + c + 1] :
          [end + a + 1, end + c + 1, end + b + 1]);
    }
  }
  const mesh: TriangleMesh = { points, triangles };
  const position = item.attributes.Position;
  if (!position || position.kind === "null") return mesh;
  if (position.kind !== "reference") throw new Error("Invalid revolution Position");
  return transformTessellation(mesh, { matrix: resolveIfcAxis2Placement3D(entities, position.id) });
}

/** Compatibility helper restricted to IfcRectangleProfileDef. */
export function createIfcRectangleRevolution(entities: readonly StepEntity[], itemId: number): TriangleMesh {
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  const item = byId.get(itemId);
  if (item?.attributes.SweptArea?.kind !== "reference" ||
    byId.get(item.attributes.SweptArea.id)?.type.toUpperCase() !== "IFCRECTANGLEPROFILEDEF") {
    throw new Error("Expected IfcRectangleProfileDef");
  }
  return createIfcProfileRevolution(entities, itemId);
}
