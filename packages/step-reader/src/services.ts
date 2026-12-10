import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";

export interface IfcSystemService {
  relationId: number;
  systemId: number;
  spatialElementIds: number[];
}

/** Read system-to-building or other spatial-element service relationships. */
export function readIfcSystemServices(entities: readonly StepEntity[]): IfcSystemService[] {
  const result: IfcSystemService[] = [];
  for (const entity of entities) {
    if (entity.type.toUpperCase() !== "IFCRELSERVICESBUILDINGS") continue;
    const system = entity.attributes.RelatingSystem;
    const buildings = entity.attributes.RelatedBuildings;
    if (system?.kind !== "reference" || buildings?.kind !== "aggregate") continue;
    result.push({ relationId: entity.id, systemId: system.id,
      spatialElementIds: buildings.values.flatMap((value) => value.kind === "reference" ? [value.id] : []) });
  }
  return result;
}
