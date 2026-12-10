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

export interface IfcTaskSchedule {
  taskId: number;
  timeId: number;
  scheduleStart?: string;
  scheduleFinish?: string;
  scheduleDuration?: string;
  actualStart?: string;
  actualFinish?: string;
  completion?: number;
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

/** Read date and duration fields from the task's referenced IfcTaskTime. */
export function readIfcTaskSchedules(entities: readonly StepEntity[]): IfcTaskSchedule[] {
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  const result: IfcTaskSchedule[] = [];
  for (const entity of entities) {
    if (entity.type.toUpperCase() !== "IFCTASK") continue;
    const time = entity.attributes.TaskTime;
    if (time?.kind !== "reference") continue;
    const schedule = byId.get(time.id);
    if (!schedule || (schedule.type.toUpperCase() !== "IFCTASKTIME" &&
      schedule.type.toUpperCase() !== "IFCTASKTIMERECURRING")) continue;
    const dates = ["ScheduleStart", "ScheduleFinish", "ScheduleDuration", "ActualStart", "ActualFinish"] as const;
    const details: Record<string, string> = {};
    for (const name of dates) {
      const value = schedule.attributes[name];
      if (value?.kind === "string") details[name[0].toLowerCase() + name.slice(1)] = value.value;
    }
    const completion = schedule.attributes.Completion;
    result.push({ taskId: entity.id, timeId: time.id, ...details,
      ...(completion?.kind === "real" || completion?.kind === "integer"
        ? { completion: completion.value } : {}) });
  }
  return result;
}
