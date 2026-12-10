import type { StepValue } from "@jakkelab-aec/ifc-step-codec";
import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";
import { transformTessellation, type Point3, type Triangle, type TriangleMesh } from "./index.js";
import { resolveIfcAxis2Placement2D, resolveIfcAxis2Placement3D } from "./placement.js";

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

/** Tessellate a rectangular AREA profile rotated around an in-plane IfcAxis1Placement. */
export function createIfcRectangleRevolution(entities: readonly StepEntity[], itemId: number): TriangleMesh {
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  const item = byId.get(itemId);
  if (item?.type.toUpperCase() !== "IFCREVOLVEDAREASOLID") throw new Error(`Expected IfcRevolvedAreaSolid #${itemId}`);
  const profile = referenced(byId, item.attributes.SweptArea, "IfcRectangleProfileDef");
  if (profile.attributes.ProfileType?.kind !== "enum" || profile.attributes.ProfileType.value.toUpperCase() !== "AREA") {
    throw new Error("Revolution requires AREA profile");
  }
  const width = number(profile.attributes.XDim, "rectangle XDim");
  const height = number(profile.attributes.YDim, "rectangle YDim");
  if (width <= 0 || height <= 0) throw new Error("Rectangle dimensions must be positive");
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
  const corners: Array<readonly [number, number]> = [
    [-width / 2, -height / 2], [width / 2, -height / 2],
    [width / 2, height / 2], [-width / 2, height / 2],
  ];
  const profilePosition = profile.attributes.Position;
  const matrix = profilePosition && profilePosition.kind !== "null" ?
    resolveIfcAxis2Placement2D(entities, profilePosition.kind === "reference" ? profilePosition.id : -1) : undefined;
  const outline = corners.map(([x, y]): Point3 => matrix ?
    [matrix[0] * x + matrix[4] * y + matrix[12], matrix[1] * x + matrix[5] * y + matrix[13], 0] : [x, y, 0]);
  const sides = outline.map(([x, y]) => ux * (y - origin[1]) - uy * (x - origin[0]));
  if (sides.some((side) => Math.abs(side) < 1e-9) ||
    sides.some((side) => Math.sign(side) !== Math.sign(sides[0]))) {
    throw new Error("Rectangle profile must stay on one side of revolution axis");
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
  for (let ring = 0; ring < segmentCount; ring++) {
    const next = (ring + 1) % ringCount;
    for (let edge = 0; edge < 4; edge++) {
      const a = ring * 4 + edge + 1, b = ring * 4 + (edge + 1) % 4 + 1;
      const c = next * 4 + edge + 1, d = next * 4 + (edge + 1) % 4 + 1;
      triangles.push(positiveSide ? [a, b, d] : [a, d, b],
        positiveSide ? [a, d, c] : [a, c, d]);
    }
  }
  if (!full) {
    const end = segmentCount * 4;
    triangles.push(positiveSide ? [1, 3, 2] : [1, 2, 3],
      positiveSide ? [1, 4, 3] : [1, 3, 4],
      positiveSide ? [end + 1, end + 2, end + 3] : [end + 1, end + 3, end + 2],
      positiveSide ? [end + 1, end + 3, end + 4] : [end + 1, end + 4, end + 3]);
  }
  const mesh: TriangleMesh = { points, triangles };
  const position = item.attributes.Position;
  if (!position || position.kind === "null") return mesh;
  if (position.kind !== "reference") throw new Error("Invalid revolution Position");
  return transformTessellation(mesh, { matrix: resolveIfcAxis2Placement3D(entities, position.id) });
}
