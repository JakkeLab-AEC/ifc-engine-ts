import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";

export interface IfcOpeningConnection {
  openingId: number;
  voids: Array<{ elementId: number; relationId: number }>;
  fills: Array<{ elementId: number; relationId: number }>;
}

function reference(entity: StepEntity, attribute: string): number | undefined {
  const value = entity.attributes[attribute];
  return value?.kind === "reference" ? value.id : undefined;
}

/** Read the wall/opening/filling graph without discarding duplicate relations in invalid files. */
export function readIfcOpeningConnections(entities: readonly StepEntity[]): IfcOpeningConnection[] {
  const connections = new Map<number, IfcOpeningConnection>();
  const connection = (openingId: number): IfcOpeningConnection => {
    let current = connections.get(openingId);
    if (!current) {
      current = { openingId, voids: [], fills: [] };
      connections.set(openingId, current);
    }
    return current;
  };
  for (const entity of entities) {
    const type = entity.type.toUpperCase();
    if (type === "IFCRELVOIDSELEMENT") {
      const openingId = reference(entity, "RelatedOpeningElement");
      const elementId = reference(entity, "RelatingBuildingElement");
      if (openingId !== undefined && elementId !== undefined) {
        connection(openingId).voids.push({ elementId, relationId: entity.id });
      }
    } else if (type === "IFCRELFILLSELEMENT") {
      const openingId = reference(entity, "RelatingOpeningElement");
      const elementId = reference(entity, "RelatedBuildingElement");
      if (openingId !== undefined && elementId !== undefined) {
        connection(openingId).fills.push({ elementId, relationId: entity.id });
      }
    }
  }
  return [...connections.values()].sort((a, b) => a.openingId - b.openingId);
}
