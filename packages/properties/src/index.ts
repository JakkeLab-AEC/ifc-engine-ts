import type { StepValue } from "@jakkelab-aec/ifc-step-codec";
import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";
export { readIfcProductProperties, createIfcPropertyReadIndex } from "./read.js";
export type { IfcProductProperties, IfcPropertySet, IfcPropertyEntry, IfcPropertyReadIndex } from "./read.js";
export { readIfcProductMaterials } from "./materials.js";
export type { IfcProductMaterials, IfcMaterialAssignment, IfcMaterialPart } from "./materials.js";
export { createMaterialEntities } from "./material-write.js";
export type { MaterialEntitiesOptions } from "./material-write.js";
export { createMaterialLayerSetEntities } from "./material-layer-write.js";
export type { MaterialLayerSpec, MaterialLayerSetOptions } from "./material-layer-write.js";
export { createMaterialListEntities } from "./material-list-write.js";
export type { MaterialListOptions } from "./material-list-write.js";
export { createMaterialConstituentSetEntities } from "./material-constituent-write.js";
export type { MaterialConstituentSpec, MaterialConstituentSetOptions } from "./material-constituent-write.js";
export { createMaterialProfileSetEntities } from "./material-profile-write.js";
export type { MaterialProfileSpec, MaterialProfileSetOptions } from "./material-profile-write.js";
export { readIfcProductClassifications } from "./classifications.js";
export type { IfcProductClassifications, IfcClassificationAssignment } from "./classifications.js";
export { createClassificationEntities } from "./classification-write.js";
export type { ClassificationCodeSpec, ClassificationEntitiesOptions } from "./classification-write.js";
export { readIfcProductDocuments } from "./documents.js";
export type { IfcProductDocuments, IfcDocumentAssignment } from "./documents.js";
export { createDocumentEntities } from "./document-write.js";
export type { DocumentEntitiesOptions } from "./document-write.js";

export type PropertyValue =
  | { kind: "label" | "text"; value: string }
  | { kind: "boolean"; value: boolean }
  | { kind: "integer" | "real" | "length" | "area" | "volume"; value: number };

export type PropertyDefinition = PropertyValue
  | { kind: "reference"; targetId: number; usageName?: string }
  | { kind: "complex"; usageName: string; properties: readonly PropertySpec[] }
  | { kind: "list"; values: readonly PropertyValue[]; unitId?: number }
  | { kind: "enumerated"; values: readonly PropertyValue[]; allowedValues: readonly PropertyValue[];
      enumerationName: string; unitId?: number }
  | { kind: "bounded"; lower?: PropertyValue; upper?: PropertyValue; setPoint?: PropertyValue; unitId?: number }
  | { kind: "table"; definingValues: readonly PropertyValue[]; definedValues: readonly PropertyValue[];
      expression?: string; definingUnitId?: number; definedUnitId?: number;
      curveInterpolation?: "LINEAR" | "LOG_LINEAR" | "LOG_LOG" | "NOTDEFINED" };

export interface PropertySpec {
  name: string;
  value: PropertyDefinition;
  description?: string;
}

interface QuantityBase {
  name: string;
  description?: string;
}

export type QuantitySpec = QuantityBase & (
  { kind: "length" | "area" | "volume" | "count" | "weight" | "time"; value: number;
    /** Optional IfcNamedUnit; omit to use project units. */ unitId?: number }
  | { kind: "complex"; discrimination: string; quality?: string; usage?: string;
      quantities: readonly QuantitySpec[] }
);

interface SetOptions {
  baseId: number;
  name: string;
  targetIds: readonly number[];
  setGlobalId: string;
  relationGlobalId: string;
}

export interface PropertySetOptions extends SetOptions { properties: readonly PropertySpec[]; }
export interface ElementQuantityOptions extends SetOptions { quantities: readonly QuantitySpec[]; methodOfMeasurement?: string; }

const ref = (id: number): StepValue => ({ kind: "reference", id });
const str = (value: string): StepValue => ({ kind: "string", value });
const list = (values: StepValue[]): StepValue => ({ kind: "aggregate", values });

function checkName(name: string, label: string): void {
  if (!name.trim() || name.length > 255) throw new Error(`Invalid ${label} name`);
}

