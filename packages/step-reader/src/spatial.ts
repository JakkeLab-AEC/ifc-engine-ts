import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";

export interface IfcSpatialConnection {
  parentId: number;
  childId: number;
  relationId: number;
  kind: "aggregation" | "nesting" | "containment";
}

function reference(entity: StepEntity, name: string): number | undefined {
  const value = entity.attributes[name];
  return value?.kind === "reference" ? value.id : undefined;
}

/** Read IFC spatial and decomposition links, preserving ambiguous links in malformed files. */
export function readIfcSpatialConnections(entities: readonly StepEntity[]): IfcSpatialConnection[] {
  const connections: IfcSpatialConnection[] = [];
  for (const entity of entities) {
    const type = entity.type.toUpperCase();
    let kind: IfcSpatialConnection["kind"];
    let parentAttribute: string;
    let childrenAttribute: string;
    if (type === "IFCRELAGGREGATES" || type === "IFCRELNESTS") {
      kind = type === "IFCRELAGGREGATES" ? "aggregation" : "nesting";
      parentAttribute = "RelatingObject";
      childrenAttribute = "RelatedObjects";
    } else if (type === "IFCRELCONTAINEDINSPATIALSTRUCTURE") {
      kind = "containment";
      parentAttribute = "RelatingStructure";
      childrenAttribute = "RelatedElements";
    } else continue;

    const parentId = reference(entity, parentAttribute);
    const children = entity.attributes[childrenAttribute];
    if (parentId === undefined || children?.kind !== "aggregate") continue;
    for (const child of children.values) {
      if (child.kind === "reference") connections.push({ parentId, childId: child.id, relationId: entity.id, kind });
    }
  }
  return connections;
}
