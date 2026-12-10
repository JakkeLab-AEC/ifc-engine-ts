import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";

export interface IfcResourceAssignment {
  relationId: number;
  resourceId: number;
  relatedObjectIds: number[];
}

/** Read construction resource assignments to tasks and other objects. */
export function readIfcResourceAssignments(entities: readonly StepEntity[]): IfcResourceAssignment[] {
  const result: IfcResourceAssignment[] = [];
  for (const entity of entities) {
    if (entity.type.toUpperCase() !== "IFCRELASSIGNSTORESOURCE") continue;
    const resource = entity.attributes.RelatingResource;
    const objects = entity.attributes.RelatedObjects;
    if (resource?.kind !== "reference" || objects?.kind !== "aggregate") continue;
    result.push({ relationId: entity.id, resourceId: resource.id,
      relatedObjectIds: objects.values.flatMap((value) => value.kind === "reference" ? [value.id] : []) });
  }
  return result;
}
