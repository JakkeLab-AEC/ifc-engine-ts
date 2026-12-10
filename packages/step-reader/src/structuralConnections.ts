import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";

export interface IfcStructuralConnection {
  relationId: number;
  memberId: number;
  connectionId: number;
  supportedLength?: number;
  conditionCoordinateSystemId?: number;
  connectionConstraintId?: number;
}

export interface IfcStructuralActivityConnection {
  relationId: number;
  elementId: number;
  activityId: number;
  loadId?: number;
  loadType?: string;
  loadComponents?: Array<{ name: string; value: number }>;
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

/** Connect structural actions/reactions to a structural item or building element. */
export function readIfcStructuralActivities(entities: readonly StepEntity[]): IfcStructuralActivityConnection[] {
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  const result: IfcStructuralActivityConnection[] = [];
  for (const entity of entities) {
    if (entity.type.toUpperCase() !== "IFCRELCONNECTSSTRUCTURALACTIVITY") continue;
    const element = entity.attributes.RelatingElement;
    const activity = entity.attributes.RelatedStructuralActivity;
    if (element?.kind !== "reference" || activity?.kind !== "reference") continue;
    const load = byId.get(activity.id)?.attributes.AppliedLoad;
    const loadEntity = load?.kind === "reference" ? byId.get(load.id) : undefined;
    const components = loadEntity?.type.toUpperCase().startsWith("IFCSTRUCTURALLOAD")
      ? Object.entries(loadEntity.attributes).flatMap(([name, value]) =>
        (value.kind === "real" || value.kind === "integer") && Number.isFinite(value.value)
          ? [{ name, value: value.value }] : []) : [];
    result.push({ relationId: entity.id, elementId: element.id, activityId: activity.id,
      ...(load?.kind === "reference" ? { loadId: load.id } : {}),
      ...(loadEntity ? { loadType: loadEntity.type } : {}),
      ...(components.length ? { loadComponents: components } : {}) });
  }
  return result;
}
