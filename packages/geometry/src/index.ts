import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";
import type { StepValue } from "@jakkelab-aec/ifc-step-codec";
export { resolveIfcLocalPlacement, resolveIfcAxis2Placement2D, resolveIfcAxis2Placement3D,
  resolveIfcLengthUnitScale } from "./placement.js";
export { createIfcRectangleExtrusion, createIfcProfileExtrusion } from "./extrusion.js";
export { createIfcTaperedProfileExtrusion, createIfcTaperedRectangleExtrusion } from "./tapered.js";
export { createIfcProfileRevolution, createIfcRectangleRevolution } from "./revolved.js";
export { createIfcSweptDiskSolid } from "./swept-disk.js";
export { createWallWithRectangularOpening, type WallOpeningBounds } from "./wall-opening.js";
export { createIfcFacetedBrep, createIfcFacetedBrepWithVoids, createIfcFaceBasedSurfaceModel,
  createIfcShellBasedSurfaceModel } from "./brep.js";
export { createIfcBlock, createIfcRightCircularCylinder, createIfcRightCircularCone, createIfcSphere,
  createIfcRectangularPyramid, createIfcBoundingBox } from "./primitives.js";
export { resolveIfcMappedItem, multiplyIfcMatrices } from "./mapping.js";
export { resolveIfcTessellatedProducts, resolveIfcProductMeshes, resolveIfcProductMeshesReport,
  type TessellatedProduct, type IfcProductMesh, type IfcProductMeshIssue, type IfcProductMeshReport } from "./scene.js";

export type Point3 = readonly [number, number, number];
export type Triangle = readonly [number, number, number];

export interface TriangleMesh {
  /** World or local positions; indices below use IFC's 1-based convention. */
  points: readonly Point3[];
  triangles: readonly Triangle[];
}

export interface TransformOptions {
  /** Column-major affine 4x4 matrix. */
  matrix?: readonly number[];
  /** Metres per input coordinate unit. For millimetres, pass 0.001. */
  unitScale?: number;
}

export interface TessellationOptions extends TransformOptions {
  baseId: number;
  contextId: number;
  closed?: boolean;
}

const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

function checkMesh(mesh: TriangleMesh): void {
  if (!mesh.points.length || !mesh.triangles.length) throw new Error("Tessellation needs points and triangles");
  for (const point of mesh.points) {
    if (point.length !== 3 || point.some((value) => !Number.isFinite(value))) throw new Error("Invalid tessellation point");
  }
  for (const triangle of mesh.triangles) {
    if (triangle.length !== 3 || triangle.some((index) => !Number.isSafeInteger(index) || index < 1 || index > mesh.points.length) ||
      new Set(triangle).size !== 3) throw new Error("Invalid tessellation triangle");
  }
}

/** Apply an affine transform and convert coordinates to metres. Reflections flip winding. */
export function transformTessellation(mesh: TriangleMesh, options: TransformOptions = {}): TriangleMesh {
  checkMesh(mesh);
  const matrix = options.matrix ?? identity;
  const unitScale = options.unitScale ?? 1;
  if (!Number.isFinite(unitScale) || unitScale <= 0) throw new Error("Unit scale must be positive");
  if (matrix.length !== 16 || matrix.some((value) => !Number.isFinite(value)) ||
    matrix[3] !== 0 || matrix[7] !== 0 || matrix[11] !== 0 || matrix[15] !== 1) {
    throw new Error("Expected a finite affine 4x4 matrix");
  }
  const determinant = matrix[0] * (matrix[5] * matrix[10] - matrix[9] * matrix[6]) -
    matrix[4] * (matrix[1] * matrix[10] - matrix[9] * matrix[2]) +
    matrix[8] * (matrix[1] * matrix[6] - matrix[5] * matrix[2]);
  if (!Number.isFinite(determinant) || determinant === 0) throw new Error("Singular tessellation transform");
  const points: Point3[] = mesh.points.map(([x, y, z]) => [
    (matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12]) * unitScale,
    (matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13]) * unitScale,
    (matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14]) * unitScale,
  ]);
  if (points.some((point) => point.some((value) => !Number.isFinite(value)))) throw new Error("Transformed coordinate overflow");
  const triangles: Triangle[] = mesh.triangles.map(([a, b, c]) => determinant < 0 ? [a, c, b] : [a, b, c]);
  return { points, triangles };
}

/** Create point list, face set, shape representation and product definition shape. */
export function createTriangulatedRepresentation(mesh: TriangleMesh, options: TessellationOptions): StepEntity[] {
  const { baseId, contextId } = options;
  if (![baseId, contextId].every((id) => Number.isSafeInteger(id) && id > 0) || baseId + 3 > Number.MAX_SAFE_INTEGER) {
    throw new Error("Invalid tessellation entity id");
  }
  const transformed = transformTessellation(mesh, options);
  const ref = (id: number) => ({ kind: "reference" as const, id });
  const aggregate = (values: StepValue[]): StepValue => ({ kind: "aggregate", values });
  const real = (value: number) => ({ kind: "real" as const, value });
  const integer = (value: number) => ({ kind: "integer" as const, value });
  return [
    { id: baseId, type: "IfcCartesianPointList3D", attributes: {
      CoordList: aggregate(transformed.points.map((point) => aggregate(point.map(real)))),
    } },
    { id: baseId + 1, type: "IfcTriangulatedFaceSet", attributes: {
      Coordinates: ref(baseId), Closed: { kind: "enum", value: options.closed ? "T" : "F" },
      CoordIndex: aggregate(transformed.triangles.map((triangle) => aggregate(triangle.map(integer)))),
    } },
    { id: baseId + 2, type: "IfcShapeRepresentation", attributes: {
      ContextOfItems: ref(contextId), RepresentationIdentifier: { kind: "string", value: "Body" },
      RepresentationType: { kind: "string", value: "Tessellation" }, Items: aggregate([ref(baseId + 1)]),
    } },
    { id: baseId + 3, type: "IfcProductDefinitionShape", attributes: {
      Representations: aggregate([ref(baseId + 2)]),
    } },
  ];
}
