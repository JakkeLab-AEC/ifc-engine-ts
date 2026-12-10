import type { StepValue } from "@jakkelab-aec/ifc-step-codec";
import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";
import type { Point3, Triangle, TriangleMesh } from "./index.js";
import { triangulateSimplePolygon, type Point2 } from "./polygon.js";

function ref(byId: Map<number, StepEntity>, value: StepValue | undefined, type: string): StepEntity {
  const entity = value?.kind === "reference" ? byId.get(value.id) : undefined;
  if (entity?.type.toUpperCase() !== type.toUpperCase()) throw new Error(`Expected ${type} reference`);
  return entity;
}

function list(value: StepValue | undefined, label: string): StepValue[] {
  if (value?.kind !== "aggregate" || !value.values.length) throw new Error(`Invalid ${label}`);
  return value.values;
}

function point(value: StepValue | undefined): Point3 {
  if (value?.kind !== "aggregate" || value.values.length !== 3 || value.values.some((item) =>
    (item.kind !== "real" && item.kind !== "integer") || !Number.isFinite(item.value))) {
    throw new Error("Invalid BRep point");
  }
  return value.values.map((item) => (item as { value: number }).value) as [number, number, number];
}

function triangulateShell(byId: Map<number, StepEntity>, shell: StepEntity, requireClosed: boolean): TriangleMesh {
  const points: Point3[] = [];
  const indexByPointId = new Map<number, number>();
  const triangles: Triangle[] = [];
  const edgeBalances = new Map<string, { count: number; balance: number }>();
  for (const faceValue of list(shell.attributes.CfsFaces, "CfsFaces")) {
    const face = ref(byId, faceValue, "IfcFace");
    const bounds = list(face.attributes.Bounds, `Face #${face.id} Bounds`);
    if (bounds.length !== 1) throw new Error(`Unsupported BRep face #${face.id} with inner bounds`);
    const outer = ref(byId, bounds[0], "IfcFaceOuterBound");
    const orientation = outer.attributes.Orientation;
    if (orientation?.kind !== "enum" || !["T", "F"].includes(orientation.value.toUpperCase())) {
      throw new Error(`Invalid BRep face #${face.id} orientation`);
    }
    const loop = ref(byId, outer.attributes.Bound, "IfcPolyLoop");
    const polygon = list(loop.attributes.Polygon, `PolyLoop #${loop.id}`)
      .map((value) => ref(byId, value, "IfcCartesianPoint"));
    if (polygon.length < 3 || polygon.length > 512 || new Set(polygon.map((entry) => entry.id)).size !== polygon.length) {
      throw new Error(`Invalid BRep face #${face.id} polygon`);
    }
    if (orientation.value.toUpperCase() === "F") polygon.reverse();
    const positions = polygon.map((entry) => point(entry.attributes.Coordinates));
    const normal = [0, 0, 0];
    for (let index = 0; index < positions.length; index++) {
      const a = positions[index], b = positions[(index + 1) % positions.length];
      normal[0] += (a[1] - b[1]) * (a[2] + b[2]);
      normal[1] += (a[2] - b[2]) * (a[0] + b[0]);
      normal[2] += (a[0] - b[0]) * (a[1] + b[1]);
      const first = polygon[index].id, second = polygon[(index + 1) % polygon.length].id;
      const key = `${Math.min(first, second)}:${Math.max(first, second)}`;
      const edge = edgeBalances.get(key) ?? { count: 0, balance: 0 };
      edge.count++;
      edge.balance += first < second ? 1 : -1;
      edgeBalances.set(key, edge);
    }
    const length = Math.hypot(...normal);
    if (length < 1e-12) throw new Error(`Degenerate BRep face #${face.id}`);
    const span = Math.max(1, ...[0, 1, 2].map((axis) =>
      Math.max(...positions.map((p) => p[axis])) - Math.min(...positions.map((p) => p[axis]))));
    for (const position of positions) {
      const distance = normal.reduce((sum, part, axis) =>
        sum + part * (position[axis] - positions[0][axis]), 0);
      if (Math.abs(distance) > 1e-9 * length * span) throw new Error(`Non-planar BRep face #${face.id}`);
    }
    const axis = normal.map(Math.abs).indexOf(Math.max(...normal.map(Math.abs)));
    const projected: Point2[] = positions.map((p) => axis === 0 ? [p[1], p[2]] :
      axis === 1 ? [p[2], p[0]] : [p[0], p[1]]);
    const localTriangles = triangulateSimplePolygon(projected);
    const indices = polygon.map((entry, index) => {
      const existing = indexByPointId.get(entry.id);
      if (existing) return existing;
      points.push(positions[index]);
      indexByPointId.set(entry.id, points.length);
      return points.length;
    });
    for (const triangle of localTriangles) triangles.push(triangle.map((index) => indices[index]) as [number, number, number]);
  }
  if ([...edgeBalances.values()].some((edge) => edge.count > 2 || (edge.count === 2 && edge.balance !== 0) ||
    (requireClosed && edge.count !== 2))) {
    throw new Error(`Open or inconsistently oriented BRep shell #${shell.id}`);
  }
  return { points, triangles };
}

