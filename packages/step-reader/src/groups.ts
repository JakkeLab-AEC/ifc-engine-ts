import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";

export interface IfcGroupConnection {
  relationId: number;
  groupId: number;
  memberIds: number[];
  factor?: number;
}

/** Read IfcRelAssignsToGroup membership without hiding duplicate assignments. */
export function readIfcGroupConnections(entities: readonly StepEntity[]): IfcGroupConnection[] {
  const result: IfcGroupConnection[] = [];
  for (const entity of entities) {
    const type = entity.type.toUpperCase();
    if (type !== "IFCRELASSIGNSTOGROUP" && type !== "IFCRELASSIGNSTOGROUPBYFACTOR") continue;
    const group = entity.attributes.RelatingGroup;
    const members = entity.attributes.RelatedObjects;
    if (group?.kind !== "reference" || members?.kind !== "aggregate") continue;
    const factor = entity.attributes.Factor;
    result.push({ relationId: entity.id, groupId: group.id,
      memberIds: members.values.flatMap((value) => value.kind === "reference" ? [value.id] : []),
      ...((factor?.kind === "integer" || factor?.kind === "real") ? { factor: factor.value } : {}) });
  }
  return result;
}
