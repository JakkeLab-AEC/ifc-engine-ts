import { entityModel, type SchemaModel } from "@jakkelab-aec/ifc-schema-model";
import { encodeStepString, encodeStepValue, type StepValue } from "@jakkelab-aec/ifc-step-codec";
import { inspectIfc, type StepRecord } from "@jakkelab-aec/ifc-step-inspect";
export { compressIfcGuid, expandIfcGuid } from "./guid.js";
export { validateStepEntityValues, type ValueValidationIssue, type ValueValidationResult } from "./validate.js";
export { validateIfcRelationships, type RelationshipIssue } from "./relationships.js";

export interface StepEntity {
  id: number;
  type: string;
  /** EXPRESS attribute names (case sensitive), without inherited positional bookkeeping. */
  attributes: Record<string, StepValue>;
}

export interface StepHeader {
  fileName: string;
  /** Explicit timestamp keeps output deterministic, e.g. 2026-12-10T23:00:00. */
  timestamp: string;
  authors?: string[];
  organizations?: string[];
  preprocessorVersion?: string;
  originatingSystem?: string;
  authorization?: string;
  descriptions?: string[];
}

export interface WriteStepOptions {
  /** Records of unknown simple entity types retained by readStepFile. */
  opaqueRecords?: Array<Pick<StepRecord, "id" | "type" | "raw" | "sourceRaw">>;
}

function referencesOf(value: StepValue, output: number[], depth = 0): void {
  if (depth > 64) throw new Error("STEP value nesting limit exceeded");
  if (value.kind === "reference") output.push(value.id);
  else if (value.kind === "aggregate") {
    for (const entry of value.values) referencesOf(entry, output, depth + 1);
  } else if (value.kind === "typed") referencesOf(value.value, output, depth + 1);
}

