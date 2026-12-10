import type { StepValue } from "@jakkelab-aec/ifc-step-codec";
import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";

export interface IfcMaterialPart {
  id: number;
  materialId?: number;
  profileId?: number;
  /** Fraction of the whole, when the part is a material constituent. */
  fraction?: number;
  name: string;
  /** Stored IFC length units, when the part is a material layer. */
  thickness?: number;
}

export interface IfcMaterialAssignment {
  relationId: number;
  materialId: number;
  source: "direct" | "type";
  typeObjectId?: number;
  kind: "material" | "material-list" | "layer-set" | "layer-set-usage" | "profile-set" | "profile-set-usage" | "constituent-set";
  name: string;
  parts: IfcMaterialPart[];
}

export interface IfcProductMaterials {
  productId: number;
  assignments: IfcMaterialAssignment[];
  issues: string[];
}

const refs = (value: StepValue | undefined): number[] | null =>
  value?.kind === "aggregate" && value.values.every((item) => item.kind === "reference") ?
    value.values.map((item) => (item as { id: number }).id) : null;
const name = (value: StepValue | undefined): string | null => value?.kind === "string" ? value.value : null;

/** Read direct and type-associated IFC4 materials, retaining stored layer thickness units. */
export function readIfcProductMaterials(entities: readonly StepEntity[], productId: number): IfcProductMaterials {
  if (!Number.isSafeInteger(productId) || productId < 1) throw new Error("Invalid IFC product id");
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  const result: IfcProductMaterials = { productId, assignments: [], issues: [] };
  const typeIds = new Set<number>();
  for (const relation of entities) {
    if (relation.type.toUpperCase() !== "IFCRELDEFINESBYTYPE" ||
      !refs(relation.attributes.RelatedObjects)?.includes(productId)) continue;
    const target = relation.attributes.RelatingType;
    if (target?.kind === "reference") typeIds.add(target.id);
  }
  for (const relation of entities) {
    if (relation.type.toUpperCase() !== "IFCRELASSOCIATESMATERIAL") continue;
    const targets = refs(relation.attributes.RelatedObjects);
    if (!targets) continue;
    const direct = targets.includes(productId);
    const typeObjectId = targets.find((id) => typeIds.has(id));
    if (!direct && typeObjectId === undefined) continue;
    const materialRef = relation.attributes.RelatingMaterial;
    const material = materialRef?.kind === "reference" ? byId.get(materialRef.id) : undefined;
    if (!material) { result.issues.push(`Relation #${relation.id} has no material`); continue; }
    const materialType = material.type.toUpperCase();
    const source: IfcMaterialAssignment["source"] = direct ? "direct" : "type";
    const shared = { relationId: relation.id, materialId: material.id, source,
      ...(source === "type" ? { typeObjectId } : {}) };
    if (materialType === "IFCMATERIAL") {
      result.assignments.push({ ...shared, kind: "material", name: name(material.attributes.Name) ?? `#${material.id}`,
        parts: [] });
      continue;
    }
    if (materialType === "IFCMATERIALLIST") {
      const materialIds = refs(material.attributes.Materials);
      if (!materialIds?.length) { result.issues.push(`Invalid material list at #${material.id}`); continue; }
      const parts: IfcMaterialPart[] = [];
      for (const id of materialIds) {
        const part = byId.get(id);
        if (part?.type.toUpperCase() !== "IFCMATERIAL") {
          result.issues.push(`Invalid list material #${id}`); continue;
        }
        parts.push({ id, materialId: id, name: name(part.attributes.Name) ?? `#${id}` });
      }
      result.assignments.push({ ...shared, kind: "material-list", name: `Material list #${material.id}`, parts });
      continue;
    }
    if (materialType === "IFCMATERIALCONSTITUENTSET") {
      const constituentIds = refs(material.attributes.MaterialConstituents);
      if (!constituentIds?.length) { result.issues.push(`Invalid material constituents at #${material.id}`); continue; }
      const parts: IfcMaterialPart[] = [];
      for (const id of constituentIds) {
        const part = byId.get(id);
        if (part?.type.toUpperCase() !== "IFCMATERIALCONSTITUENT") {
          result.issues.push(`Unsupported material constituent #${id}`); continue;
        }
        const value = part.attributes.Material;
        const inner = value?.kind === "reference" ? byId.get(value.id) : undefined;
        if (inner?.type.toUpperCase() !== "IFCMATERIAL") {
          result.issues.push(`Invalid constituent material at #${id}`); continue;
        }
        const fraction = part.attributes.Fraction;
        if (fraction && fraction.kind !== "null" &&
          ((fraction.kind !== "real" && fraction.kind !== "integer") || !Number.isFinite(fraction.value) ||
            fraction.value < 0 || fraction.value > 1)) {
          result.issues.push(`Invalid material fraction at #${id}`); continue;
        }
        parts.push({ id, materialId: inner.id,
          name: name(part.attributes.Name) ?? name(inner.attributes.Name) ?? `#${id}`,
          ...((fraction?.kind === "real" || fraction?.kind === "integer") ? { fraction: fraction.value } : {}) });
      }
      result.assignments.push({ ...shared, kind: "constituent-set",
        name: name(material.attributes.Name) ?? `#${material.id}`, parts });
      continue;
    }
    let profileSet: StepEntity | undefined = material;
    let profileKind: IfcMaterialAssignment["kind"] = "profile-set";
    if (materialType === "IFCMATERIALPROFILESETUSAGE") {
      const setRef = material.attributes.ForProfileSet;
      profileSet = setRef?.kind === "reference" ? byId.get(setRef.id) : undefined;
      profileKind = "profile-set-usage";
    }
    if (profileSet?.type.toUpperCase() === "IFCMATERIALPROFILESET") {
      const profileIds = refs(profileSet.attributes.MaterialProfiles);
      if (!profileIds?.length) { result.issues.push(`Invalid material profiles at #${profileSet.id}`); continue; }
      const parts: IfcMaterialPart[] = [];
      for (const id of profileIds) {
        const part = byId.get(id);
        if (!part || !["IFCMATERIALPROFILE", "IFCMATERIALPROFILEWITHOFFSETS"].includes(part.type.toUpperCase())) {
          result.issues.push(`Unsupported material profile #${id}`); continue;
        }
        const profile = part.attributes.Profile;
        const shape = profile?.kind === "reference" ? byId.get(profile.id) : undefined;
        if (!shape?.type.toUpperCase().endsWith("PROFILEDEF")) {
          result.issues.push(`Invalid profile geometry at #${id}`); continue;
        }
        const value = part.attributes.Material;
        const inner = value?.kind === "reference" ? byId.get(value.id) : undefined;
        if (value?.kind === "reference" && inner?.type.toUpperCase() !== "IFCMATERIAL") {
          result.issues.push(`Invalid profile material at #${id}`); continue;
        }
        parts.push({ id, profileId: shape.id,
          name: name(part.attributes.Name) ?? name(inner?.attributes.Name) ?? `#${id}`,
          ...(inner?.type.toUpperCase() === "IFCMATERIAL" ? { materialId: inner.id } : {}) });
      }
      result.assignments.push({ ...shared, kind: profileKind,
        name: name(profileSet.attributes.Name) ?? `#${profileSet.id}`, parts });
      continue;
    }
    let layerSet: StepEntity | undefined = material;
    let kind: IfcMaterialAssignment["kind"] = "layer-set";
    if (materialType === "IFCMATERIALLAYERSETUSAGE") {
      const setRef = material.attributes.ForLayerSet;
      layerSet = setRef?.kind === "reference" ? byId.get(setRef.id) : undefined;
      kind = "layer-set-usage";
    }
    if (layerSet?.type.toUpperCase() !== "IFCMATERIALLAYERSET") {
      result.issues.push(`Unsupported material #${material.id} ${material.type}`); continue;
    }
    const layerIds = refs(layerSet.attributes.MaterialLayers);
    if (!layerIds) { result.issues.push(`Invalid material layers at #${layerSet.id}`); continue; }
    const parts: IfcMaterialPart[] = [];
    for (const id of layerIds) {
      const layer = byId.get(id);
      if (!layer || !["IFCMATERIALLAYER", "IFCMATERIALLAYERWITHOFFSETS"].includes(layer.type.toUpperCase())) {
        result.issues.push(`Unsupported material layer #${id}`); continue;
      }
      const materialValue = layer.attributes.Material;
      const inner = materialValue?.kind === "reference" ? byId.get(materialValue.id) : undefined;
      if (materialValue?.kind === "reference" && inner?.type.toUpperCase() !== "IFCMATERIAL") {
        result.issues.push(`Invalid layer material at #${id}`);
      }
      const thickness = layer.attributes.LayerThickness;
      if ((thickness?.kind !== "real" && thickness?.kind !== "integer") ||
        !Number.isFinite(thickness.value) || thickness.value < 0) {
        result.issues.push(`Invalid material layer thickness #${id}`); continue;
      }
      parts.push({ id, name: name(layer.attributes.Name) ?? name(inner?.attributes.Name) ?? `#${id}`,
        thickness: thickness.value, ...(inner?.type.toUpperCase() === "IFCMATERIAL" ? { materialId: inner.id } : {}) });
    }
    result.assignments.push({ ...shared, kind, name: name(layerSet.attributes.LayerSetName) ?? `#${layerSet.id}`,
      parts });
  }
  return result;
}
