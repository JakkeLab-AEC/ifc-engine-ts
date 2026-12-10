import type { StepValue } from "@jakkelab-aec/ifc-step-codec";
import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";
import { transformTessellation, type Point3, type Triangle } from "./index.js";
import { createIfcPlacementResolver, resolveIfcLengthUnitScale } from "./placement.js";
import { createIfcProfileExtrusion } from "./extrusion.js";
import { multiplyIfcMatrices, resolveIfcMappedItem } from "./mapping.js";

export interface TessellatedProduct {
  productId: number;
  productType: string;
  name: string | null;
  faceSetId: number;
  /** World coordinates in metres, after product placement and project SI length unit. */
  points: readonly Point3[];
  triangles: readonly Triangle[];
  closed: boolean | null;
}

export interface IfcProductMesh extends Omit<TessellatedProduct, "faceSetId"> {
  itemId: number;
  itemType: string;
  /** Original geometry item when itemId points to an IfcMappedItem. */
  sourceItemId: number;
}

export interface IfcProductMeshIssue {
  productId: number;
  itemId?: number;
  code: "INVALID_PRODUCT" | "INVALID_ITEM" | "UNSUPPORTED_ITEM";
  message: string;
}

export interface IfcProductMeshReport {
  meshes: IfcProductMesh[];
  issues: IfcProductMeshIssue[];
}

const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

function referenced(byId: Map<number, StepEntity>, value: StepValue | undefined, label: string): StepEntity {
  if (value?.kind !== "reference") throw new Error(`Expected ${label} reference`);
  const entity = byId.get(value.id);
  if (!entity) throw new Error(`Missing ${label} #${value.id}`);
  return entity;
}

function references(byId: Map<number, StepEntity>, value: StepValue | undefined, label: string): StepEntity[] {
  if (value?.kind !== "aggregate") throw new Error(`Expected ${label} aggregate`);
  return value.values.map((item) => referenced(byId, item, label));
}

function numbers(value: StepValue | undefined, label: string): number[] {
  if (value?.kind !== "aggregate" || value.values.length !== 3 ||
    value.values.some((item) => (item.kind !== "integer" && item.kind !== "real") || !Number.isFinite(item.value))) {
    throw new Error(`Invalid ${label} triple`);
  }
  return value.values.map((item) => (item as { value: number }).value);
}

function points(value: StepValue | undefined): Point3[] {
  if (value?.kind !== "aggregate" || !value.values.length) throw new Error("Invalid CoordList");
  return value.values.map((item) => numbers(item, "CoordList") as [number, number, number]);
}

function integers(value: StepValue | undefined, label: string): number[] {
  if (value?.kind !== "aggregate" || !value.values.length ||
    value.values.some((item) => item.kind !== "integer" || !Number.isSafeInteger(item.value) || item.value < 1)) {
    throw new Error(`Invalid ${label}`);
  }
  return value.values.map((item) => (item as { value: number }).value);
}

function triangles(value: StepValue | undefined, pnIndex: StepValue | undefined, pointCount: number): Triangle[] {
  if (value?.kind !== "aggregate" || !value.values.length) throw new Error("Invalid CoordIndex");
  const mapped = pnIndex && pnIndex.kind !== "null" ? integers(pnIndex, "PnIndex") : null;
  return value.values.map((item) => {
    const row = integers(item, "CoordIndex row");
    if (row.length !== 3) throw new Error("CoordIndex row must contain three points");
    const result = row.map((index) => mapped ? mapped[index - 1] : index);
    if (result.some((index) => !index || index > pointCount)) throw new Error("CoordIndex outside point list");
    return result as [number, number, number];
  });
}

