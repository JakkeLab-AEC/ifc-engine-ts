import type { StepValue } from "@jakkelab-aec/ifc-step-codec";
import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";
import type { Point3 } from "./index.js";

export type Matrix4 = readonly number[];
const identity = (): number[] => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

function lookup(byId: Map<number, StepEntity>, id: number, type: string): StepEntity {
  const entity = byId.get(id);
  if (!entity || entity.type.toUpperCase() !== type.toUpperCase()) throw new Error(`Expected ${type} #${id}`);
  return entity;
}

function reference(value: StepValue | undefined, label: string): number {
  if (value?.kind !== "reference") throw new Error(`Expected ${label} reference`);
  return value.id;
}

function numbers(value: StepValue | undefined, label: string): number[] {
  if (value?.kind !== "aggregate" || value.values.length < 2 || value.values.length > 3 ||
    value.values.some((item) => (item.kind !== "integer" && item.kind !== "real") || !Number.isFinite(item.value))) {
    throw new Error(`Invalid ${label} coordinates`);
  }
  return value.values.map((item) => (item as { value: number }).value);
}

function point(byId: Map<number, StepEntity>, id: number): Point3 {
  const values = numbers(lookup(byId, id, "IfcCartesianPoint").attributes.Coordinates, "point");
  return [values[0], values[1], values[2] ?? 0];
}

function direction(byId: Map<number, StepEntity>, id: number): Point3 {
  const values = numbers(lookup(byId, id, "IfcDirection").attributes.DirectionRatios, "direction");
  return [values[0], values[1], values[2] ?? 0];
}

function normal([x, y, z]: Point3): Point3 {
  const length = Math.hypot(x, y, z);
  if (!Number.isFinite(length) || length < 1e-12) throw new Error("Degenerate IFC placement direction");
  return [x / length, y / length, z / length];
}

function dot(a: Point3, b: Point3): number { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a: Point3, b: Point3): Point3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function axisPlacement(byId: Map<number, StepEntity>, id: number): number[] {
  const placement = byId.get(id);
  if (placement?.type.toUpperCase() === "IFCAXIS2PLACEMENT2D") {
    const location = numbers(lookup(byId, reference(placement.attributes.Location, "Location"), "IfcCartesianPoint")
      .attributes.Coordinates, "2D placement point");
    if (location.length !== 2) throw new Error("Expected 2D placement point");
    const ref = placement.attributes.RefDirection;
    const ratios = ref && ref.kind !== "null" ? numbers(lookup(byId, reference(ref, "RefDirection"), "IfcDirection")
      .attributes.DirectionRatios, "2D placement direction") : [1, 0];
    if (ratios.length !== 2) throw new Error("Expected 2D placement direction");
    const [x, y] = normal([ratios[0], ratios[1], 0]);
    return [x, y, 0, 0, -y, x, 0, 0, 0, 0, 1, 0, location[0], location[1], 0, 1];
  }
  const placement3D = lookup(byId, id, "IfcAxis2Placement3D");
  const origin = point(byId, reference(placement3D.attributes.Location, "Location"));
  const z = placement3D.attributes.Axis && placement3D.attributes.Axis.kind !== "null" ?
    normal(direction(byId, reference(placement3D.attributes.Axis, "Axis"))) : [0, 0, 1] as Point3;
  const candidate = placement3D.attributes.RefDirection && placement3D.attributes.RefDirection.kind !== "null" ?
    direction(byId, reference(placement3D.attributes.RefDirection, "RefDirection")) : [1, 0, 0] as Point3;
  const projection = dot(candidate, z);
  const x = normal([candidate[0] - projection * z[0], candidate[1] - projection * z[1], candidate[2] - projection * z[2]]);
  const y = cross(z, x);
  return [x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0,
    origin[0], origin[1], origin[2], 1];
}

/** Resolve a standalone IfcAxis2Placement3D used by a representation item. */
export function resolveIfcAxis2Placement3D(entities: readonly StepEntity[], placementId: number,
  index?: Map<number, StepEntity>): Matrix4 {
  const byId = index ?? new Map(entities.map((entity) => [entity.id, entity]));
  lookup(byId, placementId, "IfcAxis2Placement3D");
  return axisPlacement(byId, placementId);
}

/** Embed an IFC4 2D axis placement in the XY plane of a 4x4 matrix. */
export function resolveIfcAxis2Placement2D(entities: readonly StepEntity[], placementId: number,
  index?: Map<number, StepEntity>): Matrix4 {
  const byId = index ?? new Map(entities.map((entity) => [entity.id, entity]));
  lookup(byId, placementId, "IfcAxis2Placement2D");
  return axisPlacement(byId, placementId);
}

function multiply(a: Matrix4, b: Matrix4): number[] {
  const out = Array(16).fill(0);
  for (let column = 0; column < 4; column++) for (let row = 0; row < 4; row++)
    for (let k = 0; k < 4; k++) out[column * 4 + row] += a[k * 4 + row] * b[column * 4 + k];
  return out;
}

