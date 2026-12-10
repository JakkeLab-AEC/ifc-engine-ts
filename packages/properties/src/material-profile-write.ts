import type { StepValue } from "@jakkelab-aec/ifc-step-codec";
import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";

export interface MaterialProfileSpec {
  name: string;
  materialName: string;
  /** ID of an existing IfcProfileDef. */
  profileId: number;
}

export interface MaterialProfileSetOptions {
  baseId: number;
  name: string;
  profiles: readonly MaterialProfileSpec[];
  targetIds: readonly number[];
  cardinalPoint?: number;
  relationGlobalId: string;
}

const ref = (id: number): StepValue => ({ kind: "reference", id });
const str = (value: string): StepValue => ({ kind: "string", value });
const list = (ids: readonly number[]): StepValue => ({ kind: "aggregate", values: ids.map(ref) });

function checkId(id: number): void {
  if (!Number.isSafeInteger(id) || id < 1) throw new Error("Invalid IFC entity id");
}

function checkName(value: string, label: string): void {
  if (!value.trim() || value.length > 255) throw new Error(`Invalid ${label}`);
}

/** Create IFC4 material profiles, a set usage and a product/type relation. */
export function createMaterialProfileSetEntities(options: MaterialProfileSetOptions): StepEntity[] {
  checkId(options.baseId);
  if (!options.profiles.length || options.baseId + options.profiles.length * 2 + 2 > Number.MAX_SAFE_INTEGER) {
    throw new Error("Invalid material profile count");
  }
  checkName(options.name, "material profile set name");
  if (!options.targetIds.length || new Set(options.targetIds).size !== options.targetIds.length) {
    throw new Error("Material targets must be nonempty and unique");
  }
  options.targetIds.forEach(checkId);
  if (!/^[0-3][0-9A-Za-z_$]{21}$/.test(options.relationGlobalId)) throw new Error("Invalid IFC GlobalId");
  if (options.cardinalPoint !== undefined) checkId(options.cardinalPoint);
  const names = new Set<string>();
  const materials: StepEntity[] = [];
  const profiles: StepEntity[] = [];
  for (const [index, spec] of options.profiles.entries()) {
    checkName(spec.name, "material profile name");
    checkName(spec.materialName, "material name");
    checkId(spec.profileId);
    if (names.has(spec.name)) throw new Error("Duplicate material profile name " + spec.name);
    names.add(spec.name);
    const materialId = options.baseId + index;
    const profileId = options.baseId + options.profiles.length + index;
    materials.push({ id: materialId, type: "IfcMaterial", attributes: { Name: str(spec.materialName) } });
    profiles.push({ id: profileId, type: "IfcMaterialProfile", attributes: {
      Name: str(spec.name), Material: ref(materialId), Profile: ref(spec.profileId),
    } });
  }
  const setId = options.baseId + options.profiles.length * 2;
  const usageId = setId + 1;
  const usage: Record<string, StepValue> = { ForProfileSet: ref(setId) };
  if (options.cardinalPoint !== undefined) usage.CardinalPoint = { kind: "integer", value: options.cardinalPoint };
  return [...materials, ...profiles,
    { id: setId, type: "IfcMaterialProfileSet", attributes: {
      Name: str(options.name), MaterialProfiles: list(profiles.map(({ id }) => id)),
    } },
    { id: usageId, type: "IfcMaterialProfileSetUsage", attributes: usage },
    { id: usageId + 1, type: "IfcRelAssociatesMaterial", attributes: {
      GlobalId: str(options.relationGlobalId), RelatedObjects: list(options.targetIds), RelatingMaterial: ref(usageId),
    } },
  ];
}
