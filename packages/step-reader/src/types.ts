import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";

export interface IfcTypeConnection {
  relationId: number;
  typeId: number;
  productIds: number[];
}

/** Read type assignments while retaining duplicate or conflicting relations for diagnostics. */
export function readIfcTypeConnections(entities: readonly StepEntity[]): IfcTypeConnection[] {
  const result: IfcTypeConnection[] = [];
  for (const entity of entities) {
    if (entity.type.toUpperCase() !== "IFCRELDEFINESBYTYPE") continue;
    const type = entity.attributes.RelatingType;
    const products = entity.attributes.RelatedObjects;
    if (type?.kind !== "reference" || products?.kind !== "aggregate") continue;
    result.push({ relationId: entity.id, typeId: type.id,
      productIds: products.values.flatMap((value) => value.kind === "reference" ? [value.id] : []) });
  }
  return result;
}
