import type { StepValue } from "@jakkelab-aec/ifc-step-codec";
import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";

export interface MaterialLayerSpec {
  materialName: string;
  layerName: string;
  /** Thickness in the IFC project's stored length unit. */
  thickness: number;
}

export interface MaterialLayerSetOptions {
  baseId: number;
  name: string;
  layers: readonly MaterialLayerSpec[];
  targetIds: readonly number[];
  direction?: "AXIS1" | "AXIS2" | "AXIS3";
  sense?: "POSITIVE" | "NEGATIVE";
  /** Offset in the IFC project's stored length unit. */
  offset?: number;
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

/** Create IFC4 material layers, set usage and a product/type association. */
export function createMaterialLayerSetEntities(options: MaterialLayerSetOptions): StepEntity[] {
  checkId(options.baseId);
  if (!options.layers.length || options.baseId + options.layers.length * 2 + 2 > Number.MAX_SAFE_INTEGER) {
    throw new Error("Invalid material layer count");
  }
  checkName(options.name, "material layer set name");
  if (!options.targetIds.length || new Set(options.targetIds).size !== options.targetIds.length) {
    throw new Error("Material targets must be nonempty and unique");
  }
  options.targetIds.forEach(checkId);
  if (!/^[0-3][0-9A-Za-z_$]{21}$/.test(options.relationGlobalId)) throw new Error("Invalid IFC GlobalId");
  const direction = options.direction ?? "AXIS2";
  const sense = options.sense ?? "POSITIVE";
  if (!["AXIS1", "AXIS2", "AXIS3"].includes(direction)) throw new Error("Invalid layer set direction");
  if (!["POSITIVE", "NEGATIVE"].includes(sense)) throw new Error("Invalid layer direction sense");
  const offset = options.offset ?? 0;
  if (!Number.isFinite(offset)) throw new Error("Invalid material layer offset");
  const entities: StepEntity[] = [];
  const layerIds: number[] = [];
  for (const layer of options.layers) {
    checkName(layer.materialName, "material name");
    checkName(layer.layerName, "material layer name");
    if (!Number.isFinite(layer.thickness) || layer.thickness < 0) throw new Error("Invalid material layer thickness");
    const materialId = options.baseId + entities.length;
    const layerId = materialId + 1;
    entities.push({ id: materialId, type: "IfcMaterial", attributes: { Name: str(layer.materialName) } });
    entities.push({ id: layerId, type: "IfcMaterialLayer", attributes: {
      Material: ref(materialId), LayerThickness: { kind: "real", value: layer.thickness }, Name: str(layer.layerName),
    } });
    layerIds.push(layerId);
  }
  const setId = options.baseId + entities.length;
  const usageId = setId + 1;
  entities.push({ id: setId, type: "IfcMaterialLayerSet", attributes: {
    MaterialLayers: list(layerIds), LayerSetName: str(options.name),
  } });
  entities.push({ id: usageId, type: "IfcMaterialLayerSetUsage", attributes: {
    ForLayerSet: ref(setId), LayerSetDirection: { kind: "enum", value: direction },
    DirectionSense: { kind: "enum", value: sense }, OffsetFromReferenceLine: { kind: "real", value: offset },
  } });
  entities.push({ id: usageId + 1, type: "IfcRelAssociatesMaterial", attributes: {
    GlobalId: str(options.relationGlobalId), RelatedObjects: list(options.targetIds), RelatingMaterial: ref(usageId),
  } });
  return entities;
}