function polygonTriangles(byId: Map<number, StepEntity>, value: StepValue | undefined,
  pnIndex: StepValue | undefined, coordinates: readonly Point3[]): Triangle[] {
  const mapped = pnIndex && pnIndex.kind !== "null" ? integers(pnIndex, "PnIndex") : null;
  const result: Triangle[] = [];
  for (const face of references(byId, value, "Faces")) {
    if (face.type.toUpperCase() !== "IFCINDEXEDPOLYGONALFACE") {
      throw new Error(`Unsupported polygonal face #${face.id}`);
    }
    const row = integers(face.attributes.CoordIndex, `Face #${face.id} CoordIndex`);
    const indices = row.map((index) => mapped ? mapped[index - 1] : index);
    if (indices.length < 3 || indices.some((index) => !index || index > coordinates.length) ||
      new Set(indices).size !== indices.length) {
      throw new Error(`Invalid polygonal face #${face.id} index`);
    }
    const [origin, second, third] = indices.slice(0, 3).map((index) => coordinates[index - 1]);
    const edge = [second[0] - origin[0], second[1] - origin[1], second[2] - origin[2]];
    const next = [third[0] - second[0], third[1] - second[1], third[2] - second[2]];
    const normal = [edge[1] * next[2] - edge[2] * next[1],
      edge[2] * next[0] - edge[0] * next[2], edge[0] * next[1] - edge[1] * next[0]];
    const size = Math.hypot(...normal);
    if (size < 1e-12) throw new Error(`Degenerate polygonal face #${face.id}`);
    const scale = Math.max(1, ...indices.map((index) => Math.hypot(...coordinates[index - 1])));
    for (let index = 0; index < indices.length; index++) {
      const a = coordinates[indices[index] - 1];
      const b = coordinates[indices[(index + 1) % indices.length] - 1];
      const c = coordinates[indices[(index + 2) % indices.length] - 1];
      const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const bc = [c[0] - b[0], c[1] - b[1], c[2] - b[2]];
      const turn = normal[0] * (ab[1] * bc[2] - ab[2] * bc[1]) +
        normal[1] * (ab[2] * bc[0] - ab[0] * bc[2]) +
        normal[2] * (ab[0] * bc[1] - ab[1] * bc[0]);
      const plane = normal[0] * (a[0] - origin[0]) + normal[1] * (a[1] - origin[1]) + normal[2] * (a[2] - origin[2]);
      if (turn <= 1e-12 * size * scale || Math.abs(plane) > 1e-9 * size * scale) {
        throw new Error(`Non-convex or non-planar polygonal face #${face.id}`);
      }
    }
    for (let index = 1; index < indices.length - 1; index++) {
      result.push([indices[0], indices[index], indices[index + 1]]);
    }
  }
  return result;
}

