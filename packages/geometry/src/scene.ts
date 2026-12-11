import type { StepValue } from "@jakkelab-aec/ifc-step-codec";
import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";
import { transformTessellation, type Point3, type Triangle, type TriangleMesh } from "./index.js";
import { createIfcPlacementResolver, resolveIfcLengthUnitScale } from "./placement.js";
import { createIfcProfileExtrusion } from "./extrusion.js";
import { createIfcTaperedProfileExtrusion } from "./tapered.js";
import { createIfcSweptDiskSolid } from "./swept-disk.js";
import { createIfcProfileRevolution } from "./revolved.js";
import { createIfcFaceBasedSurfaceModel, createIfcFacetedBrep, createIfcFacetedBrepWithVoids,
  createIfcShellBasedSurfaceModel } from "./brep.js";
import { createIfcBlock, createIfcRectangularPyramid, createIfcRightCircularCone,
  createIfcRightCircularCylinder, createIfcSphere, createIfcBoundingBox } from "./primitives.js";
import { multiplyIfcMatrices, resolveIfcMappedItem } from "./mapping.js";
import { triangulatePolygonWithHoles, triangulateSimplePolygon, type Point2 } from "./polygon.js";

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
  /** IFC surface colour components in the 0–1 range, when a styled item supplies shading. */
  color?: readonly [number, number, number];
  /** Per-triangle colours from IfcIndexedColourMap, aligned with triangles. */
  faceColors?: readonly (readonly [number, number, number])[];
  /** Three.js style alpha, converted from IFC Transparency (1 = clear). */
  opacity?: number;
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
  pnIndex: StepValue | undefined, coordinates: readonly Point3[], faceIndices?: number[]): Triangle[] {
  const mapped = pnIndex && pnIndex.kind !== "null" ? integers(pnIndex, "PnIndex") : null;
  const result: Triangle[] = [];
  for (const [faceIndex, face] of references(byId, value, "Faces").entries()) {
    const withVoids = face.type.toUpperCase() === "IFCINDEXEDPOLYGONALFACEWITHVOIDS";
    if (!withVoids && face.type.toUpperCase() !== "IFCINDEXEDPOLYGONALFACE") {
      throw new Error(`Unsupported polygonal face #${face.id}`);
    }
    const row = integers(face.attributes.CoordIndex, `Face #${face.id} CoordIndex`);
    const holeValue = face.attributes.InnerCoordIndices;
    if (withVoids && (holeValue?.kind !== "aggregate" || !holeValue.values.length)) {
      throw new Error(`Invalid polygonal face #${face.id} holes`);
    }
    const loops = [row, ...(withVoids ? (holeValue as { values: StepValue[] }).values.map((value) =>
      integers(value, `Face #${face.id} InnerCoordIndices`)) : [])]
      .map((loop) => loop.map((index) => mapped ? mapped[index - 1] : index));
    const indices = loops.flat();
    if (loops.some((loop) => loop.length < 3 || loop.length > 512 || new Set(loop).size !== loop.length) ||
      indices.length > 2048 || indices.some((index) => !index || index > coordinates.length) ||
      new Set(indices).size !== indices.length) {
      throw new Error(`Invalid polygonal face #${face.id} index`);
    }
    const vertices = loops[0].map((index) => coordinates[index - 1]);
    const normal = [0, 0, 0];
    for (let index = 0; index < vertices.length; index++) {
      const a = vertices[index];
      const b = vertices[(index + 1) % vertices.length];
      normal[0] += (a[1] - b[1]) * (a[2] + b[2]);
      normal[1] += (a[2] - b[2]) * (a[0] + b[0]);
      normal[2] += (a[0] - b[0]) * (a[1] + b[1]);
    }
    const size = Math.hypot(...normal);
    if (size < 1e-12) throw new Error(`Degenerate polygonal face #${face.id}`);
    const bounds = [0, 1, 2].map((axis) => vertices.map((point) => point[axis]));
    const scale = Math.max(1, ...bounds.map((values) => Math.max(...values) - Math.min(...values)));
    for (const point of indices.map((index) => coordinates[index - 1])) {
      const plane = normal[0] * (point[0] - vertices[0][0]) +
        normal[1] * (point[1] - vertices[0][1]) + normal[2] * (point[2] - vertices[0][2]);
      if (Math.abs(plane) > 1e-9 * size * scale) throw new Error(`Non-planar polygonal face #${face.id}`);
    }
    const axis = normal.map(Math.abs).indexOf(Math.max(...normal.map(Math.abs)));
    const projected = loops.map((loop): Point2[] => loop.map((index) => {
      const point = coordinates[index - 1];
      return axis === 0 ? [point[1], point[2]] : axis === 1 ? [point[2], point[0]] : [point[0], point[1]];
    }));
    const faceTriangles = withVoids ? triangulatePolygonWithHoles(projected[0], projected.slice(1)) :
      triangulateSimplePolygon(projected[0]);
    for (const triangle of faceTriangles) {
      result.push(triangle.map((index) => indices[index]) as [number, number, number]);
      faceIndices?.push(faceIndex);
    }
  }
  return result;
}

