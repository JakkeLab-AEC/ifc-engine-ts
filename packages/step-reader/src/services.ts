import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";
import { readIfcGroupConnections } from "./groups.js";
import { readIfcPortConnections } from "./ports.js";

export interface IfcSystemService {
  relationId: number;
  systemId: number;
  spatialElementIds: number[];
}

export interface IfcSystemNetwork {
  systemId: number;
  spatialElementIds: number[];
  memberIds: number[];
  portIds: number[];
  portFlows: Array<{ portId: number; direction: string }>;
  portConnectionIds: number[];
}

/** Read system-to-building or other spatial-element service relationships. */
export function readIfcSystemServices(entities: readonly StepEntity[]): IfcSystemService[] {
  const result: IfcSystemService[] = [];
  for (const entity of entities) {
    if (entity.type.toUpperCase() !== "IFCRELSERVICESBUILDINGS") continue;
    const system = entity.attributes.RelatingSystem;
    const buildings = entity.attributes.RelatedBuildings;
    if (system?.kind !== "reference" || buildings?.kind !== "aggregate") continue;
    result.push({ relationId: entity.id, systemId: system.id,
      spatialElementIds: buildings.values.flatMap((value) => value.kind === "reference" ? [value.id] : []) });
  }
  return result;
}

/** Join a serviced system's group members with ports owned by those members. */
export function readIfcSystemNetworks(entities: readonly StepEntity[]): IfcSystemNetwork[] {
  const groups = readIfcGroupConnections(entities);
  const ports = readIfcPortConnections(entities);
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  return readIfcSystemServices(entities).map((service) => {
    const members = [...new Set(groups.filter((group) => group.groupId === service.systemId)
      .flatMap((group) => group.memberIds))];
    const memberSet = new Set(members);
    const portIds = [...new Set(ports.filter((port) => port.kind === "element" &&
      port.relatedElementId !== undefined && memberSet.has(port.relatedElementId))
      .map((port) => port.relatingPortId))];
    const portSet = new Set(portIds);
    const portFlows = portIds.flatMap((portId) => {
      const direction = byId.get(portId)?.attributes.FlowDirection;
      return direction?.kind === "enum" ? [{ portId, direction: direction.value }] : [];
    });
    const portConnectionIds = ports.filter((port) => port.kind === "ports" &&
      port.relatedPortId !== undefined && portSet.has(port.relatingPortId) &&
      portSet.has(port.relatedPortId)).map((port) => port.relationId);
    return { systemId: service.systemId, spatialElementIds: service.spatialElementIds,
      memberIds: members, portIds, portFlows, portConnectionIds };
  });
}
