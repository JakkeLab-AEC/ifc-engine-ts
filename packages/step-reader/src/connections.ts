import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";

export interface IfcElementConnection {
  relationId: number;
  relatingElementId: number;
  relatedElementId: number;
  connectionType: "elements" | "path" | "realizing";
  realizingElementIds?: number[];
  connectionLabel?: string;
  relatingPriorities?: number[];
  relatedPriorities?: number[];
  relatingConnectionType?: string;
  relatedConnectionType?: string;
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
    const realizing = entity.attributes.RealizingElements;
    const label = entity.attributes.ConnectionType;
    const priorities = (value: typeof realizing): number[] | undefined => value?.kind === "aggregate" ?
      value.values.flatMap((item) => item.kind === "integer" ? [item.value] : []) : undefined;
    const relatingPriorities = priorities(entity.attributes.RelatingPriorities);
    const relatedPriorities = priorities(entity.attributes.RelatedPriorities);
    const relatingType = entity.attributes.RelatingConnectionType;
    const relatedType = entity.attributes.RelatedConnectionType;
    result.push({ relationId: entity.id, relatingElementId: relating.id,
      relatedElementId: related.id, connectionType,
      ...(connectionType === "path" ? {
        ...(relatingPriorities ? { relatingPriorities } : {}),
        ...(relatedPriorities ? { relatedPriorities } : {}),
        ...(relatingType?.kind === "enum" ? { relatingConnectionType: relatingType.value } : {}),
        ...(relatedType?.kind === "enum" ? { relatedConnectionType: relatedType.value } : {}),
      } : {}),
      ...(connectionType === "realizing" ? {
        realizingElementIds: realizing?.kind === "aggregate" ? realizing.values.flatMap((value) =>
          value.kind === "reference" ? [value.id] : []) : [],
        ...(label?.kind === "string" ? { connectionLabel: label.value } : {}),
      } : {}) });
  }
  return result;
}
