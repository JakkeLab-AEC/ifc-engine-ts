import type { StepValue } from "@jakkelab-aec/ifc-step-codec";
import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";

export interface IfcPropertyEntry {
  id: number;
  name: string;
  /** IFC typed value or quantity entity type; values retain their stored units. */
  type: string;
  value: string | number | boolean | null | readonly (string | number | boolean)[];
  unitId?: number;
  enumerationId?: number;
  reference?: { id: number; entityType: string; usageName?: string };
  /** Nested IfcComplexProperty members, retaining their IFC hierarchy. */
  children?: IfcPropertyEntry[];
  usageName?: string;
  quantityGroup?: { discrimination: string; quality?: string; usage?: string };
  bounds?: { lower?: string | number | boolean; upper?: string | number | boolean };
  table?: { definingType: string; definedType: string;
    rows: readonly (readonly [string | number | boolean, string | number | boolean])[];
    expression?: string; definingUnitId?: number; definedUnitId?: number; curveInterpolation?: string };
}

export interface IfcPropertySet {
  id: number;
  name: string;
  kind: "property-set" | "element-quantity";
  source: "direct" | "type";
  typeObjectId?: number;
  entries: IfcPropertyEntry[];
}

export interface IfcProductProperties {
  productId: number;
  sets: IfcPropertySet[];
  issues: string[];
}

export interface IfcPropertyReadIndex {
  byId: Map<number, StepEntity>;
  directByProduct: Map<number, StepEntity[]>;
  typeByProduct: Map<number, StepEntity[]>;
}

/** Index property relations once for large models with thousands of selectable products. */
export function createIfcPropertyReadIndex(entities: readonly StepEntity[]): IfcPropertyReadIndex {
  const byId = new Map(entities.map(entity => [entity.id, entity]));
  const directByProduct = new Map<number, StepEntity[]>();
  const typeByProduct = new Map<number, StepEntity[]>();
  for (const entity of entities) {
    const kind = entity.type.toUpperCase();
    const target = kind === "IFCRELDEFINESBYPROPERTIES" ? directByProduct :
      kind === "IFCRELDEFINESBYTYPE" ? typeByProduct : undefined;
    if (!target) continue;
    for (const id of refs(entity.attributes.RelatedObjects) ?? []) {
      const relations = target.get(id) ?? [];
      relations.push(entity);
      target.set(id, relations);
    }
  }
  return { byId, directByProduct, typeByProduct };
}

function text(value: StepValue | undefined): string | null {
  return value?.kind === "string" ? value.value : null;
}

function refs(value: StepValue | undefined): number[] | null {
  if (value?.kind !== "aggregate" || value.values.some((item) => item.kind !== "reference")) return null;
  return value.values.map((item) => (item as { id: number }).id);
}

function nominal(value: StepValue | undefined): { type: string; value: IfcPropertyEntry["value"] } | null {
  if (!value || value.kind === "null") return { type: "NULL", value: null };
  if (value.kind !== "typed") return null;
  const inner = value.value;
  if (inner.kind === "string" || inner.kind === "real" || inner.kind === "integer") {
    return { type: value.type, value: inner.value };
  }
  if (inner.kind === "enum") {
    if (inner.value.toUpperCase() === "T") return { type: value.type, value: true };
    if (inner.value.toUpperCase() === "F") return { type: value.type, value: false };
    return { type: value.type, value: inner.value };
  }
  return null;
}

function valueList(value: StepValue | undefined): { type: string; value: readonly (string | number | boolean)[] } | null {
  if (value?.kind !== "aggregate" || !value.values.length) return null;
  const parsed = value.values.map((item) => nominal(item));
  if (parsed.some((item) => !item || item.value === null || Array.isArray(item.value))) return null;
  const type = parsed[0]!.type;
  if (parsed.some((item) => item!.type.toUpperCase() !== type.toUpperCase())) return null;
  return { type, value: parsed.map((item) => item!.value as string | number | boolean) };
}