function checkId(id: number): void {
  if (!Number.isSafeInteger(id) || id < 1) throw new Error("Invalid IFC entity id");
}

function checkOptions(options: SetOptions, count: number): void {
  checkId(options.baseId);
  if (!Number.isSafeInteger(count) || count < 1 || options.baseId + count + 1 > Number.MAX_SAFE_INTEGER) {
    throw new Error("Invalid property or quantity count");
  }
  checkName(options.name, "set");
  if (!options.targetIds.length || new Set(options.targetIds).size !== options.targetIds.length) {
    throw new Error("Target objects must be nonempty and unique");
  }
  options.targetIds.forEach(checkId);
  for (const guid of [options.setGlobalId, options.relationGlobalId]) {
    if (!/^[0-3][0-9A-Za-z_$]{21}$/.test(guid)) throw new Error("Invalid IFC GlobalId");
  }
  if (options.setGlobalId === options.relationGlobalId) throw new Error("Duplicate IFC GlobalId");
}

function relation(id: number, targetIds: readonly number[], setId: number, globalId: string): StepEntity {
  return { id, type: "IfcRelDefinesByProperties", attributes: {
    GlobalId: str(globalId), RelatedObjects: list(targetIds.map(ref)), RelatingPropertyDefinition: ref(setId),
  } };
}

function nominalValue(value: PropertyValue): StepValue {
  const type = {
    label: "IfcLabel", text: "IfcText", boolean: "IfcBoolean", integer: "IfcInteger",
    real: "IfcReal", length: "IfcLengthMeasure", area: "IfcAreaMeasure", volume: "IfcVolumeMeasure",
  }[value.kind];
  if (value.kind === "label" || value.kind === "text") {
    if (value.kind === "label" && value.value.length > 255) throw new Error("IfcLabel exceeds 255 characters");
    return { kind: "typed", type, value: str(value.value) };
  }
  if (value.kind === "boolean") {
    return { kind: "typed", type, value: { kind: "enum", value: value.value ? "T" : "F" } };
  }
  if (typeof value.value !== "number" || !Number.isFinite(value.value) ||
    (value.kind === "integer" && !Number.isSafeInteger(value.value))) {
    throw new Error("Invalid property number");
  }
  return { kind: "typed", type, value: { kind: value.kind === "integer" ? "integer" : "real", value: value.value } };
}

function valueList(values: readonly PropertyValue[], label: string): StepValue {
  if (!values.length) throw new Error(`${label} must contain at least one value`);
  const kind = values[0].kind;
  if (values.some((value) => value.kind !== kind)) throw new Error(`${label} must use one IFC value type`);
  return list(values.map(nominalValue));
}