/** Write simple STEP entities; direct Entity references are subtype-checked, other EXPRESS types are not. */
export function writeStepFile(
  model: SchemaModel, entities: StepEntity[], header: StepHeader, options: WriteStepOptions = {},
): string {
  if (!model.schema || !/^[A-Za-z_][A-Za-z_0-9]*$/.test(model.schema)) {
    throw new Error("Invalid schema name");
  }
  if (!header.fileName || !header.timestamp) throw new Error("FILE_NAME and timestamp are required");
  const ids = new Set<number>();
  const entitiesById = new Map<number, StepEntity>();
  const definitions = new Map(model.entities.map((definition) => [definition.name.toUpperCase(), definition]));
  const isSubtypeOf = (actual: string, expected: string, seen = new Set<string>()): boolean => {
    const key = actual.toUpperCase();
    if (key === expected.toUpperCase()) return true;
    if (seen.has(key)) return false;
    seen.add(key);
    return definitions.get(key)?.supertypes.some((parent) => isSubtypeOf(parent, expected, seen)) ?? false;
  };
  for (const entity of entities) {
    if (!Number.isSafeInteger(entity.id) || entity.id < 1) throw new Error("Invalid entity id");
    if (ids.has(entity.id)) throw new Error("Duplicate entity id #" + entity.id);
    ids.add(entity.id);
    entitiesById.set(entity.id, entity);
  }
  const data: Array<{ id: number; line: string }> = [];
  const opaqueReferences: Array<{ from: number; to: number }> = [];
  for (const record of options.opaqueRecords ?? []) {
    if (!Number.isSafeInteger(record.id) || record.id < 1) throw new Error("Invalid opaque entity id");
    if (ids.has(record.id)) throw new Error("Duplicate entity id #" + record.id);
    if (entityModel(model, record.type)) throw new Error("Known entity cannot be opaque: " + record.type);
    const retained = record.sourceRaw ?? record.raw;
    const probe = inspectIfc([
      "ISO-10303-21;", "HEADER;", "FILE_SCHEMA((" + encodeStepString(model.schema) + "));",
      "ENDSEC;", "DATA;", retained, "ENDSEC;", "END-ISO-10303-21;",
    ].join("\n"), { preserveRecordSource: true });
    const parsed = probe.records[0];
    if (probe.records.length !== 1 || !parsed || parsed.id !== record.id ||
      parsed.type !== record.type.toUpperCase() || parsed.raw !== record.raw.trim() ||
      parsed.sourceRaw !== retained.trim() ||
      probe.issues.some((issue) => issue.code !== "DANGLING_REF")) {
      throw new Error("Invalid opaque STEP record #" + record.id);
    }
    ids.add(record.id);
    data.push({ id: record.id, line: retained });
    for (const to of parsed.references) opaqueReferences.push({ from: record.id, to });
  }
  for (const reference of opaqueReferences) {
    if (!ids.has(reference.to)) {
      throw new Error("Dangling reference #" + reference.to + " in opaque entity #" + reference.from);
    }
  }
  for (const entity of [...entities].sort((left, right) => left.id - right.id)) {
    const definition = entityModel(model, entity.type);
    if (!definition) throw new Error("Unknown entity type " + entity.type);
    if (definition.abstract) throw new Error("Cannot instantiate abstract entity " + definition.name);
    const names = new Set(definition.attributes.map((attribute) => attribute.name));
    for (const name of Object.keys(entity.attributes)) {
      if (!names.has(name)) throw new Error("Unknown attribute " + definition.name + "." + name);
    }
    const values = definition.attributes.map((attribute) => {
      const value = entity.attributes[attribute.name];
      if (attribute.derived) {
        if (value !== undefined) throw new Error("Derived attribute must be omitted: " + definition.name + "." + attribute.name);
        return "*";
      }
      if (value === undefined) {
        if (!attribute.optional) throw new Error("Missing required attribute " + definition.name + "." + attribute.name);
        return "$";
      }
      if (value.kind === "derived") throw new Error("Unexpected derived value for " + definition.name + "." + attribute.name);
      if (value.kind === "null" && !attribute.optional) {
        throw new Error("Null required attribute " + definition.name + "." + attribute.name);
      }
      const references: number[] = [];
      referencesOf(value, references);
      for (const id of references) {
        if (!ids.has(id)) throw new Error("Dangling reference #" + id + " in entity #" + entity.id);
      }
      const entityType = /^(?:\w+\s+\[[^\]]+\]\s+OF\s+)?([A-Za-z_]\w*)$/i.exec(attribute.typeExpression)?.[1];
      if (entityType && definitions.has(entityType.toUpperCase())) {
        for (const id of references) {
          const target = entitiesById.get(id);
          if (target && !isSubtypeOf(target.type, entityType)) {
            throw new Error("Reference type mismatch #" + entity.id + "." + attribute.name +
              ": expected " + entityType + ", found " + target.type + " at #" + id);
          }
        }
      }
      return encodeStepValue(value);
    });
    data.push({ id: entity.id, line: "#" + entity.id + "=" + definition.name.toUpperCase() + "(" + values.join(",") + ");" });
  }
  const list = (values: string[]) => "(" + values.map(encodeStepString).join(",") + ")";
  return [
    "ISO-10303-21;",
    "HEADER;",
    "FILE_DESCRIPTION((" + (header.descriptions ?? ["ifc-engine-ts"]).map(encodeStepString).join(",") + "),'2;1');",
    "FILE_NAME(" + [
      encodeStepString(header.fileName),
      encodeStepString(header.timestamp),
      list(header.authors ?? []),
      list(header.organizations ?? []),
      encodeStepString(header.preprocessorVersion ?? "ifc-engine-ts"),
      encodeStepString(header.originatingSystem ?? "ifc-engine-ts"),
      encodeStepString(header.authorization ?? ""),
    ].join(",") + ");",
    "FILE_SCHEMA((" + encodeStepString(model.schema.toUpperCase()) + "));",
    "ENDSEC;",
    "DATA;",
    ...data.sort((left, right) => left.id - right.id).map((record) => record.line),
    "ENDSEC;",
    "END-ISO-10303-21;",
    "",
  ].join("\n");
}
