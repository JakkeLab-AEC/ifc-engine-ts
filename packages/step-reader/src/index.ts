import { entityModel, type SchemaModel } from "@jakkelab-aec/ifc-schema-model";
import { decodeStepValue, type StepValue } from "@jakkelab-aec/ifc-step-codec";
import { inspectIfc, splitStepArguments, type HeaderStatement, type IfcInspection, type StepRecord } from "@jakkelab-aec/ifc-step-inspect";
import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";
export { readIfcOpeningConnections, type IfcOpeningConnection } from "./openings.js";
export { readIfcSpatialConnections, type IfcSpatialConnection } from "./spatial.js";
export { readIfcTypeConnections, type IfcTypeConnection } from "./types.js";
export { readIfcGroupConnections, type IfcGroupConnection } from "./groups.js";
export { readIfcProductAssignments, type IfcProductAssignment } from "./products.js";
export { readIfcControlAssignments, type IfcControlAssignment } from "./controls.js";
export { readIfcProcessAssignments, readIfcProcessSequences, readIfcTaskSchedules,
  type IfcProcessAssignment, type IfcProcessSequence, type IfcTaskSchedule } from "./processes.js";
export { readIfcResourceAssignments, type IfcResourceAssignment } from "./resources.js";
export { readIfcSystemNetworks, readIfcSystemServices, type IfcSystemNetwork, type IfcSystemService } from "./services.js";
export { readIfcElementConnections, type IfcElementConnection } from "./connections.js";
export { readIfcPortConnections, type IfcPortConnection } from "./ports.js";
export { readIfcStructuralActivities, readIfcStructuralConnections, type IfcStructuralActivityConnection, type IfcStructuralConnection } from "./structuralConnections.js";

export interface ReadStepResult {
  schemaIdentifiers: string[];
  header: HeaderStatement[];
  entities: StepEntity[];
  /** Captured STEP statements for types absent from the model, including internal comments. */
  unknownRecords: StepRecord[];
}

/** Read simple entity instances against compiled positional slots; preserve unknown record text. */
export function readStepFile(source: string, model: SchemaModel): ReadStepResult {
  const inspection = inspectIfc(source, { preserveRecordSource: true });
  return readStepInspection(inspection, model);
}

/** Reuse a completed structural inspection when a caller already scanned a large file. */
export function readStepInspection(inspection: IfcInspection, model: SchemaModel,
  options: { maxValueChars?: number } = {}): ReadStepResult {
  const issue = inspection.issues[0];
  if (issue) throw new Error("Invalid STEP structure: " + issue.code + ": " + issue.message);
  if (inspection.truncated) throw new Error("STEP record inspection was truncated");
  if (!inspection.schemaIdentifiers.includes(model.schema.toUpperCase())) {
    throw new Error("FILE_SCHEMA does not match " + model.schema);
  }
  const entities: StepEntity[] = [];
  const unknownRecords: StepRecord[] = [];
  for (const record of inspection.records) {
    const definition = entityModel(model, record.type);
    if (!definition) {
      unknownRecords.push(record);
      continue;
    }
    const tokens = splitStepArguments(record.arguments);
    if (tokens.length !== definition.attributes.length) {
      throw new Error("Attribute count mismatch for #" + record.id + " " + definition.name +
        ": expected " + definition.attributes.length + ", found " + tokens.length);
    }
    const attributes: Record<string, StepValue> = Object.create(null) as Record<string, StepValue>;
    for (let index = 0; index < tokens.length; index++) {
      const slot = definition.attributes[index];
      const token = tokens[index];
      if (slot.derived) {
        if (token !== "*") throw new Error("Expected derived placeholder for #" + record.id + "." + slot.name);
        continue;
      }
      let value: StepValue;
      try {
        value = decodeStepValue(token, { maxChars: options.maxValueChars });
      } catch (error) {
        throw new Error("Invalid value for #" + record.id + "." + slot.name + ": " +
          (error instanceof Error ? error.message : String(error)));
      }
      if (value.kind === "derived") throw new Error("Unexpected derived value for #" + record.id + "." + slot.name);
      if (value.kind === "null" && !slot.optional) {
        throw new Error("Null required attribute #" + record.id + "." + slot.name);
      }
      attributes[slot.name] = value;
    }
    entities.push({ id: record.id, type: definition.name, attributes });
  }
  return {
    schemaIdentifiers: inspection.schemaIdentifiers,
    header: inspection.header,
    entities,
    unknownRecords,
  };
}