function collectIfcProductMeshes(entities: readonly StepEntity[], tolerant: boolean): IfcProductMeshReport {
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  const unitScale = resolveIfcLengthUnitScale(entities);
  const resolvePlacement = createIfcPlacementResolver(entities);
  const result: IfcProductMeshReport = { meshes: [], issues: [] };

  function appendItem(product: StepEntity, item: StepEntity, matrix: readonly number[],
    displayItemId: number, body: boolean, visited = new Set<number>()): void {
    const itemType = item.type.toUpperCase();
    if (itemType === "IFCMAPPEDITEM") {
      if (visited.has(item.id)) throw new Error(`Cyclic IfcMappedItem at #${item.id}`);
      const nextVisited = new Set(visited);
      nextVisited.add(item.id);
      const mapped = resolveIfcMappedItem(entities, item.id);
      const representation = byId.get(mapped.representationId);
      if (!representation) throw new Error(`Missing mapped representation #${mapped.representationId}`);
      const mappedMatrix = multiplyIfcMatrices(matrix, mapped.matrix);
      for (const sourceItem of references(byId, representation.attributes.Items, "Mapped Items")) {
        appendItem(product, sourceItem, mappedMatrix, displayItemId, body, nextVisited);
      }
      return;
    }
    if (!["IFCTRIANGULATEDFACESET", "IFCPOLYGONALFACESET", "IFCEXTRUDEDAREASOLID"].includes(itemType)) {
      if (tolerant && body) result.issues.push({ productId: product.id, itemId: displayItemId,
        code: "UNSUPPORTED_ITEM", message: `Unsupported ${item.type} body item` });
      return;
    }
    let raw;
    if (itemType === "IFCEXTRUDEDAREASOLID") {
      raw = createIfcProfileExtrusion(entities, item.id);
    } else {
      const coordinateList = referenced(byId, item.attributes.Coordinates, "Coordinates");
      if (coordinateList.type.toUpperCase() !== "IFCCARTESIANPOINTLIST3D") throw new Error("Expected IfcCartesianPointList3D");
      const rawPoints = points(coordinateList.attributes.CoordList);
      raw = { points: rawPoints, triangles: itemType === "IFCPOLYGONALFACESET" ?
        polygonTriangles(byId, item.attributes.Faces, item.attributes.PnIndex, rawPoints) :
        triangles(item.attributes.CoordIndex, item.attributes.PnIndex, rawPoints.length) };
    }
    const transformed = transformTessellation(raw, { matrix, unitScale });
    const closed = item.attributes.Closed;
    const name = product.attributes.Name;
    result.meshes.push({ productId: product.id, productType: product.type,
      name: name?.kind === "string" ? name.value : null, itemId: displayItemId, itemType: item.type,
      sourceItemId: item.id, ...transformed, closed: itemType === "IFCEXTRUDEDAREASOLID" ? true :
        closed?.kind === "enum" ? closed.value.toUpperCase() === "T" : null });
  }

  for (const product of entities) {
    const representation = product.attributes.Representation;
    if (representation?.kind !== "reference") continue;
    try {
    const definition = referenced(byId, representation, "Representation");
    if (definition.type.toUpperCase() !== "IFCPRODUCTDEFINITIONSHAPE") continue;
    const placement = product.attributes.ObjectPlacement;
    if (placement && placement.kind !== "null" && placement.kind !== "reference") throw new Error("Invalid ObjectPlacement");
    const matrix = placement?.kind === "reference" ? resolvePlacement(placement.id) : identity;
    for (const shape of references(byId, definition.attributes.Representations, "Representations")) {
      if (shape.type.toUpperCase() !== "IFCSHAPEREPRESENTATION") continue;
      for (const item of references(byId, shape.attributes.Items, "Items")) {
        const body = shape.attributes.RepresentationIdentifier?.kind === "string" &&
          shape.attributes.RepresentationIdentifier.value.toUpperCase() === "BODY";
        try {
          appendItem(product, item, matrix, item.id, body);
        } catch (error) {
          if (!tolerant) throw error;
          result.issues.push({ productId: product.id, itemId: item.id, code: "INVALID_ITEM",
            message: error instanceof Error ? error.message : String(error) });
        }
      }
    }
    } catch (error) {
      if (!tolerant) throw error;
      result.issues.push({ productId: product.id, code: "INVALID_PRODUCT",
        message: error instanceof Error ? error.message : String(error) });
    }
  }
  return result;
}

/** Resolve supported IFC4 direct face sets and profile extrusions; throw on malformed supported items. */
export function resolveIfcProductMeshes(entities: readonly StepEntity[]): IfcProductMesh[] {
  return collectIfcProductMeshes(entities, false).meshes;
}

/** Keep valid meshes when one product or Body item is unsupported or malformed. */
export function resolveIfcProductMeshesReport(entities: readonly StepEntity[]): IfcProductMeshReport {
  return collectIfcProductMeshes(entities, true);
}

/** Kept for the tessellation-only API; use resolveIfcProductMeshes for solids too. */
export function resolveIfcTessellatedProducts(entities: readonly StepEntity[]): TessellatedProduct[] {
  return resolveIfcProductMeshes(entities)
    .filter((item) => item.itemType.toUpperCase() !== "IFCEXTRUDEDAREASOLID")
    .map(({ itemId: _itemId, itemType: _itemType, sourceItemId, ...item }) =>
      ({ ...item, faceSetId: sourceItemId }));
}
