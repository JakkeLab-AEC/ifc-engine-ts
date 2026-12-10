import type { StepValue } from "@jakkelab-aec/ifc-step-codec";
import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";

export interface IfcPropertyEntry {
  id: number;
  name: string;
  /** IFC typed value or quantity entity type; values retain their stored units. */
  type: string;
  value: string | number | boolean | null;
  unitId?: number;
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

/** Read direct and type-level IFC4 Pset/Qto values without converting stored quantity units. */
export function readIfcProductProperties(entities: readonly StepEntity[], productId: number): IfcProductProperties {
  if (!Number.isSafeInteger(productId) || productId < 1) throw new Error("Invalid IFC product id");
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  const result: IfcProductProperties = { productId, sets: [], issues: [] };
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
        if (entry.type.toUpperCase() !== "IFCPROPERTYSINGLEVALUE") {
          result.issues.push(`Unsupported property #${id} ${entry.type}`); continue;
        }
        const parsed = nominal(entry.attributes.NominalValue);
        if (!parsed) { result.issues.push(`Unsupported nominal value at #${id}`); continue; }
        const unit = entry.attributes.Unit;
        set.entries.push({ id, name, ...parsed, ...(unit?.kind === "reference" ? { unitId: unit.id } : {}) });
      } else {
        const quantityType = entry.type.toUpperCase();
        const attribute = quantityType === "IFCQUANTITYLENGTH" ? "LengthValue" :
          quantityType === "IFCQUANTITYAREA" ? "AreaValue" :
          quantityType === "IFCQUANTITYVOLUME" ? "VolumeValue" : null;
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
  for (const relation of entities) {
    if (relation.type.toUpperCase() !== "IFCRELDEFINESBYPROPERTIES") continue;
    if (!refs(relation.attributes.RelatedObjects)?.includes(productId)) continue;
    const definitionId = relation.attributes.RelatingPropertyDefinition;
    appendDefinition(definitionId?.kind === "reference" ? byId.get(definitionId.id) : undefined,
      "direct", relation.id);
  }
  for (const relation of entities) {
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