/** Build a cached IFC4 placement resolver for 2D or 3D local placement chains. */
export function createIfcPlacementResolver(entities: readonly StepEntity[]): (placementId: number) => Matrix4 {
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  const visiting = new Set<number>();
  const memo = new Map<number, number[]>();
  function resolve(id: number): number[] {
    const cached = memo.get(id);
    if (cached) return cached;
    if (visiting.has(id)) throw new Error(`Cyclic IfcLocalPlacement at #${id}`);
    visiting.add(id);
    const placement = lookup(byId, id, "IfcLocalPlacement");
    const local = axisPlacement(byId, reference(placement.attributes.RelativePlacement, "RelativePlacement"));
    const parent = placement.attributes.PlacementRelTo;
    const world = parent && parent.kind !== "null" ? multiply(resolve(reference(parent, "PlacementRelTo")), local) : multiply(identity(), local);
    visiting.delete(id);
    memo.set(id, world);
    return world;
  }
  return (placementId: number) => [...resolve(placementId)];
}

/** Resolve an IFC4 IfcLocalPlacement chain into a column-major world matrix. */
export function resolveIfcLocalPlacement(entities: readonly StepEntity[], placementId: number): Matrix4 {
  return createIfcPlacementResolver(entities)(placementId);
}

/** Return metres per project length unit for IFC4 SI and conversion-based length units. */
export function resolveIfcLengthUnitScale(entities: readonly StepEntity[]): number {
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  const projects = entities.filter((entity) => entity.type.toUpperCase() === "IFCPROJECT");
  if (projects.length !== 1) throw new Error("Expected exactly one IfcProject");
  const assignment = lookup(byId, reference(projects[0].attributes.UnitsInContext, "UnitsInContext"), "IfcUnitAssignment");
  const units = assignment.attributes.Units;
  if (units?.kind !== "aggregate") throw new Error("Expected IfcUnitAssignment.Units");
  const lengthUnits = units.values.map((item) => byId.get(reference(item, "Units item"))).filter((item) =>
    item?.attributes.UnitType?.kind === "enum" &&
    item.attributes.UnitType.value.toUpperCase() === "LENGTHUNIT");
  if (lengthUnits.length !== 1) throw new Error("Expected one length unit");
  const visiting = new Set<number>();
  function scaleOf(unit: StepEntity): number {
    if (visiting.has(unit.id)) throw new Error(`Cyclic IFC length unit at #${unit.id}`);
    visiting.add(unit.id);
    try {
      if (unit.attributes.UnitType?.kind !== "enum" || unit.attributes.UnitType.value.toUpperCase() !== "LENGTHUNIT") {
        throw new Error(`Expected length unit at #${unit.id}`);
      }
      const type = unit.type.toUpperCase();
      if (type === "IFCSIUNIT") {
        const name = unit.attributes.Name;
        if (name?.kind !== "enum" || name.value.toUpperCase() !== "METRE") throw new Error("Unsupported SI length unit");
        const prefix = unit.attributes.Prefix;
        if (!prefix || prefix.kind === "null") return 1;
        if (prefix.kind !== "enum") throw new Error("Unsupported SI prefix");
        const scales: Record<string, number> = { EXA: 1e18, PETA: 1e15, TERA: 1e12, GIGA: 1e9,
          MEGA: 1e6, KILO: 1e3, HECTO: 1e2, DECA: 1e1, DECI: 1e-1, CENTI: 1e-2,
          MILLI: 1e-3, MICRO: 1e-6, NANO: 1e-9, PICO: 1e-12, FEMTO: 1e-15, ATTO: 1e-18 };
        const scale = scales[prefix.value.toUpperCase()];
        if (!scale) throw new Error("Unsupported SI prefix " + prefix.value);
        return scale;
      }
      if (type === "IFCCONVERSIONBASEDUNIT" || type === "IFCCONVERSIONBASEDUNITWITHOFFSET") {
        const offset = unit.attributes.ConversionOffset;
        if (offset && offset.kind !== "null" &&
          ((offset.kind !== "real" && offset.kind !== "integer") || offset.value !== 0)) {
          throw new Error("Unsupported length unit conversion offset");
        }
        const factorId = reference(unit.attributes.ConversionFactor, "ConversionFactor");
        const factor = lookup(byId, factorId, "IfcMeasureWithUnit");
        const value = factor.attributes.ValueComponent;
        if (value?.kind !== "typed" || !["IFCLENGTHMEASURE", "IFCPOSITIVELENGTHMEASURE"].includes(value.type.toUpperCase()) ||
          (value.value.kind !== "real" && value.value.kind !== "integer") || !Number.isFinite(value.value.value) ||
          value.value.value <= 0) throw new Error(`Invalid length conversion factor #${factorId}`);
        const target = byId.get(reference(factor.attributes.UnitComponent, "UnitComponent"));
        if (!target) throw new Error(`Missing length conversion target #${factorId}`);
        const converted = value.value.value * scaleOf(target);
        if (!Number.isFinite(converted) || converted <= 0) throw new Error("Invalid length conversion scale");
        return converted;
      }
      throw new Error(`Unsupported length unit ${unit.type}`);
    } finally {
      visiting.delete(unit.id);
    }
  }
  return scaleOf(lengthUnits[0]!);
}
