import type { StepValue } from "@jakkelab-aec/ifc-step-codec";
import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";

export interface MaterialListOptions {
  baseId: number;
  materialNames: readonly string[];
  targetIds: readonly number[];
  relationGlobalId: string;
}

const ref = (id: number): StepValue => ({ kind: "reference", id });
const str = (value: string): StepValue => ({ kind: "string", value });
const list = (ids: readonly number[]): StepValue => ({ kind: "aggregate", values: ids.map(ref) });

function checkId(id: number): void {
  if (!Number.isSafeInteger(id) || id < 1) throw new Error("Invalid IFC entity id");
}

/** Create an ordered IFC4 material list and associate it with products or types. */
export function createMaterialListEntities(options: MaterialListOptions): StepEntity[] {
  checkId(options.baseId);
  if (!options.materialNames.length || options.baseId + options.materialNames.length + 1 > Number.MAX_SAFE_INTEGER) {
    throw new Error("Invalid material list count");
  }
  if (!options.targetIds.length || new Set(options.targetIds).size !== options.targetIds.length) {
    throw new Error("Material targets must be nonempty and unique");
  }
  options.targetIds.forEach(checkId);
  if (!/^[0-3][0-9A-Za-z_$]{21}$/.test(options.relationGlobalId)) throw new Error("Invalid IFC GlobalId");
  if (new Set(options.materialNames).size !== options.materialNames.length) throw new Error("Duplicate material name");
  const materials = options.materialNames.map((name, index): StepEntity => {
    if (!name.trim() || name.length > 255) throw new Error("Invalid material name");
    return { id: options.baseId + index, type: "IfcMaterial", attributes: { Name: str(name) } };
  });
  const listId = options.baseId + materials.length;
  return [...materials,
    { id: listId, type: "IfcMaterialList", attributes: { Materials: list(materials.map(({ id }) => id)) } },
    { id: listId + 1, type: "IfcRelAssociatesMaterial", attributes: {
      GlobalId: str(options.relationGlobalId), RelatedObjects: list(options.targetIds), RelatingMaterial: ref(listId),
    } },
  ];
}
