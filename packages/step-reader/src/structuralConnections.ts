import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";

export interface IfcStructuralConnection {
  relationId: number;
  memberId: number;
  connectionId: number;
  supportedLength?: number;
  conditionCoordinateSystemId?: number;
  connectionConstraintId?: number;
}

/** Read IFC structural member-to-connection links, including eccentric links. */
export function readIfcStructuralConnections(entities: readonly StepEntity[]): IfcStructuralConnection[] {
  const result: IfcStructuralConnection[] = [];
  for (const entity of entities) {
    const type = entity.type.toUpperCase();
    if (type !== "IFCRELCONNECTSSTRUCTURALMEMBER" && type !== "IFCRELCONNECTSWITHECCENTRICITY") continue;
    const member = entity.attributes.RelatingStructuralMember;
    const connection = entity.attributes.RelatedStructuralConnection;
    if (member?.kind !== "reference" || connection?.kind !== "reference") continue;
    const length = entity.attributes.SupportedLength;
    const coordinate = entity.attributes.ConditionCoordinateSystem;
    const constraint = entity.attributes.ConnectionConstraint;
    result.push({ relationId: entity.id, memberId: member.id, connectionId: connection.id,
      ...(length?.kind === "real" || length?.kind === "integer" ? { supportedLength: length.value } : {}),
      ...(coordinate?.kind === "reference" ? { conditionCoordinateSystemId: coordinate.id } : {}),
      ...(constraint?.kind === "reference" ? { connectionConstraintId: constraint.id } : {}) });
  }
  return result;
}
