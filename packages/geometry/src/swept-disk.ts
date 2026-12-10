import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";
import type { StepValue } from "@jakkelab-aec/ifc-step-codec";
import type { Point3, Triangle, TriangleMesh } from "./index.js";

function finiteNumber(value: StepValue | undefined, label: string): number {
  if ((value?.kind !== "real" && value?.kind !== "integer") || !Number.isFinite(value.value)) {
    throw new Error(`Invalid ${label}`);
  }
  return value.value;
}

function point(byId: Map<number, StepEntity>, value: StepValue): Point3 {
  const entity = value.kind === "reference" ? byId.get(value.id) : undefined;
  if (entity?.type.toUpperCase() !== "IFCCARTESIANPOINT") throw new Error("Expected IfcCartesianPoint directrix point");
  const coords = entity.attributes.Coordinates;
  if (coords?.kind !== "aggregate" || coords.values.length !== 3) throw new Error("Swept disk needs a 3D directrix");
  return coords.values.map((component) => finiteNumber(component, "directrix coordinate")) as [number, number, number];
}

/** Tessellate a straight IFC4 swept disk, including its optional hollow core. */
export function createIfcSweptDiskSolid(entities: readonly StepEntity[], itemId: number): TriangleMesh {
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  const item = byId.get(itemId);
  if (item?.type.toUpperCase() !== "IFCSWEPTDISKSOLID") throw new Error(`Expected IfcSweptDiskSolid #${itemId}`);
  const radius = finiteNumber(item.attributes.Radius, "swept disk Radius");
  if (radius <= 0) throw new Error("Swept disk Radius must be positive");
  const innerValue = item.attributes.InnerRadius;
  const inner = innerValue && innerValue.kind !== "null" ? finiteNumber(innerValue, "swept disk InnerRadius") : 0;
  if (inner < 0 || inner >= radius || (innerValue && innerValue.kind !== "null" && inner === 0)) {
    throw new Error("Swept disk InnerRadius must be positive and smaller than Radius");
  }
  for (const label of ["StartParam", "EndParam"] as const) {
    const value = item.attributes[label];
    if (value && value.kind !== "null") throw new Error(`Unsupported swept disk ${label}`);
  }
  const directrixValue = item.attributes.Directrix;
  const directrix = directrixValue?.kind === "reference" ? byId.get(directrixValue.id) : undefined;
  if (directrix?.type.toUpperCase() !== "IFCPOLYLINE" || directrix.attributes.Points?.kind !== "aggregate" ||
    directrix.attributes.Points.values.length !== 2) {
    throw new Error("Straight swept disk requires a two-point IfcPolyline directrix");
  }
  const [start, end] = directrix.attributes.Points.values.map((value) => point(byId, value));
  const delta = end.map((coordinate, axis) => coordinate - start[axis]) as [number, number, number];
  const length = Math.hypot(...delta);
  if (!Number.isFinite(length) || length <= 1e-12) throw new Error("Degenerate swept disk directrix");
  const axis = delta.map((coordinate) => coordinate / length) as [number, number, number];
  const helper: Point3 = Math.abs(axis[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0];
  const u0: Point3 = [helper[1] * axis[2] - helper[2] * axis[1],
    helper[2] * axis[0] - helper[0] * axis[2], helper[0] * axis[1] - helper[1] * axis[0]];
  const uLength = Math.hypot(...u0);
  const u = u0.map((value) => value / uLength);
  const v = [axis[1] * u[2] - axis[2] * u[1],
    axis[2] * u[0] - axis[0] * u[2], axis[0] * u[1] - axis[1] * u[0]];
  const segments = 32;
  const points: Point3[] = [];
  const triangles: Triangle[] = [];
  const ring = (center: Point3, r: number) => {
    const first = points.length + 1;
    for (let i = 0; i < segments; i++) {
      const angle = 2 * Math.PI * i / segments;
      points.push([center[0] + r * (u[0] * Math.cos(angle) + v[0] * Math.sin(angle)),
        center[1] + r * (u[1] * Math.cos(angle) + v[1] * Math.sin(angle)),
        center[2] + r * (u[2] * Math.cos(angle) + v[2] * Math.sin(angle))]);
    }
    return first;
  };
  const outerStart = ring(start, radius), outerEnd = ring(end, radius);
  const innerStart = inner ? ring(start, inner) : 0;
  const innerEnd = inner ? ring(end, inner) : 0;
  for (let i = 0; i < segments; i++) {
    const next = (i + 1) % segments;
    const a = outerStart + i, b = outerStart + next, c = outerEnd + i, d = outerEnd + next;
    triangles.push([a, b, d], [a, d, c]);
    if (inner) {
      const e = innerStart + i, f = innerStart + next, g = innerEnd + i, h = innerEnd + next;
      triangles.push([e, h, f], [e, g, h]);
      triangles.push([a, f, b], [a, e, f], [c, d, h], [c, h, g]);
    }
  }
  if (!inner) {
    for (let i = 1; i < segments - 1; i++) {
      triangles.push([outerStart, outerStart + i + 1, outerStart + i]);
      triangles.push([outerEnd, outerEnd + i, outerEnd + i + 1]);
    }
  }
  return { points, triangles };
}
