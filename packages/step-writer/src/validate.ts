import type { SchemaModel } from "@jakkelab-aec/ifc-schema-model";
import type { StepValue } from "@jakkelab-aec/ifc-step-codec";
import type { StepEntity } from "./index.js";

export interface ValueValidationIssue {
  entityId: number;
  path: string;
  code: "TYPE_MISMATCH" | "CARDINALITY" | "MISSING_VALUE" | "UNKNOWN_ENTITY" | "DUPLICATE_GLOBAL_ID";
  message: string;
}

export interface ValueValidationResult {
  issues: ValueValidationIssue[];
  checkedAttributes: number;
  /** EXPRESS expressions outside this initial validator's grammar. */
  uncheckedAttributes: Array<{ entityId: number; path: string; expression: string }>;
}

/** Preflight common IFC4 value types and GlobalId uniqueness; most WHERE/UNIQUE rules are not evaluated. */
export function validateStepEntityValues(model: SchemaModel, entities: readonly StepEntity[]): ValueValidationResult {
  const result: ValueValidationResult = { issues: [], checkedAttributes: 0, uncheckedAttributes: [] };
  const definitions = new Map(model.entities.map((entity) => [entity.name.toUpperCase(), entity]));
  const types = new Map(model.types.map((type) => [type.name.toUpperCase(), type]));
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  const globalIds = new Map<string, number>();

  function fail(entityId: number, path: string, code: ValueValidationIssue["code"], message: string): void {
    result.issues.push({ entityId, path, code, message });
  }

  function isSubtype(actual: string, expected: string, seen = new Set<string>()): boolean {
    const key = actual.toUpperCase();
    if (key === expected.toUpperCase()) return true;
    if (seen.has(key)) return false;
    seen.add(key);
    return definitions.get(key)?.supertypes.some((parent) => isSubtype(parent, expected, seen)) ?? false;
  }

  function selectIncludes(selectName: string, candidate: string, seen = new Set<string>()): boolean {
    const key = selectName.toUpperCase();
    if (seen.has(key)) return false;
    seen.add(key);
    const select = types.get(key);
    if (!select || select.kind !== "select") return false;
    return select.members.some((member) => member.toUpperCase() === candidate.toUpperCase() ||
      (definitions.has(candidate.toUpperCase()) && definitions.has(member.toUpperCase()) && isSubtype(candidate, member)) ||
      selectIncludes(member, candidate, new Set(seen)));
  }

  function check(expression: string, value: StepValue, entityId: number, path: string, depth: number): boolean {
    if (depth > 32) return false;
    const text = expression.trim().replace(/^OPTIONAL\s+/i, "");
    const collection = /^(?:LIST|SET|BAG|ARRAY)\s*\[\s*(\d+)\s*:\s*(\d+|\?)\s*\]\s+OF\s+(?:UNIQUE\s+)?(.+)$/i.exec(text);
    if (collection) {
      if (value.kind !== "aggregate") {
        fail(entityId, path, "TYPE_MISMATCH", `Expected aggregate for ${text}`);
        return true;
      }
      const minimum = Number(collection[1]);
      const maximum = collection[2] === "?" ? Infinity : Number(collection[2]);
      if (value.values.length < minimum || value.values.length > maximum) {
        fail(entityId, path, "CARDINALITY", `Expected ${minimum}..${maximum === Infinity ? "?" : maximum} items`);
      }
      let supported = true;
      for (const [index, item] of value.values.entries()) {
        if (!check(collection[3], item, entityId, `${path}[${index + 1}]`, depth + 1)) supported = false;
      }
      return supported;
    }

    const entityDefinition = definitions.get(text.toUpperCase());
    if (entityDefinition) {
      const target = value.kind === "reference" ? byId.get(value.id) : undefined;
      if (!target || !isSubtype(target.type, entityDefinition.name)) {
        fail(entityId, path, "TYPE_MISMATCH", `Expected reference to ${entityDefinition.name}`);
      }
      return true;
    }

    const type = types.get(text.toUpperCase());
    if (type?.kind === "defined") return check(type.definition, value, entityId, path, depth + 1);
    if (type?.kind === "enumeration") {
      if (value.kind !== "enum" || !type.members.some((member) => member.toUpperCase() === value.value.toUpperCase())) {
        fail(entityId, path, "TYPE_MISMATCH", `Expected ${type.name} enumeration`);
      }
      return true;
    }
    if (type?.kind === "select") {
      if (value.kind === "reference") {
        const target = byId.get(value.id);
        if (!target || !selectIncludes(type.name, target.type)) fail(entityId, path, "TYPE_MISMATCH", `Expected ${type.name} entity member`);
        return true;
      }
      if (value.kind !== "typed" || !selectIncludes(type.name, value.type)) {
        fail(entityId, path, "TYPE_MISMATCH", `Expected typed ${type.name} member`);
        return true;
      }
      return check(value.type, value.value, entityId, path, depth + 1);
    }

    const stringType = /^STRING(?:\((\d+)\))?(\s+FIXED)?$/i.exec(text);
    if (stringType) {
      const length = value.kind === "string" ? Array.from(value.value).length : -1;
      const limit = stringType[1] ? Number(stringType[1]) : Infinity;
      if (length < 0 || length > limit || (stringType[2] && length !== limit)) {
        fail(entityId, path, "TYPE_MISMATCH", `Expected ${text}`);
      }
      return true;
    }
    if (/^INTEGER$/i.test(text)) {
      if (value.kind !== "integer" || !Number.isSafeInteger(value.value)) fail(entityId, path, "TYPE_MISMATCH", "Expected INTEGER");
      return true;
    }
    if (/^(?:REAL|NUMBER)$/i.test(text)) {
      if ((value.kind !== "real" && value.kind !== "integer") || !Number.isFinite(value.value))
        fail(entityId, path, "TYPE_MISMATCH", `Expected ${text}`);
      return true;
    }
    if (/^(?:BOOLEAN|LOGICAL)$/i.test(text)) {
      const allowed = /^BOOLEAN$/i.test(text) ? ["T", "F"] : ["T", "F", "U"];
      if (value.kind !== "enum" || !allowed.includes(value.value.toUpperCase()))
        fail(entityId, path, "TYPE_MISMATCH", `Expected ${text}`);
      return true;
    }
    return false;
  }

  for (const entity of entities) {
    const definition = definitions.get(entity.type.toUpperCase());
    if (!definition) {
      fail(entity.id, entity.type, "UNKNOWN_ENTITY", "Entity is absent from compiled schema");
      continue;
    }
    for (const attribute of definition.attributes) {
      if (attribute.derived) continue;
      const path = `${entity.type}.${attribute.name}`;
      const value = entity.attributes[attribute.name];
      if (!value || value.kind === "null") {
        if (!attribute.optional) fail(entity.id, path, "MISSING_VALUE", "Required value is missing");
        continue;
      }
      if (check(attribute.typeExpression, value, entity.id, path, 0)) result.checkedAttributes++;
      else result.uncheckedAttributes.push({ entityId: entity.id, path, expression: attribute.typeExpression });
    }
    if (definition.attributes.some((attribute) => attribute.name === "GlobalId")) {
      const value = entity.attributes.GlobalId;
      if (value?.kind === "string") {
        const earlier = globalIds.get(value.value);
        if (earlier !== undefined) fail(entity.id, `${entity.type}.GlobalId`, "DUPLICATE_GLOBAL_ID",
          `GlobalId is already used by entity #${earlier}`);
        else globalIds.set(value.value, entity.id);
      }
    }
  }
  return result;
}
