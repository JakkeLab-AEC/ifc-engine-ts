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

const dot = (a: readonly number[], b: readonly number[]): number => a.reduce((sum, value, i) => sum + value * b[i], 0);
const cross = (a: readonly number[], b: readonly number[]): Point3 => [
  a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0],
];
const normalized = (v: readonly number[]): Point3 => {
  const length = Math.hypot(...v);
  if (!Number.isFinite(length) || length <= 1e-12) throw new Error("Degenerate swept disk directrix");
  return v.map((value) => value / length) as [number, number, number];
};

/** Tessellate a 3D polyline swept disk using shared circular rings at bends. */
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
    directrix.attributes.Points.values.length < 2 || directrix.attributes.Points.values.length > 256) {
    throw new Error("Swept disk requires a 2–256 point IfcPolyline directrix");
  }
  const centers = directrix.attributes.Points.values.map((value) => point(byId, value));
  const directions = centers.slice(1).map((end, i) =>
    normalized(end.map((coordinate, axis) => coordinate - centers[i][axis])));
  const tangents = centers.map((_, i) => {
    if (i === 0) return directions[0];
    if (i === centers.length - 1) return directions.at(-1)!;
    if (dot(directions[i - 1], directions[i]) < -0.866) {
      throw new Error(`Swept disk bend at point ${i + 1} is too sharp`);
    }
    return normalized(directions[i - 1].map((value, axis) => value + directions[i][axis]));
  });
  const helper: Point3 = Math.abs(tangents[0][2]) < 0.9 ? [0, 0, 1] : [0, 1, 0];
  const axes: Array<{ u: Point3; v: Point3 }> = [];
  let previous = normalized(cross(helper, tangents[0]));
  for (const tangent of tangents) {
    const projected = previous.map((value, axis) => value - dot(previous, tangent) * tangent[axis]);
    const u = normalized(projected);
    const v = cross(tangent, u);
    axes.push({ u, v });
    previous = u;
  }
  const segments = 32;
  const points: Point3[] = [];
  const triangles: Triangle[] = [];
  const ring = (center: Point3, r: number, u: Point3, v: Point3) => {
    const first = points.length + 1;
    for (let i = 0; i < segments; i++) {
      const angle = 2 * Math.PI * i / segments;
      points.push([center[0] + r * (u[0] * Math.cos(angle) + v[0] * Math.sin(angle)),
        center[1] + r * (u[1] * Math.cos(angle) + v[1] * Math.sin(angle)),
        center[2] + r * (u[2] * Math.cos(angle) + v[2] * Math.sin(angle))]);
    }
    return first;
  };
  const outer = centers.map((center, i) => ring(center, radius, axes[i].u, axes[i].v));
  const inside = inner ? centers.map((center, i) => ring(center, inner, axes[i].u, axes[i].v)) : [];
  for (let segment = 0; segment < centers.length - 1; segment++) {
    for (let i = 0; i < segments; i++) {
      const next = (i + 1) % segments;
      const a = outer[segment] + i, b = outer[segment] + next;
      const c = outer[segment + 1] + i, d = outer[segment + 1] + next;
      triangles.push([a, b, d], [a, d, c]);
      if (inner) {
        const e = inside[segment] + i, f = inside[segment] + next;
        const g = inside[segment + 1] + i, h = inside[segment + 1] + next;
        triangles.push([e, h, f], [e, g, h]);
      }
    }
  }
  if (inner) {
    for (let i = 0; i < segments; i++) {
      const next = (i + 1) % segments;
      const a = outer[0] + i, b = outer[0] + next;
      const e = inside[0] + i, f = inside[0] + next;
      const c = outer.at(-1)! + i, d = outer.at(-1)! + next;
      const g = inside.at(-1)! + i, h = inside.at(-1)! + next;
      triangles.push([a, f, b], [a, e, f], [c, d, h], [c, h, g]);
    }
  } else {
    for (let i = 1; i < segments - 1; i++) {
      triangles.push([outer[0], outer[0] + i + 1, outer[0] + i]);
      triangles.push([outer.at(-1)!, outer.at(-1)! + i, outer.at(-1)! + i + 1]);
    }
  }
  return { points, triangles };
}
