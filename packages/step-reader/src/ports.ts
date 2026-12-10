import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";

export interface IfcPortConnection {
  relationId: number;
  kind: "ports" | "element";
  relatingPortId: number;
  relatedPortId?: number;
  relatedElementId?: number;
  realizingElementId?: number;
}

/** Read port-to-port and port-to-distribution-element connections. */
export function readIfcPortConnections(entities: readonly StepEntity[]): IfcPortConnection[] {
  const result: IfcPortConnection[] = [];
  for (const entity of entities) {
    const type = entity.type.toUpperCase();
    if (type !== "IFCRELCONNECTSPORTS" && type !== "IFCRELCONNECTSPORTTOELEMENT") continue;
    const port = entity.attributes.RelatingPort;
    if (port?.kind !== "reference") continue;
    if (type === "IFCRELCONNECTSPORTS") {
      const related = entity.attributes.RelatedPort;
      if (related?.kind !== "reference") continue;
      const realizing = entity.attributes.RealizingElement;
      result.push({ relationId: entity.id, kind: "ports", relatingPortId: port.id,
        relatedPortId: related.id,
        ...(realizing?.kind === "reference" ? { realizingElementId: realizing.id } : {}) });
    } else {
      const element = entity.attributes.RelatedElement;
      if (element?.kind !== "reference") continue;
      result.push({ relationId: entity.id, kind: "element", relatingPortId: port.id,
        relatedElementId: element.id });
    }
  }
  return result;
}