/** Triangulate a closed IFC4 faceted BRep with one planar outer polyloop per face. */
export function createIfcFacetedBrep(entities: readonly StepEntity[], itemId: number): TriangleMesh {
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  const brep = byId.get(itemId);
  if (brep?.type.toUpperCase() !== "IFCFACETEDBREP") throw new Error(`Expected IfcFacetedBrep #${itemId}`);
  return triangulateShell(byId, ref(byId, brep.attributes.Outer, "IfcClosedShell"), true);
}

function signedVolume(mesh: TriangleMesh): number {
  return mesh.triangles.reduce((sum, [a, b, c]) => {
    const p = mesh.points[a - 1], q = mesh.points[b - 1], r = mesh.points[c - 1];
    return sum + (p[0] * (q[1] * r[2] - q[2] * r[1]) +
      p[1] * (q[2] * r[0] - q[0] * r[2]) + p[2] * (q[0] * r[1] - q[1] * r[0])) / 6;
  }, 0);
}

/** Triangulate a faceted BRep outer shell and inward-facing closed void shells. */
export function createIfcFacetedBrepWithVoids(entities: readonly StepEntity[], itemId: number): TriangleMesh {
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  const brep = byId.get(itemId);
  if (brep?.type.toUpperCase() !== "IFCFACETEDBREPWITHVOIDS") {
    throw new Error(`Expected IfcFacetedBrepWithVoids #${itemId}`);
  }
  const outerShell = ref(byId, brep.attributes.Outer, "IfcClosedShell");
  const outer = triangulateShell(byId, outerShell, true);
  if (signedVolume(outer) <= 1e-12) throw new Error(`Invalid outer BRep shell orientation #${outerShell.id}`);
  const points: Point3[] = [...outer.points], triangles: Triangle[] = [...outer.triangles];
  const used = new Set([outerShell.id]);
  const min = [0, 1, 2].map((axis) => Math.min(...outer.points.map((point) => point[axis])));
  const max = [0, 1, 2].map((axis) => Math.max(...outer.points.map((point) => point[axis])));
  for (const value of list(brep.attributes.Voids, "Voids")) {
    const shell = ref(byId, value, "IfcClosedShell");
    if (used.has(shell.id)) throw new Error(`Duplicate BRep void shell #${shell.id}`);
    used.add(shell.id);
    const voidMesh = triangulateShell(byId, shell, true);
    if (signedVolume(voidMesh) >= -1e-12) throw new Error(`Invalid void BRep shell orientation #${shell.id}`);
    if (voidMesh.points.some((point) => point.some((coordinate, axis) =>
      coordinate <= min[axis] + 1e-9 || coordinate >= max[axis] - 1e-9))) {
      throw new Error(`BRep void shell #${shell.id} exceeds outer bounds`);
    }
    const offset = points.length;
    points.push(...voidMesh.points);
    triangles.push(...voidMesh.triangles.map((triangle) =>
      triangle.map((index) => index + offset) as [number, number, number]));
  }
  return { points, triangles };
}

function createSurfaceModel(entities: readonly StepEntity[], itemId: number,
  type: "IFCFACEBASEDSURFACEMODEL" | "IFCSHELLBASEDSURFACEMODEL",
  attribute: "FbsmFaces" | "SbsmBoundary"): TriangleMesh {
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  const model = byId.get(itemId);
  if (model?.type.toUpperCase() !== type) throw new Error(`Expected ${type} #${itemId}`);
  const points: Point3[] = [], triangles: Triangle[] = [];
  for (const value of list(model.attributes[attribute], attribute)) {
    const shell = value.kind === "reference" ? byId.get(value.id) : undefined;
    const type = shell?.type.toUpperCase();
    if (!shell || (type !== "IFCOPENSHELL" && type !== "IFCCLOSEDSHELL")) {
      throw new Error("Expected IfcOpenShell or IfcClosedShell reference");
    }
    const mesh = triangulateShell(byId, shell, type === "IFCCLOSEDSHELL");
    const offset = points.length;
    points.push(...mesh.points);
    triangles.push(...mesh.triangles.map((triangle) => triangle.map((index) => index + offset) as [number, number, number]));
  }
  return { points, triangles };
}

/** Triangulate IFC4 face-based surface models with open or closed planar face sets. */
export function createIfcFaceBasedSurfaceModel(entities: readonly StepEntity[], itemId: number): TriangleMesh {
  return createSurfaceModel(entities, itemId, "IFCFACEBASEDSURFACEMODEL", "FbsmFaces");
}

/** Triangulate IFC4 shell-based surface models with open or closed planar shells. */
export function createIfcShellBasedSurfaceModel(entities: readonly StepEntity[], itemId: number): TriangleMesh {
  return createSurfaceModel(entities, itemId, "IFCSHELLBASEDSURFACEMODEL", "SbsmBoundary");
}