/** Create supported IFC4 properties, one Pset and its relation. */
export function createPropertySetEntities(options: PropertySetOptions): StepEntity[] {
  function countProperties(specs: readonly PropertySpec[]): number {
    return specs.reduce((count, spec) => count + 1 +
      (spec.value.kind === "enumerated" ? 1 : spec.value.kind === "complex" ? countProperties(spec.value.properties) : 0), 0);
  }
  checkOptions(options, countProperties(options.properties));
  const entities: StepEntity[] = [];
  function appendProperties(specs: readonly PropertySpec[]): number[] {
    const names = new Set<string>();
    const propertyIds: number[] = [];
    for (const spec of specs) {
    checkName(spec.name, "property");
    if (names.has(spec.name)) throw new Error("Duplicate property name " + spec.name);
    names.add(spec.name);
    const id = options.baseId + entities.length;
    propertyIds.push(id);
    const attributes: Record<string, StepValue> = { Name: str(spec.name) };
    if (spec.description !== undefined) attributes.Description = str(spec.description);
    if (spec.value.kind === "complex") {
      checkName(spec.value.usageName, "complex usage");
      if (!spec.value.properties.length) throw new Error("Complex property needs at least one member");
      entities.push({ id, type: "IfcComplexProperty", attributes });
      attributes.UsageName = str(spec.value.usageName);
      attributes.HasProperties = list(appendProperties(spec.value.properties).map(ref));
    } else if (spec.value.kind === "reference") {
      checkId(spec.value.targetId);
      if (spec.value.usageName !== undefined) {
        if (!spec.value.usageName.trim()) throw new Error("Invalid property reference usage name");
        attributes.UsageName = str(spec.value.usageName);
      }
      attributes.PropertyReference = ref(spec.value.targetId);
      entities.push({ id, type: "IfcPropertyReferenceValue", attributes });
    } else if (spec.value.kind === "list") {
      attributes.ListValues = valueList(spec.value.values, "Property list");
      if (spec.value.unitId !== undefined) {
        checkId(spec.value.unitId);
        attributes.Unit = ref(spec.value.unitId);
      }
      entities.push({ id, type: "IfcPropertyListValue", attributes });
    } else if (spec.value.kind === "enumerated") {
      checkName(spec.value.enumerationName, "enumeration");
      const allowed = valueList(spec.value.allowedValues, "Enumeration allowed values");
      const selected = valueList(spec.value.values, "Enumeration selected values");
      const allowedValues = (allowed as { values: StepValue[] }).values;
      if (new Set(allowedValues.map((value) => JSON.stringify(value))).size !== allowedValues.length) {
        throw new Error("Duplicate enumeration allowed value");
      }
      if ((selected as { values: StepValue[] }).values.some((value) =>
        !allowedValues.some((candidate) => JSON.stringify(candidate) === JSON.stringify(value)))) {
        throw new Error("Selected enumeration value is outside allowed values");
      }
      const enumerationId = id + 1;
      attributes.EnumerationValues = selected;
      attributes.EnumerationReference = ref(enumerationId);
      entities.push({ id, type: "IfcPropertyEnumeratedValue", attributes });
      const enumerationAttributes: Record<string, StepValue> = {
        Name: str(spec.value.enumerationName), EnumerationValues: allowed,
      };
      if (spec.value.unitId !== undefined) {
        checkId(spec.value.unitId);
        enumerationAttributes.Unit = ref(spec.value.unitId);
      }
      entities.push({ id: enumerationId, type: "IfcPropertyEnumeration", attributes: enumerationAttributes });
    } else if (spec.value.kind === "table") {
      const { definingValues, definedValues, definingUnitId, definedUnitId, expression, curveInterpolation } = spec.value;
      if (definingValues.length !== definedValues.length) throw new Error("Property table columns must have equal length");
      const defining = valueList(definingValues, "Table defining values");
      const defined = valueList(definedValues, "Table defined values");
      if (new Set((defining as { values: StepValue[] }).values.map((value) => JSON.stringify(value))).size !== definingValues.length) {
        throw new Error("Duplicate table defining value");
      }
      attributes.DefiningValues = defining;
      attributes.DefinedValues = defined;
      if (expression !== undefined) attributes.Expression = str(expression);
      if (definingUnitId !== undefined) { checkId(definingUnitId); attributes.DefiningUnit = ref(definingUnitId); }
      if (definedUnitId !== undefined) { checkId(definedUnitId); attributes.DefinedUnit = ref(definedUnitId); }
      if (curveInterpolation !== undefined) {
        if (!["LINEAR", "LOG_LINEAR", "LOG_LOG", "NOTDEFINED"].includes(curveInterpolation)) {
          throw new Error("Invalid table curve interpolation");
        }
        attributes.CurveInterpolation = { kind: "enum", value: curveInterpolation };
      }
      entities.push({ id, type: "IfcPropertyTableValue", attributes });
    } else if (spec.value.kind === "bounded") {
      const { lower, upper, setPoint, unitId } = spec.value;
      const bounds = [lower, upper, setPoint].filter((value): value is PropertyValue => value !== undefined);
      if (!bounds.length || bounds.some((value) => value.kind !== bounds[0].kind)) {
        throw new Error("Bounded property needs one IFC value type");
      }
      if (typeof lower?.value === "number" && typeof upper?.value === "number" && lower.value > upper.value) {
        throw new Error("Bounded property lower value exceeds upper value");
      }
      if (typeof setPoint?.value === "number" &&
        ((typeof lower?.value === "number" && setPoint.value < lower.value) ||
          (typeof upper?.value === "number" && setPoint.value > upper.value))) {
        throw new Error("Bounded property set point is outside bounds");
      }
      if (lower !== undefined) attributes.LowerBoundValue = nominalValue(lower);
      if (upper !== undefined) attributes.UpperBoundValue = nominalValue(upper);
      if (setPoint !== undefined) attributes.SetPointValue = nominalValue(setPoint);
      if (unitId !== undefined) { checkId(unitId); attributes.Unit = ref(unitId); }
      entities.push({ id, type: "IfcPropertyBoundedValue", attributes });
    } else {
      attributes.NominalValue = nominalValue(spec.value);
      entities.push({ id, type: "IfcPropertySingleValue", attributes });
    }
    }
    return propertyIds;
  }
  const propertyIds = appendProperties(options.properties);
  const setId = options.baseId + entities.length;
  return [...entities,
    { id: setId, type: "IfcPropertySet", attributes: {
      GlobalId: str(options.setGlobalId), Name: str(options.name), HasProperties: list(propertyIds.map(ref)),
    } },
    relation(setId + 1, options.targetIds, setId, options.relationGlobalId),
  ];
}