interface SurfaceAppearance { color: readonly [number, number, number]; opacity: number }

function indexedFaceColours(byId: Map<number, StepEntity>, map: StepEntity,
  triangleCount: number, faceIndices?: readonly number[]):
  { colors: Array<readonly [number, number, number]>; opacity?: number } {
  const palette = referenced(byId, map.attributes.Colours, "Colours");
  if (palette.type.toUpperCase() !== "IFCCOLOURRGBLIST" || palette.attributes.ColourList?.kind !== "aggregate") {
    throw new Error("Invalid indexed colour palette");
  }
  const colors = palette.attributes.ColourList.values.map((row) => {
    const components = numbers(row, "ColourList") as [number, number, number];
    if (components.some((value) => value < 0 || value > 1)) throw new Error("Invalid indexed colour component");
    return components;
  });
  const indices = integers(map.attributes.ColourIndex, "ColourIndex");
  const faceCount = faceIndices ? Math.max(...faceIndices) + 1 : triangleCount;
  if (indices.length !== faceCount || indices.some((index) => index > colors.length)) {
    throw new Error("Indexed colour count or index does not match triangles");
  }
  const opacity = map.attributes.Opacity;
  if (opacity && opacity.kind !== "null" &&
    ((opacity.kind !== "real" && opacity.kind !== "integer") || !Number.isFinite(opacity.value) ||
      opacity.value < 0 || opacity.value > 1)) throw new Error("Invalid indexed colour opacity");
  return { colors: (faceIndices ? faceIndices.map((index) => indices[index]) : indices)
    .map((index) => colors[index - 1]),
    ...((opacity?.kind === "real" || opacity?.kind === "integer") ? { opacity: opacity.value } : {}) };
}

function surfaceAppearances(entities: readonly StepEntity[], byId: Map<number, StepEntity>): Map<number, SurfaceAppearance> {
  const appearances = new Map<number, SurfaceAppearance>();
  for (const styled of entities) {
    if (styled.type.toUpperCase() !== "IFCSTYLEDITEM" || styled.attributes.Item?.kind !== "reference") continue;
    const styles = styled.attributes.Styles;
    if (styles?.kind !== "aggregate") continue;
    for (const entry of styles.values) {
      let style = entry.kind === "reference" ? byId.get(entry.id) : undefined;
      if (style?.type.toUpperCase() === "IFCPRESENTATIONSTYLEASSIGNMENT") {
        const nested = style.attributes.Styles;
        style = nested?.kind === "aggregate" ? nested.values
          .map((value) => value.kind === "reference" ? byId.get(value.id) : undefined)
          .find((value) => value?.type.toUpperCase() === "IFCSURFACESTYLE") : undefined;
      }
      if (style?.type.toUpperCase() !== "IFCSURFACESTYLE" || style.attributes.Styles?.kind !== "aggregate") continue;
      for (const element of style.attributes.Styles.values) {
        const shading = element.kind === "reference" ? byId.get(element.id) : undefined;
        if (!shading || !["IFCSURFACESTYLESHADING", "IFCSURFACESTYLERENDERING"].includes(shading.type.toUpperCase())) continue;
        const value = shading.attributes.SurfaceColour;
        const rgb = value?.kind === "reference" ? byId.get(value.id) : undefined;
        if (rgb?.type.toUpperCase() !== "IFCCOLOURRGB") continue;
        const components = [rgb.attributes.Red, rgb.attributes.Green, rgb.attributes.Blue];
        if (components.some((part) => (part?.kind !== "real" && part?.kind !== "integer") ||
          !Number.isFinite(part.value) || part.value < 0 || part.value > 1)) continue;
        const transparency = shading.attributes.Transparency;
        const opacity = (transparency?.kind === "real" || transparency?.kind === "integer") &&
          Number.isFinite(transparency.value) && transparency.value >= 0 && transparency.value <= 1 ?
          1 - transparency.value : 1;
        appearances.set(styled.attributes.Item.id, {
          color: components.map((part) => (part as { value: number }).value) as [number, number, number], opacity });
        break;
      }
      if (appearances.has(styled.attributes.Item.id)) break;
    }
  }
  return appearances;
}