/** Read direct and type-level IFC4 Pset/Qto values without converting stored quantity units. */
export function readIfcProductProperties(entities: readonly StepEntity[], productId: number,
  index?: IfcPropertyReadIndex): IfcProductProperties {
  if (!Number.isSafeInteger(productId) || productId < 1) throw new Error("Invalid IFC product id");
  const byId = index?.byId ?? new Map(entities.map((entity) => [entity.id, entity]));
  const result: IfcProductProperties = { productId, sets: [], issues: [] };
  const activeComplex = new Set<number>();
  const activeQuantities = new Set<number>();
  function appendDefinition(definition: StepEntity | undefined, source: "direct" | "type", sourceId: number,
    typeObjectId?: number): void {
    if (!definition) { result.issues.push(`Source #${sourceId} has no property definition`); return; }
    const type = definition.type.toUpperCase();
    const kind = type === "IFCPROPERTYSET" ? "property-set" :
      type === "IFCELEMENTQUANTITY" ? "element-quantity" : null;
    if (!kind) { result.issues.push(`Unsupported property definition #${definition.id} ${definition.type}`); return; }
    const ids = refs(kind === "property-set" ? definition.attributes.HasProperties : definition.attributes.Quantities);
    if (!ids) { result.issues.push(`Invalid property members at #${definition.id}`); return; }
    const set: IfcPropertySet = { id: definition.id, name: text(definition.attributes.Name) ?? `#${definition.id}`,
      kind, source, ...(typeObjectId ? { typeObjectId } : {}), entries: [] };
    for (const id of ids) {
      const entry = byId.get(id);
      if (!entry) { result.issues.push(`Missing property or quantity #${id}`); continue; }
      const name = text(entry.attributes.Name) ?? `#${entry.id}`;
      if (kind === "property-set") {
        const propertyType = entry.type.toUpperCase();
        if (propertyType === "IFCCOMPLEXPROPERTY") {
          if (activeComplex.has(id)) { result.issues.push(`Cyclic complex property #${id}`); continue; }
          activeComplex.add(id);
          const nested: StepEntity = { id, type: "IfcPropertySet", attributes: {
            Name: entry.attributes.Name, HasProperties: entry.attributes.HasProperties,
          } };
          const before = result.sets.length;
          appendDefinition(nested, source, sourceId, typeObjectId);
          const members = result.sets.length > before ? result.sets.pop()!.entries : [];
          activeComplex.delete(id);
          set.entries.push({ id, name, type: entry.type, value: null, children: members,
            ...(text(entry.attributes.UsageName) !== null ? { usageName: text(entry.attributes.UsageName)! } : {}) });
        } else if (propertyType === "IFCPROPERTYSINGLEVALUE") {
          const parsed = nominal(entry.attributes.NominalValue);
          if (!parsed) { result.issues.push(`Unsupported nominal value at #${id}`); continue; }
          const unit = entry.attributes.Unit;
          set.entries.push({ id, name, ...parsed, ...(unit?.kind === "reference" ? { unitId: unit.id } : {}) });
        } else if (propertyType === "IFCPROPERTYREFERENCEVALUE") {
          const value = entry.attributes.PropertyReference;
          const usage = text(entry.attributes.UsageName);
          if (!value || value.kind === "null") {
            set.entries.push({ id, name, type: entry.type, value: null });
            continue;
          }
          const target = value.kind === "reference" ? byId.get(value.id) : undefined;
          if (!target) { result.issues.push(`Invalid PropertyReference at #${id}`); continue; }
          const label = text(target.attributes.Name) ?? text(target.attributes.Identification) ?? `#${target.id}`;
          set.entries.push({ id, name, type: entry.type, value: label,
            reference: { id: target.id, entityType: target.type,
              ...(usage !== null ? { usageName: usage } : {}) } });
        } else if (propertyType === "IFCPROPERTYBOUNDEDVALUE") {
          const lower = nominal(entry.attributes.LowerBoundValue);
          const upper = nominal(entry.attributes.UpperBoundValue);
          const point = nominal(entry.attributes.SetPointValue);
          const present = [lower, upper, point].filter((item) => item && item.value !== null);
          if ([lower, upper, point].includes(null) || !present.length ||
            present.some((item) => item!.type.toUpperCase() !== present[0]!.type.toUpperCase())) {
            result.issues.push(`Invalid bounded value at #${id}`); continue;
          }
          const unit = entry.attributes.Unit;
          set.entries.push({ id, name, type: present[0]!.type, value: point?.value ?? null,
            bounds: { ...(lower?.value !== null ? { lower: lower?.value as string | number | boolean } : {}),
              ...(upper?.value !== null ? { upper: upper?.value as string | number | boolean } : {}) },
            ...(unit?.kind === "reference" ? { unitId: unit.id } : {}) });
        } else if (propertyType === "IFCPROPERTYTABLEVALUE") {
          const defining = valueList(entry.attributes.DefiningValues);
          const defined = valueList(entry.attributes.DefinedValues);
          if (!defining || !defined || defining.value.length !== defined.value.length ||
            new Set(defining.value.map((value) => JSON.stringify(value))).size !== defining.value.length) {
            result.issues.push(`Invalid table value at #${id}`); continue;
          }
          const definingUnit = entry.attributes.DefiningUnit;
          const definedUnit = entry.attributes.DefinedUnit;
          const expression = text(entry.attributes.Expression);
          const interpolation = entry.attributes.CurveInterpolation;
          set.entries.push({ id, name, type: "IfcPropertyTableValue", value: null, table: {
            definingType: defining.type, definedType: defined.type,
            rows: defining.value.map((value, index) => [value, defined.value[index]!] as const),
            ...(expression !== null ? { expression } : {}),
            ...(definingUnit?.kind === "reference" ? { definingUnitId: definingUnit.id } : {}),
            ...(definedUnit?.kind === "reference" ? { definedUnitId: definedUnit.id } : {}),
            ...(interpolation?.kind === "enum" ? { curveInterpolation: interpolation.value } : {}),
          } });
        } else if (propertyType === "IFCPROPERTYLISTVALUE" || propertyType === "IFCPROPERTYENUMERATEDVALUE") {
          const valueAttribute = propertyType === "IFCPROPERTYLISTVALUE" ? "ListValues" : "EnumerationValues";
          const values = entry.attributes[valueAttribute];
          const parsed = !values || values.kind === "null" ? { type: "NULL", value: null } : valueList(values);
          if (!parsed) { result.issues.push(`Invalid ${valueAttribute} at #${id}`); continue; }
          let unit = entry.attributes.Unit;
          let enumerationId: number | undefined;
          if (propertyType === "IFCPROPERTYENUMERATEDVALUE") {
            const reference = entry.attributes.EnumerationReference;
            if (reference && reference.kind !== "null") {
              const enumeration = reference.kind === "reference" ? byId.get(reference.id) : undefined;
              if (enumeration?.type.toUpperCase() !== "IFCPROPERTYENUMERATION") {
                result.issues.push(`Invalid EnumerationReference at #${id}`); continue;
              }
              enumerationId = enumeration.id;
              unit = enumeration.attributes.Unit;
              const allowed = enumeration.attributes.EnumerationValues;
              if (values?.kind === "aggregate" && (allowed?.kind !== "aggregate" ||
                values.values.some((value) => !allowed.values.some((candidate) =>
                  JSON.stringify(candidate) === JSON.stringify(value))))) {
                result.issues.push(`Enumeration value outside reference at #${id}`); continue;
              }
            }
          }
          set.entries.push({ id, name, ...parsed, ...(unit?.kind === "reference" ? { unitId: unit.id } : {}),
            ...(enumerationId ? { enumerationId } : {}) });
        } else {
          result.issues.push(`Unsupported property #${id} ${entry.type}`);
        }
      } else {
        const quantityType = entry.type.toUpperCase();
        if (quantityType === "IFCPHYSICALCOMPLEXQUANTITY") {
          if (activeQuantities.has(id)) { result.issues.push(`Cyclic complex quantity #${id}`); continue; }
          activeQuantities.add(id);
          const nested: StepEntity = { id, type: "IfcElementQuantity", attributes: {
            Name: entry.attributes.Name, Quantities: entry.attributes.HasQuantities,
          } };
          const before = result.sets.length;
          appendDefinition(nested, source, sourceId, typeObjectId);
          const members = result.sets.length > before ? result.sets.pop()!.entries : [];
          activeQuantities.delete(id);
          const quality = text(entry.attributes.Quality);
          const usage = text(entry.attributes.Usage);
          set.entries.push({ id, name, type: entry.type, value: null, children: members,
            quantityGroup: { discrimination: text(entry.attributes.Discrimination) ?? "",
              ...(quality !== null ? { quality } : {}), ...(usage !== null ? { usage } : {}) } });
          continue;
        }
        const attribute = quantityType === "IFCQUANTITYLENGTH" ? "LengthValue" :
          quantityType === "IFCQUANTITYAREA" ? "AreaValue" :
          quantityType === "IFCQUANTITYVOLUME" ? "VolumeValue" :
          quantityType === "IFCQUANTITYCOUNT" ? "CountValue" :
          quantityType === "IFCQUANTITYWEIGHT" ? "WeightValue" :
          quantityType === "IFCQUANTITYTIME" ? "TimeValue" : null;
        if (!attribute) { result.issues.push(`Unsupported quantity #${id} ${entry.type}`); continue; }
        const value = entry.attributes[attribute];
        if ((value?.kind !== "real" && value?.kind !== "integer") || !Number.isFinite(value.value)) {
          result.issues.push(`Invalid quantity value at #${id}`); continue;
        }
        const unit = entry.attributes.Unit;
        set.entries.push({ id, name, type: entry.type, value: value.value,
          ...(unit?.kind === "reference" ? { unitId: unit.id } : {}) });
      }
    }
    result.sets.push(set);
  }
  for (const relation of index ? index.directByProduct.get(productId) ?? [] : entities) {
    if (relation.type.toUpperCase() !== "IFCRELDEFINESBYPROPERTIES") continue;
    if (!refs(relation.attributes.RelatedObjects)?.includes(productId)) continue;
    const definitionId = relation.attributes.RelatingPropertyDefinition;
    appendDefinition(definitionId?.kind === "reference" ? byId.get(definitionId.id) : undefined,
      "direct", relation.id);
  }
  for (const relation of index ? index.typeByProduct.get(productId) ?? [] : entities) {
    if (relation.type.toUpperCase() !== "IFCRELDEFINESBYTYPE") continue;
    if (!refs(relation.attributes.RelatedObjects)?.includes(productId)) continue;
    const typeId = relation.attributes.RelatingType;
    const typeObject = typeId?.kind === "reference" ? byId.get(typeId.id) : undefined;
    if (!typeObject) { result.issues.push(`Relation #${relation.id} has no type object`); continue; }
    const sets = typeObject.attributes.HasPropertySets;
    if (!sets || sets.kind === "null") continue;
    const ids = refs(sets);
    if (!ids) { result.issues.push(`Invalid type property sets at #${typeObject.id}`); continue; }
    for (const id of ids) appendDefinition(byId.get(id), "type", typeObject.id, typeObject.id);
  }
  return result;
}
