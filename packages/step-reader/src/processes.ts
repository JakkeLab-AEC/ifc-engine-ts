import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";

export interface IfcProcessAssignment {
  relationId: number;
  processId: number;
  relatedObjectIds: number[];
  quantityInProcessId?: number;
}

export interface IfcProcessSequence {
  relationId: number;
  predecessorId: number;
  successorId: number;
  sequenceType?: string;
  timeLagId?: number;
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

/** Read ordered process dependencies without collapsing repeated edges. */
export function readIfcProcessSequences(entities: readonly StepEntity[]): IfcProcessSequence[] {
  const result: IfcProcessSequence[] = [];
  for (const entity of entities) {
    if (entity.type.toUpperCase() !== "IFCRELSEQUENCE") continue;
    const predecessor = entity.attributes.RelatingProcess;
    const successor = entity.attributes.RelatedProcess;
    if (predecessor?.kind !== "reference" || successor?.kind !== "reference") continue;
    const type = entity.attributes.SequenceType;
    const userType = entity.attributes.UserDefinedSequenceType;
    const lag = entity.attributes.TimeLag;
    result.push({ relationId: entity.id, predecessorId: predecessor.id, successorId: successor.id,
      ...(type?.kind === "enum" ? { sequenceType: type.value === "USERDEFINED" && userType?.kind === "string"
        ? userType.value : type.value } : {}),
      ...(lag?.kind === "reference" ? { timeLagId: lag.id } : {}) });
  }
  return result;
}
