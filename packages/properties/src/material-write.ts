import type { StepValue } from "@jakkelab-aec/ifc-step-codec";
import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";

export interface MaterialEntitiesOptions {
  baseId: number;
  name: string;
  description?: string;
  category?: string;
  targetIds: readonly number[];
  relationGlobalId: string;
}

const ref = (id: number): StepValue => ({ kind: "reference", id });
const str = (value: string): StepValue => ({ kind: "string", value });

function checkId(id: number): void {
  if (!Number.isSafeInteger(id) || id < 1) throw new Error("Invalid IFC entity id");
}

/** Create one IFC4 material and associate it with existing products or types. */
export function createMaterialEntities(options: MaterialEntitiesOptions): StepEntity[] {
  checkId(options.baseId);
  if (options.baseId + 1 > Number.MAX_SAFE_INTEGER) throw new Error("Material ids overflow");
  if (!options.name.trim() || options.name.length > 255) throw new Error("Invalid material name");
  if (!options.targetIds.length || new Set(options.targetIds).size !== options.targetIds.length) {
    throw new Error("Material targets must be nonempty and unique");
  }
  options.targetIds.forEach(checkId);
  if (!/^[0-3][0-9A-Za-z_$]{21}$/.test(options.relationGlobalId)) throw new Error("Invalid IFC GlobalId");
  const attributes: Record<string, StepValue> = { Name: str(options.name) };
  if (options.description !== undefined) attributes.Description = str(options.description);
  if (options.category !== undefined) {
    if (!options.category.trim() || options.category.length > 255) throw new Error("Invalid material category");
    attributes.Category = str(options.category);
  }
  return [
    { id: options.baseId, type: "IfcMaterial", attributes },
    { id: options.baseId + 1, type: "IfcRelAssociatesMaterial", attributes: {
      GlobalId: str(options.relationGlobalId),
      RelatedObjects: { kind: "aggregate", values: options.targetIds.map(ref) },
      RelatingMaterial: ref(options.baseId),
    } },
  ];
}
