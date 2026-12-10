import type { StepValue } from "@jakkelab-aec/ifc-step-codec";
import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";

export interface MaterialConstituentSpec {
  name: string;
  materialName: string;
  fraction?: number;
}

export interface MaterialConstituentSetOptions {
  baseId: number;
  name: string;
  constituents: readonly MaterialConstituentSpec[];
  targetIds: readonly number[];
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

/** Create IFC4 materials, named constituents, a set and a product/type relation. */
export function createMaterialConstituentSetEntities(options: MaterialConstituentSetOptions): StepEntity[] {
  checkId(options.baseId);
  if (!options.constituents.length || options.baseId + options.constituents.length * 2 + 1 > Number.MAX_SAFE_INTEGER) {
    throw new Error("Invalid material constituent count");
  }
  checkName(options.name, "material constituent set name");
  if (!options.targetIds.length || new Set(options.targetIds).size !== options.targetIds.length) {
    throw new Error("Material targets must be nonempty and unique");
  }
  options.targetIds.forEach(checkId);
  if (!/^[0-3][0-9A-Za-z_$]{21}$/.test(options.relationGlobalId)) throw new Error("Invalid IFC GlobalId");
  const names = new Set<string>();
  const materials: StepEntity[] = [];
  const parts: StepEntity[] = [];
  for (const [index, spec] of options.constituents.entries()) {
    checkName(spec.name, "material constituent name");
    checkName(spec.materialName, "material name");
    if (names.has(spec.name)) throw new Error("Duplicate material constituent name " + spec.name);
    names.add(spec.name);
    if (spec.fraction !== undefined && (!Number.isFinite(spec.fraction) || spec.fraction < 0 || spec.fraction > 1)) {
      throw new Error("Invalid material fraction");
    }
    const materialId = options.baseId + index;
    const partId = options.baseId + options.constituents.length + index;
    materials.push({ id: materialId, type: "IfcMaterial", attributes: { Name: str(spec.materialName) } });
    const attributes: Record<string, StepValue> = { Name: str(spec.name), Material: ref(materialId) };
    if (spec.fraction !== undefined) attributes.Fraction = { kind: "real", value: spec.fraction };
    parts.push({ id: partId, type: "IfcMaterialConstituent", attributes });
  }
  const setId = options.baseId + options.constituents.length * 2;
  return [...materials, ...parts,
    { id: setId, type: "IfcMaterialConstituentSet", attributes: {
      Name: str(options.name), MaterialConstituents: list(parts.map(({ id }) => id)),
    } },
    { id: setId + 1, type: "IfcRelAssociatesMaterial", attributes: {
      GlobalId: str(options.relationGlobalId), RelatedObjects: list(options.targetIds), RelatingMaterial: ref(setId),
    } },
  ];
}
