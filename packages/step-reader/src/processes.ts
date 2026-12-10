import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";

export interface IfcProcessAssignment {
  relationId: number;
  processId: number;
  relatedObjectIds: number[];
  quantityInProcessId?: number;
}

/** Read tasks and other IFC processes assigned to model objects. */
export function readIfcProcessAssignments(entities: readonly StepEntity[]): IfcProcessAssignment[] {
  const result: IfcProcessAssignment[] = [];
  for (const entity of entities) {
    if (entity.type.toUpperCase() !== "IFCRELASSIGNSTOPROCESS") continue;
    const process = entity.attributes.RelatingProcess;
    const objects = entity.attributes.RelatedObjects;
    if (process?.kind !== "reference" || objects?.kind !== "aggregate") continue;
    const quantity = entity.attributes.QuantityInProcess;
    result.push({ relationId: entity.id, processId: process.id,
      relatedObjectIds: objects.values.flatMap((value) => value.kind === "reference" ? [value.id] : []),
      ...(quantity?.kind === "reference" ? { quantityInProcessId: quantity.id } : {}) });
  }
  return result;
}