/** Create supported IFC4 quantities, one IfcElementQuantity and its relation. */
export function createElementQuantityEntities(options: ElementQuantityOptions): StepEntity[] {
  function countQuantities(specs: readonly QuantitySpec[]): number {
    return specs.reduce((count, spec) => count + 1 +
      (spec.kind === "complex" ? countQuantities(spec.quantities) : 0), 0);
  }
  checkOptions(options, countQuantities(options.quantities));
  const quantities: StepEntity[] = [];
  function appendQuantities(specs: readonly QuantitySpec[]): number[] {
    const names = new Set<string>();
    const ids: number[] = [];
    for (const spec of specs) {
      checkName(spec.name, "quantity");
      if (names.has(spec.name)) throw new Error("Duplicate quantity name " + spec.name);
      names.add(spec.name);
      const id = options.baseId + quantities.length;
      ids.push(id);
      const attributes: Record<string, StepValue> = { Name: str(spec.name) };
      if (spec.description !== undefined) attributes.Description = str(spec.description);
      if (spec.kind === "complex") {
        checkName(spec.discrimination, "quantity discrimination");
        if (!spec.quantities.length) throw new Error("Complex quantity needs at least one member");
        attributes.Discrimination = str(spec.discrimination);
        if (spec.quality !== undefined) { checkName(spec.quality, "quantity quality"); attributes.Quality = str(spec.quality); }
        if (spec.usage !== undefined) { checkName(spec.usage, "quantity usage"); attributes.Usage = str(spec.usage); }
        quantities.push({ id, type: "IfcPhysicalComplexQuantity", attributes });
        attributes.HasQuantities = list(appendQuantities(spec.quantities).map(ref));
      } else {
        if (!Number.isFinite(spec.value) || spec.value < 0) throw new Error("Quantity must be a finite nonnegative number");
        if (spec.unitId !== undefined) checkId(spec.unitId);
        const type = { length: "IfcQuantityLength", area: "IfcQuantityArea", volume: "IfcQuantityVolume",
          count: "IfcQuantityCount", weight: "IfcQuantityWeight", time: "IfcQuantityTime" }[spec.kind];
        if (!type) throw new Error("Unsupported quantity kind");
        const valueName = { length: "LengthValue", area: "AreaValue", volume: "VolumeValue",
          count: "CountValue", weight: "WeightValue", time: "TimeValue" }[spec.kind];
        attributes[valueName] = { kind: "real", value: spec.value };
        if (spec.unitId !== undefined) attributes.Unit = ref(spec.unitId);
        quantities.push({ id, type, attributes });
      }
    }
    return ids;
  }
  const quantityIds = appendQuantities(options.quantities);
  const setId = options.baseId + quantities.length;
  const attributes: Record<string, StepValue> = {
    GlobalId: str(options.setGlobalId), Name: str(options.name), Quantities: list(quantityIds.map(ref)),
  };
  if (options.methodOfMeasurement !== undefined) attributes.MethodOfMeasurement = str(options.methodOfMeasurement);
  return [...quantities, { id: setId, type: "IfcElementQuantity", attributes },
    relation(setId + 1, options.targetIds, setId, options.relationGlobalId)];
}
