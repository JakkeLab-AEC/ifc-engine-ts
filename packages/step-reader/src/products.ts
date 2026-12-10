import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";

export interface IfcProductAssignment {
  relationId: number;
  relatingProductId: number;
  relatedObjectIds: number[];
}

/** Read IfcRelAssignsToProduct without collapsing repeated assignments. */
export function readIfcProductAssignments(entities: readonly StepEntity[]): IfcProductAssignment[] {
  const result: IfcProductAssignment[] = [];
  for (const entity of entities) {
    if (entity.type.toUpperCase() !== "IFCRELASSIGNSTOPRODUCT") continue;
    const product = entity.attributes.RelatingProduct;
    const objects = entity.attributes.RelatedObjects;
    if (product?.kind !== "reference" || objects?.kind !== "aggregate") continue;
    result.push({ relationId: entity.id, relatingProductId: product.id,
      relatedObjectIds: objects.values.flatMap((value) => value.kind === "reference" ? [value.id] : []) });
  }
  return result;
}
