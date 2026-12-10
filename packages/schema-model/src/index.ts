import type { EntityDeclaration, Schema } from "@jakkelab-aec/ifc-express-parser";

export interface SerializedAttribute {
  name: string;
  declaredIn: string;
  typeExpression: string;
  optional: boolean;
  /** A subtype redeclared this inherited explicit attribute as derived: encode '*' in STEP. */
  derived: boolean;
}

export interface EntityModel {
  name: string;
  abstract: boolean;
  supertypes: string[];
  /** Ordered positional slots of a STEP simple entity instance. INVERSE attributes are excluded. */
  attributes: SerializedAttribute[];
}

export interface SchemaModel {
  schema: string;
  entities: EntityModel[];
  types: Array<{ name: string; kind: "defined" | "enumeration" | "select"; definition: string; members: string[] }>;
}

const orderByName = <T extends { name: string }>(left: T, right: T) =>
  left.name < right.name ? -1 : left.name > right.name ? 1 : 0;

/** Compile EXPRESS declarations into deterministic STEP slot metadata. */
export function compileSchema(schema: Schema): SchemaModel {
  const definitions = new Map<string, EntityDeclaration>();
  for (const entity of schema.entities) {
    const key = entity.name.toUpperCase();
    if (definitions.has(key)) throw new Error("Duplicate entity " + entity.name);
    definitions.set(key, entity);
  }
  const compiled = new Map<string, EntityModel>();
  const visiting = new Set<string>();

  function compile(name: string): EntityModel {
    const key = name.toUpperCase();
    const cached = compiled.get(key);
    if (cached) return cached;
    const entity = definitions.get(key);
    if (!entity) throw new Error("Unknown supertype " + name);
    if (visiting.has(key)) throw new Error("Cyclic entity inheritance at " + entity.name);
    visiting.add(key);
    const attributes: SerializedAttribute[] = [];
    const inherited = new Set<string>();
    for (const supertype of entity.supertypes) {
      for (const attribute of compile(supertype).attributes) {
        const slot = (attribute.declaredIn + "." + attribute.name).toUpperCase();
        if (inherited.has(slot)) continue;
        inherited.add(slot);
        attributes.push({ ...attribute });
      }
    }
    for (const attribute of entity.attributes) {
      if (attributes.some((item) => item.name.toUpperCase() === attribute.name.toUpperCase())) {
        throw new Error("Duplicate inherited attribute " + entity.name + "." + attribute.name);
      }
      attributes.push({
        name: attribute.name,
        declaredIn: entity.name,
        typeExpression: attribute.typeExpression,
        optional: attribute.optional,
        derived: false,
      });
    }
    for (const derived of entity.derivedAttributes) {
      const match = /^SELF\s*\\\s*([A-Za-z_]\w*)\s*\.\s*([A-Za-z_]\w*)$/i.exec(derived.declaration);
      if (!match) continue; // A newly declared derived attribute has no STEP slot.
      const [, qualifier, attributeName] = match;
      const slot = attributes.find((attribute) =>
        attribute.name.toUpperCase() === attributeName.toUpperCase() &&
        attribute.declaredIn.toUpperCase() === qualifier.toUpperCase());
      if (!slot) throw new Error("Cannot resolve derived redeclaration " + entity.name + "." + derived.declaration);
      slot.derived = true;
    }
    const model: EntityModel = {
      name: entity.name,
      abstract: entity.abstract,
      supertypes: [...entity.supertypes],
      attributes,
    };
    visiting.delete(key);
    compiled.set(key, model);
    return model;
  }

  return {
    schema: schema.name,
    entities: schema.entities.map((entity) => compile(entity.name)).sort(orderByName),
    types: schema.types.map((type) => ({
      name: type.name,
      kind: type.kind,
      definition: type.definition,
      members: [...type.members],
    })).sort(orderByName),
  };
}

export function entityModel(model: SchemaModel, name: string): EntityModel | undefined {
  return model.entities.find((entity) => entity.name.toUpperCase() === name.toUpperCase());
}
