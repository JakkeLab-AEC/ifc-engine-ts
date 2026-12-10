import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";

export interface IfcControlAssignment {
  relationId: number;
  controlId: number;
  relatedObjectIds: number[];
}

/** Read cost, schedule and other IfcControl assignments to objects. */
export function readIfcControlAssignments(entities: readonly StepEntity[]): IfcControlAssignment[] {
  const result: IfcControlAssignment[] = [];
  for (const entity of entities) {
    if (entity.type.toUpperCase() !== "IFCRELASSIGNSTOCONTROL") continue;
    const control = entity.attributes.RelatingControl;
    const objects = entity.attributes.RelatedObjects;
    if (control?.kind !== "reference" || objects?.kind !== "aggregate") continue;
    result.push({ relationId: entity.id, controlId: control.id,
      relatedObjectIds: objects.values.flatMap((value) => value.kind === "reference" ? [value.id] : []) });
  }
  return result;
}
