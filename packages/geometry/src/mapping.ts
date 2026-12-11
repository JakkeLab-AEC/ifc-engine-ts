import type { StepValue } from "@jakkelab-aec/ifc-step-codec";
import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";
import { resolveIfcAxis2Placement2D, resolveIfcAxis2Placement3D, type Matrix4 } from "./placement.js";

function reference(byId: Map<number, StepEntity>, value: StepValue | undefined, label: string): StepEntity {
  const entity = value?.kind === "reference" ? byId.get(value.id) : undefined;
  if (!entity) throw new Error(`Expected ${label} reference`);
  return entity;
}

function triple(value: StepValue | undefined, label: string): number[] {
  if (value?.kind !== "aggregate" || value.values.length !== 3 || value.values.some((entry) =>
    (entry.kind !== "integer" && entry.kind !== "real") || !Number.isFinite(entry.value))) {
    throw new Error(`Invalid ${label}`);
  }
  return value.values.map((entry) => (entry as { value: number }).value);
}

function pair(value: StepValue | undefined, label: string): number[] {
  if (value?.kind !== "aggregate" || value.values.length !== 2 || value.values.some((entry) =>
    (entry.kind !== "integer" && entry.kind !== "real") || !Number.isFinite(entry.value))) {
    throw new Error(`Invalid ${label}`);
  }
  return value.values.map((entry) => (entry as { value: number }).value);
}

function optionalDirection(byId: Map<number, StepEntity>, value: StepValue | undefined,
  fallback: number[], label: string): number[] {
  if (!value || value.kind === "null") return fallback;
  const entity = reference(byId, value, label);
  if (entity.type.toUpperCase() !== "IFCDIRECTION") throw new Error(`Expected IfcDirection ${label}`);
  const vector = triple(entity.attributes.DirectionRatios, label);
  const length = Math.hypot(...vector);
  if (length < 1e-12) throw new Error(`Degenerate ${label}`);
  return vector.map((number) => number / length);
}

function scale(value: StepValue | undefined, fallback: number, label: string): number {
  if (!value || value.kind === "null") return fallback;
  if ((value.kind !== "real" && value.kind !== "integer") || !Number.isFinite(value.value) || value.value <= 0) {
    throw new Error(`Invalid ${label}`);
  }
  return value.value;
}

/** Multiply column-major affine matrices, applying b before a. */
export function multiplyIfcMatrices(a: Matrix4, b: Matrix4): number[] {
  const out = Array(16).fill(0);
  for (let column = 0; column < 4; column++) for (let row = 0; row < 4; row++) {
    for (let index = 0; index < 4; index++) out[column * 4 + row] += a[index * 4 + row] * b[column * 4 + index];
  }
  return out;
}

function inversePlacement(matrix: Matrix4): number[] {
  const out = [matrix[0], matrix[4], matrix[8], 0,
    matrix[1], matrix[5], matrix[9], 0,
    matrix[2], matrix[6], matrix[10], 0, 0, 0, 0, 1];
  for (let row = 0; row < 3; row++) {
    out[12 + row] = -(out[row] * matrix[12] + out[4 + row] * matrix[13] + out[8 + row] * matrix[14]);
  }
  return out;
}

