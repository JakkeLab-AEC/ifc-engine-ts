import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";

export interface IfcElementConnection {
  relationId: number;
  relatingElementId: number;
  relatedElementId: number;
  connectionType: "elements" | "path" | "realizing";
}

/** Read ordered IfcRelConnectsElements links and its path/realizing subtypes. */
export function readIfcElementConnections(entities: readonly StepEntity[]): IfcElementConnection[] {
  const result: IfcElementConnection[] = [];
  for (const entity of entities) {
    const type = entity.type.toUpperCase();
    const connectionType = type === "IFCRELCONNECTSELEMENTS" ? "elements" :
      type === "IFCRELCONNECTSPATHELEMENTS" ? "path" :
      type === "IFCRELCONNECTSWITHREALIZINGELEMENTS" ? "realizing" : null;
    if (!connectionType) continue;
    const relating = entity.attributes.RelatingElement;
    const related = entity.attributes.RelatedElement;
    if (relating?.kind !== "reference" || related?.kind !== "reference") continue;
    result.push({ relationId: entity.id, relatingElementId: relating.id,
      relatedElementId: related.id, connectionType });
  }
  return result;
}
