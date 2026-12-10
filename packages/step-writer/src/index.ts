import { entityModel, type SchemaModel } from "@ifc-engine/schema-model";
import { encodeStepString, encodeStepValue, type StepValue } from "@ifc-engine/step-codec";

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

function referencesOf(value: StepValue, output: number[], depth = 0): void {
  if (depth > 64) throw new Error("STEP value nesting limit exceeded");
  if (value.kind === "reference") output.push(value.id);
  else if (value.kind === "aggregate") {
    for (const entry of value.values) referencesOf(entry, output, depth + 1);
  } else if (value.kind === "typed") referencesOf(value.value, output, depth + 1);
}

/** Write simple STEP entity instances. Attribute values are not yet EXPRESS type-checked. */
export function writeStepFile(model: SchemaModel, entities: StepEntity[], header: StepHeader): string {
  if (!model.schema || !/^[A-Za-z_][A-Za-z_0-9]*$/.test(model.schema)) {
    throw new Error("Invalid schema name");
  }
  if (!header.fileName || !header.timestamp) throw new Error("FILE_NAME and timestamp are required");
  const byId = new Map<number, StepEntity>();
  for (const entity of entities) {
    if (!Number.isSafeInteger(entity.id) || entity.id < 1) throw new Error("Invalid entity id");
    if (byId.has(entity.id)) throw new Error("Duplicate entity id #" + entity.id);
    byId.set(entity.id, entity);
  }
  const data: string[] = [];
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
        if (!byId.has(id)) throw new Error("Dangling reference #" + id + " in entity #" + entity.id);
      }
      return encodeStepValue(value);
    });
    data.push("#" + entity.id + "=" + definition.name.toUpperCase() + "(" + values.join(",") + ");");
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
    ...data,
    "ENDSEC;",
    "END-ISO-10303-21;",
    "",
  ].join("\n");
}