/** Return target × inverse(origin) for an IFC4 2D or 3D IfcMappedItem. */
export function resolveIfcMappedItem(entities: readonly StepEntity[], itemId: number,
  index?: Map<number, StepEntity>):
  { representationId: number; matrix: Matrix4 } {
  const byId = index ?? new Map(entities.map((entity) => [entity.id, entity]));
  const item = byId.get(itemId);
  if (item?.type.toUpperCase() !== "IFCMAPPEDITEM") throw new Error(`Expected IfcMappedItem #${itemId}`);
  const source = reference(byId, item.attributes.MappingSource, "MappingSource");
  if (source.type.toUpperCase() !== "IFCREPRESENTATIONMAP") throw new Error("Expected IfcRepresentationMap");
  const origin = reference(byId, source.attributes.MappingOrigin, "MappingOrigin");
  const originType = origin.type.toUpperCase();
  if (originType !== "IFCAXIS2PLACEMENT2D" && originType !== "IFCAXIS2PLACEMENT3D") {
    throw new Error("Unsupported MappingOrigin");
  }
  const representation = reference(byId, source.attributes.MappedRepresentation, "MappedRepresentation");
  if (representation.type.toUpperCase() !== "IFCSHAPEREPRESENTATION") {
    throw new Error("Only IfcShapeRepresentation mapping is supported");
  }
  const target = reference(byId, item.attributes.MappingTarget, "MappingTarget");
  const targetType = target.type.toUpperCase();
  const is2D = targetType === "IFCCARTESIANTRANSFORMATIONOPERATOR2D" ||
    targetType === "IFCCARTESIANTRANSFORMATIONOPERATOR2DNONUNIFORM";
  if (!is2D && targetType !== "IFCCARTESIANTRANSFORMATIONOPERATOR3D" &&
    targetType !== "IFCCARTESIANTRANSFORMATIONOPERATOR3DNONUNIFORM") {
    throw new Error("Unsupported MappingTarget");
  }
  if (is2D !== (originType === "IFCAXIS2PLACEMENT2D")) throw new Error("Mapping dimension mismatch");
  const location = reference(byId, target.attributes.LocalOrigin, "LocalOrigin");
  if (location.type.toUpperCase() !== "IFCCARTESIANPOINT") throw new Error("Expected target IfcCartesianPoint");
  if (is2D) {
    const originPoint = pair(location.attributes.Coordinates, "target LocalOrigin");
    const axis = (value: StepValue | undefined, fallback: number[], label: string): number[] => {
      if (!value || value.kind === "null") return fallback;
      const direction = reference(byId, value, label);
      if (direction.type.toUpperCase() !== "IFCDIRECTION") throw new Error(`Expected IfcDirection ${label}`);
      const vector = pair(direction.attributes.DirectionRatios, label);
      const length = Math.hypot(...vector);
      if (length < 1e-12) throw new Error(`Degenerate ${label}`);
      return vector.map((number) => number / length);
    };
    let x = axis(target.attributes.Axis1, [1, 0], "Axis1");
    let y = axis(target.attributes.Axis2, [0, 1], "Axis2");
    if (target.attributes.Axis1?.kind === "reference" && target.attributes.Axis2?.kind !== "reference") {
      y = [-x[1], x[0]];
    } else if (target.attributes.Axis2?.kind === "reference" && target.attributes.Axis1?.kind !== "reference") {
      x = [y[1], -y[0]];
    }
    if (Math.abs(x[0] * y[0] + x[1] * y[1]) > 1e-6) throw new Error("MappingTarget axes must be orthogonal");
    const first = scale(target.attributes.Scale, 1, "MappingTarget Scale");
    const second = targetType.endsWith("NONUNIFORM") ?
      scale(target.attributes.Scale2, first, "MappingTarget Scale2") : first;
    const targetMatrix = [x[0] * first, x[1] * first, 0, 0,
      y[0] * second, y[1] * second, 0, 0,
      0, 0, 1, 0, originPoint[0], originPoint[1], 0, 1];
    const sourceMatrix = resolveIfcAxis2Placement2D(entities, origin.id, byId);
    return { representationId: representation.id,
      matrix: multiplyIfcMatrices(targetMatrix, inversePlacement(sourceMatrix)) };
  }
  const originPoint = triple(location.attributes.Coordinates, "target LocalOrigin");
  const x = optionalDirection(byId, target.attributes.Axis1, [1, 0, 0], "Axis1");
  const y = optionalDirection(byId, target.attributes.Axis2, [0, 1, 0], "Axis2");
  const z = optionalDirection(byId, target.attributes.Axis3, [0, 0, 1], "Axis3");
  const dot = (left: number[], right: number[]) => left.reduce((sum, number, index) => sum + number * right[index], 0);
  if (Math.abs(dot(x, y)) > 1e-6 || Math.abs(dot(y, z)) > 1e-6 || Math.abs(dot(z, x)) > 1e-6) {
    throw new Error("MappingTarget axes must be orthogonal");
  }
  const first = scale(target.attributes.Scale, 1, "MappingTarget Scale");
  const second = targetType.endsWith("NONUNIFORM") ? scale(target.attributes.Scale2, first, "MappingTarget Scale2") : first;
  const third = targetType.endsWith("NONUNIFORM") ? scale(target.attributes.Scale3, first, "MappingTarget Scale3") : first;
  const targetMatrix = [x[0] * first, x[1] * first, x[2] * first, 0,
    y[0] * second, y[1] * second, y[2] * second, 0,
    z[0] * third, z[1] * third, z[2] * third, 0,
    ...originPoint, 1];
  const sourceMatrix = resolveIfcAxis2Placement3D(entities, origin.id, byId);
  return { representationId: representation.id, matrix: multiplyIfcMatrices(targetMatrix, inversePlacement(sourceMatrix)) };
}