function collectIfcProductMeshes(entities: readonly StepEntity[], tolerant: boolean): IfcProductMeshReport {
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  const appearances = surfaceAppearances(entities, byId);
  const colourMaps = new Map<number, StepEntity>();
  for (const entity of entities) if (entity.type.toUpperCase() === "IFCINDEXEDCOLOURMAP" &&
    entity.attributes.MappedTo?.kind === "reference") colourMaps.set(entity.attributes.MappedTo.id, entity);
  const unitScale = resolveIfcLengthUnitScale(entities);
  const resolvePlacement = createIfcPlacementResolver(entities);
  const result: IfcProductMeshReport = { meshes: [], issues: [] };
  const extrusionCache = new Map<number, TriangleMesh>();

  function appendItem(product: StepEntity, item: StepEntity, matrix: readonly number[],
    displayItemId: number, body: boolean, visited = new Set<number>()): void {
    const itemType = item.type.toUpperCase();
    if (itemType === "IFCCSGSOLID") {
      const primitive = referenced(byId, item.attributes.TreeRootExpression, "TreeRootExpression");
      appendItem(product, primitive, matrix, displayItemId || item.id, body, visited);
      return;
    }
    if (itemType === "IFCMAPPEDITEM") {
      if (visited.has(item.id)) throw new Error(`Cyclic IfcMappedItem at #${item.id}`);
      const nextVisited = new Set(visited);
      nextVisited.add(item.id);
      const mapped = resolveIfcMappedItem(entities, item.id, byId);
      const representation = byId.get(mapped.representationId);
      if (!representation) throw new Error(`Missing mapped representation #${mapped.representationId}`);
      const mappedMatrix = multiplyIfcMatrices(matrix, mapped.matrix);
      for (const sourceItem of references(byId, representation.attributes.Items, "Mapped Items")) {
        appendItem(product, sourceItem, mappedMatrix, displayItemId, body, nextVisited);
      }
      return;
    }
    if (!["IFCTRIANGULATEDFACESET", "IFCPOLYGONALFACESET", "IFCEXTRUDEDAREASOLID", "IFCEXTRUDEDAREASOLIDTAPERED", "IFCREVOLVEDAREASOLID", "IFCFACETEDBREP",
      "IFCFACETEDBREPWITHVOIDS",
      "IFCFACEBASEDSURFACEMODEL", "IFCSHELLBASEDSURFACEMODEL", "IFCBLOCK",
      "IFCRIGHTCIRCULARCYLINDER", "IFCRIGHTCIRCULARCONE", "IFCSPHERE", "IFCRECTANGULARPYRAMID",
      "IFCBOUNDINGBOX", "IFCSWEPTDISKSOLID"].includes(itemType)) {
      if (tolerant && body) result.issues.push({ productId: product.id, itemId: displayItemId,
        code: "UNSUPPORTED_ITEM", message: `Unsupported ${item.type} body item` });
      return;
    }
    let raw;
    const polygonFaceIndices: number[] = [];
    if (itemType === "IFCEXTRUDEDAREASOLID") {
      raw = extrusionCache.get(item.id);
      if (!raw) {
        raw = createIfcProfileExtrusion(entities, item.id, byId);
        extrusionCache.set(item.id, raw);
      }
    } else if (itemType === "IFCEXTRUDEDAREASOLIDTAPERED") {
      raw = createIfcTaperedProfileExtrusion(entities, item.id);
    } else if (itemType === "IFCREVOLVEDAREASOLID") {
      raw = createIfcProfileRevolution(entities, item.id);
    } else if (itemType === "IFCSWEPTDISKSOLID") {
      raw = createIfcSweptDiskSolid(entities, item.id);
    } else if (itemType === "IFCFACETEDBREP") {
      raw = createIfcFacetedBrep(entities, item.id);
    } else if (itemType === "IFCFACETEDBREPWITHVOIDS") {
      raw = createIfcFacetedBrepWithVoids(entities, item.id);
    } else if (itemType === "IFCFACEBASEDSURFACEMODEL") {
      raw = createIfcFaceBasedSurfaceModel(entities, item.id);
    } else if (itemType === "IFCSHELLBASEDSURFACEMODEL") {
      raw = createIfcShellBasedSurfaceModel(entities, item.id);
    } else if (itemType === "IFCBLOCK") {
      raw = createIfcBlock(entities, item.id);
    } else if (itemType === "IFCBOUNDINGBOX") {
      raw = createIfcBoundingBox(entities, item.id);
    } else if (itemType === "IFCRIGHTCIRCULARCYLINDER") {
      raw = createIfcRightCircularCylinder(entities, item.id);
    } else if (itemType === "IFCRIGHTCIRCULARCONE") {
      raw = createIfcRightCircularCone(entities, item.id);
    } else if (itemType === "IFCSPHERE") {
      raw = createIfcSphere(entities, item.id);
    } else if (itemType === "IFCRECTANGULARPYRAMID") {
      raw = createIfcRectangularPyramid(entities, item.id);
    } else {
      const coordinateList = referenced(byId, item.attributes.Coordinates, "Coordinates");
      if (coordinateList.type.toUpperCase() !== "IFCCARTESIANPOINTLIST3D") throw new Error("Expected IfcCartesianPointList3D");
      const rawPoints = points(coordinateList.attributes.CoordList);
      raw = { points: rawPoints, triangles: itemType === "IFCPOLYGONALFACESET" ?
        polygonTriangles(byId, item.attributes.Faces, item.attributes.PnIndex, rawPoints, polygonFaceIndices) :
        triangles(item.attributes.CoordIndex, item.attributes.PnIndex, rawPoints.length) };
    }
    const transformed = transformTessellation(raw, { matrix, unitScale });
    const closed = item.attributes.Closed;
    const name = product.attributes.Name;
    const appearance = appearances.get(item.id) ?? appearances.get(displayItemId);
    const indexed = ["IFCTRIANGULATEDFACESET", "IFCPOLYGONALFACESET"].includes(itemType) && colourMaps.has(item.id) ?
      indexedFaceColours(byId, colourMaps.get(item.id)!, transformed.triangles.length,
        itemType === "IFCPOLYGONALFACESET" ? polygonFaceIndices : undefined) : undefined;
    result.meshes.push({ productId: product.id, productType: product.type,
      name: name?.kind === "string" ? name.value : null, itemId: displayItemId, itemType: item.type,
      sourceItemId: item.id, ...transformed, closed: ["IFCEXTRUDEDAREASOLID", "IFCEXTRUDEDAREASOLIDTAPERED", "IFCREVOLVEDAREASOLID", "IFCFACETEDBREP",
        "IFCFACETEDBREPWITHVOIDS", "IFCBLOCK",
        "IFCRIGHTCIRCULARCYLINDER", "IFCRIGHTCIRCULARCONE", "IFCSPHERE",
        "IFCRECTANGULARPYRAMID", "IFCBOUNDINGBOX", "IFCSWEPTDISKSOLID"].includes(itemType) ? true :
        closed?.kind === "enum" ? closed.value.toUpperCase() === "T" : null,
      ...(appearance ?? {}), ...(indexed ? { faceColors: indexed.colors } : {}),
      ...(indexed?.opacity !== undefined ? { opacity: indexed.opacity } : {}) });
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
    const boxShapes: StepEntity[] = [];
    for (const shape of references(byId, definition.attributes.Representations, "Representations")) {
      if (shape.type.toUpperCase() !== "IFCSHAPEREPRESENTATION") continue;
      const identifier = shape.attributes.RepresentationIdentifier;
      if (identifier?.kind === "string" && identifier.value.toUpperCase() === "BOX") {
        boxShapes.push(shape);
        continue;
      }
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
    if (!result.meshes.some((mesh) => mesh.productId === product.id)) {
      for (const shape of boxShapes) {
        for (const item of references(byId, shape.attributes.Items, "Box Items")) {
          if (item.type.toUpperCase() !== "IFCBOUNDINGBOX") continue;
          try {
            appendItem(product, item, matrix, item.id, false);
          } catch (error) {
            if (!tolerant) throw error;
            result.issues.push({ productId: product.id, itemId: item.id, code: "INVALID_ITEM",
              message: error instanceof Error ? error.message : String(error) });
          }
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

/** Resolve supported IFC4 face sets, faceted BReps and profile extrusions. */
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
    .filter((item) => !["IFCEXTRUDEDAREASOLID", "IFCEXTRUDEDAREASOLIDTAPERED", "IFCREVOLVEDAREASOLID", "IFCFACETEDBREP", "IFCFACETEDBREPWITHVOIDS",
      "IFCFACEBASEDSURFACEMODEL",
      "IFCSHELLBASEDSURFACEMODEL", "IFCBLOCK", "IFCRIGHTCIRCULARCYLINDER", "IFCRIGHTCIRCULARCONE",
      "IFCSPHERE", "IFCRECTANGULARPYRAMID", "IFCBOUNDINGBOX", "IFCSWEPTDISKSOLID"]
      .includes(item.itemType.toUpperCase()))
    .map(({ itemId: _itemId, itemType: _itemType, sourceItemId, ...item }) =>
      ({ ...item, faceSetId: sourceItemId }));
}
