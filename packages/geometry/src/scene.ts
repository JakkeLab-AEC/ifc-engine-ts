import type { StepValue } from "@jakkelab-aec/ifc-step-codec";
import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";
import { transformTessellation, type Point3, type Triangle } from "./index.js";
import { createIfcPlacementResolver, resolveIfcLengthUnitScale } from "./placement.js";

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

/** Resolve IFC4 direct IfcTriangulatedFaceSet items referenced by products. */
export function resolveIfcTessellatedProducts(entities: readonly StepEntity[]): TessellatedProduct[] {
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  const unitScale = resolveIfcLengthUnitScale(entities);
  const resolvePlacement = createIfcPlacementResolver(entities);
  const result: TessellatedProduct[] = [];
  for (const product of entities) {
    const representation = product.attributes.Representation;
    if (representation?.kind !== "reference") continue;
    const definition = referenced(byId, representation, "Representation");
    if (definition.type.toUpperCase() !== "IFCPRODUCTDEFINITIONSHAPE") continue;
    const placement = product.attributes.ObjectPlacement;
    if (placement && placement.kind !== "null" && placement.kind !== "reference") throw new Error("Invalid ObjectPlacement");
    const matrix = placement?.kind === "reference" ? resolvePlacement(placement.id) : identity;
    for (const shape of references(byId, definition.attributes.Representations, "Representations")) {
      if (shape.type.toUpperCase() !== "IFCSHAPEREPRESENTATION") continue;
      for (const item of references(byId, shape.attributes.Items, "Items")) {
        if (item.type.toUpperCase() !== "IFCTRIANGULATEDFACESET") continue;
        const coordinateList = referenced(byId, item.attributes.Coordinates, "Coordinates");
        if (coordinateList.type.toUpperCase() !== "IFCCARTESIANPOINTLIST3D") throw new Error("Expected IfcCartesianPointList3D");
        const rawPoints = points(coordinateList.attributes.CoordList);
        const rawTriangles = triangles(item.attributes.CoordIndex, item.attributes.PnIndex, rawPoints.length);
        const transformed = transformTessellation({ points: rawPoints, triangles: rawTriangles }, { matrix, unitScale });
        const closed = item.attributes.Closed;
        const name = product.attributes.Name;
        result.push({ productId: product.id, productType: product.type,
          name: name?.kind === "string" ? name.value : null, faceSetId: item.id,
          ...transformed, closed: closed?.kind === "enum" ? closed.value.toUpperCase() === "T" : null });
      }
    }
  }
  return result;
}
