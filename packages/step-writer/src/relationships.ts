import type { StepValue } from "@jakkelab-aec/ifc-step-codec";
import type { StepEntity } from "./index.js";

export interface RelationshipIssue {
  entityId: number;
  code: "AGGREGATE_CYCLE" | "MULTIPLE_DECOMPOSITION" | "MULTIPLE_CONTAINMENT" | "MULTIPLE_TYPE"
    | "MULTIPLE_VOIDING" | "MULTIPLE_FILLING" | "GROUP_SELF_REFERENCE" | "PRODUCT_SELF_REFERENCE"
    | "ELEMENT_SELF_CONNECTION" | "PATH_PRIORITY_RANGE" | "PORT_SELF_CONNECTION"
    | "MULTIPLE_STRUCTURAL_ACTIVITY_ASSIGNMENT" | "CONTROL_SELF_REFERENCE"
    | "PROCESS_SELF_REFERENCE" | "PROCESS_SEQUENCE_CYCLE" | "RESOURCE_SELF_REFERENCE"
    | "MULTIPLE_SYSTEM_SERVICE";
  message: string;
}

function reference(value: StepValue | undefined): number | undefined {
  return value?.kind === "reference" ? value.id : undefined;
}

function references(value: StepValue | undefined): number[] {
  return value?.kind === "aggregate" ? value.values.flatMap((item) => item.kind === "reference" ? [item.id] : []) : [];
}

/** Check IFC relationship rules that depend on more than one entity. Value/type validation is separate. */
export function validateIfcRelationships(entities: readonly StepEntity[]): RelationshipIssue[] {
  const issues: RelationshipIssue[] = [];
  const parents = new Map<number, { parent: number; relation: number }>();
  const containers = new Map<number, { container: number; relation: number }>();
  const types = new Map<number, { type: number; relation: number }>();
  const voidedBy = new Map<number, { element: number; relation: number }>();
  const fills = new Map<number, { opening: number; relation: number }>();
  const structuralActivities = new Map<number, { element: number; relation: number }>();
  const sequenceGraph = new Map<number, number[]>();
  const systemServices = new Map<number, number>();

  for (const entity of entities) {
    const name = entity.type.toUpperCase();
    if (name === "IFCRELAGGREGATES" || name === "IFCRELNESTS") {
      const parent = reference(entity.attributes.RelatingObject);
      if (parent === undefined) continue;
      for (const child of references(entity.attributes.RelatedObjects)) {
        if (child === parent) {
          issues.push({ entityId: entity.id, code: "AGGREGATE_CYCLE", message: `#${child} decomposes itself` });
          continue;
        }
        const earlier = parents.get(child);
        if (earlier) {
          issues.push({ entityId: entity.id, code: "MULTIPLE_DECOMPOSITION",
            message: `#${child} is already decomposed by #${earlier.parent} in relation #${earlier.relation}` });
        } else parents.set(child, { parent, relation: entity.id });
      }
    } else if (name === "IFCRELCONTAINEDINSPATIALSTRUCTURE") {
      const container = reference(entity.attributes.RelatingStructure);
      if (container === undefined) continue;
      for (const child of references(entity.attributes.RelatedElements)) {
        const earlier = containers.get(child);
        if (earlier) {
          issues.push({ entityId: entity.id, code: "MULTIPLE_CONTAINMENT",
            message: `#${child} is already contained in #${earlier.container} by relation #${earlier.relation}` });
        } else containers.set(child, { container, relation: entity.id });
      }
    } else if (name === "IFCRELASSIGNSTOGROUP" || name === "IFCRELASSIGNSTOGROUPBYFACTOR") {
      const group = reference(entity.attributes.RelatingGroup);
      if (group !== undefined && references(entity.attributes.RelatedObjects).includes(group)) {
        issues.push({ entityId: entity.id, code: "GROUP_SELF_REFERENCE",
          message: `Group #${group} assigns itself in relation #${entity.id}` });
      }
    } else if (name === "IFCRELASSIGNSTOPRODUCT") {
      const product = reference(entity.attributes.RelatingProduct);
      if (product !== undefined && references(entity.attributes.RelatedObjects).includes(product)) {
        issues.push({ entityId: entity.id, code: "PRODUCT_SELF_REFERENCE",
          message: `Product #${product} assigns itself in relation #${entity.id}` });
      }
    } else if (name === "IFCRELASSIGNSTOCONTROL") {
      const control = reference(entity.attributes.RelatingControl);
      if (control !== undefined && references(entity.attributes.RelatedObjects).includes(control)) {
        issues.push({ entityId: entity.id, code: "CONTROL_SELF_REFERENCE",
          message: `Control #${control} assigns itself in relation #${entity.id}` });
      }
    } else if (name === "IFCRELASSIGNSTOPROCESS") {
      const process = reference(entity.attributes.RelatingProcess);
      if (process !== undefined && references(entity.attributes.RelatedObjects).includes(process)) {
        issues.push({ entityId: entity.id, code: "PROCESS_SELF_REFERENCE",
          message: `Process #${process} assigns itself in relation #${entity.id}` });
      }
    } else if (name === "IFCRELASSIGNSTORESOURCE") {
      const resource = reference(entity.attributes.RelatingResource);
      if (resource !== undefined && references(entity.attributes.RelatedObjects).includes(resource)) {
        issues.push({ entityId: entity.id, code: "RESOURCE_SELF_REFERENCE",
          message: `Resource #${resource} assigns itself in relation #${entity.id}` });
      }
    } else if (name === "IFCRELSERVICESBUILDINGS") {
      const system = reference(entity.attributes.RelatingSystem);
      if (system === undefined) continue;
      const earlier = systemServices.get(system);
      if (earlier !== undefined) {
        issues.push({ entityId: entity.id, code: "MULTIPLE_SYSTEM_SERVICE",
          message: `System #${system} already services buildings by relation #${earlier}` });
      } else systemServices.set(system, entity.id);
    } else if (name === "IFCRELSEQUENCE") {
      const predecessor = reference(entity.attributes.RelatingProcess);
      const successor = reference(entity.attributes.RelatedProcess);
      if (predecessor === undefined || successor === undefined) continue;
      const visited = new Set<number>();
      const pending = [successor];
      let cyclic = predecessor === successor;
      while (!cyclic && pending.length) {
        const current = pending.pop()!;
        if (visited.has(current)) continue;
        if (current === predecessor) { cyclic = true; break; }
        visited.add(current);
        pending.push(...(sequenceGraph.get(current) ?? []));
      }
      if (cyclic) {
        issues.push({ entityId: entity.id, code: "PROCESS_SEQUENCE_CYCLE",
          message: `Process #${predecessor} → #${successor} closes a sequence cycle in relation #${entity.id}` });
      }
      const following = sequenceGraph.get(predecessor) ?? [];
      following.push(successor);
      sequenceGraph.set(predecessor, following);
    } else if (["IFCRELCONNECTSELEMENTS", "IFCRELCONNECTSPATHELEMENTS",
      "IFCRELCONNECTSWITHREALIZINGELEMENTS"].includes(name)) {
      const relating = reference(entity.attributes.RelatingElement);
      const related = reference(entity.attributes.RelatedElement);
      if (relating !== undefined && relating === related) {
        issues.push({ entityId: entity.id, code: "ELEMENT_SELF_CONNECTION",
          message: `Element #${relating} connects to itself in relation #${entity.id}` });
      }
      if (name === "IFCRELCONNECTSPATHELEMENTS") for (const field of ["RelatingPriorities", "RelatedPriorities"]) {
        const value = entity.attributes[field];
        if (value?.kind === "aggregate" && value.values.some((item) =>
          item.kind === "integer" && (item.value < 0 || item.value > 100))) {
          issues.push({ entityId: entity.id, code: "PATH_PRIORITY_RANGE",
            message: `${field} in relation #${entity.id} must be between 0 and 100` });
        }
      }
    } else if (name === "IFCRELCONNECTSPORTS") {
      const relating = reference(entity.attributes.RelatingPort);
      const related = reference(entity.attributes.RelatedPort);
      if (relating !== undefined && relating === related) {
        issues.push({ entityId: entity.id, code: "PORT_SELF_CONNECTION",
          message: `Port #${relating} connects to itself in relation #${entity.id}` });
      }
    } else if (name === "IFCRELCONNECTSSTRUCTURALACTIVITY") {
      const element = reference(entity.attributes.RelatingElement);
      const activity = reference(entity.attributes.RelatedStructuralActivity);
      if (element === undefined || activity === undefined) continue;
      const earlier = structuralActivities.get(activity);
      if (earlier) {
        issues.push({ entityId: entity.id, code: "MULTIPLE_STRUCTURAL_ACTIVITY_ASSIGNMENT",
          message: `Structural activity #${activity} is already assigned to #${earlier.element} by relation #${earlier.relation}` });
      } else structuralActivities.set(activity, { element, relation: entity.id });
    } else if (name === "IFCRELDEFINESBYTYPE") {
      const type = reference(entity.attributes.RelatingType);
      if (type === undefined) continue;
      for (const child of references(entity.attributes.RelatedObjects)) {
        const earlier = types.get(child);
        if (earlier) {
          issues.push({ entityId: entity.id, code: "MULTIPLE_TYPE",
            message: `#${child} is already typed by #${earlier.type} in relation #${earlier.relation}` });
        } else types.set(child, { type, relation: entity.id });
      }
    } else if (name === "IFCRELVOIDSELEMENT") {
      const element = reference(entity.attributes.RelatingBuildingElement);
      const opening = reference(entity.attributes.RelatedOpeningElement);
      if (element === undefined || opening === undefined) continue;
      const earlier = voidedBy.get(opening);
      if (earlier) {
        issues.push({ entityId: entity.id, code: "MULTIPLE_VOIDING",
          message: `#${opening} already voids #${earlier.element} in relation #${earlier.relation}` });
      } else voidedBy.set(opening, { element, relation: entity.id });
    } else if (name === "IFCRELFILLSELEMENT") {
      const opening = reference(entity.attributes.RelatingOpeningElement);
      const element = reference(entity.attributes.RelatedBuildingElement);
      if (opening === undefined || element === undefined) continue;
      const earlier = fills.get(element);
      if (earlier) {
        issues.push({ entityId: entity.id, code: "MULTIPLE_FILLING",
          message: `#${element} already fills #${earlier.opening} in relation #${earlier.relation}` });
      } else fills.set(element, { opening, relation: entity.id });
    }
  }

  const reportedCycles = new Set<string>();
  for (const child of parents.keys()) {
    const path: number[] = [];
    let current: number | undefined = child;
    while (current !== undefined) {
      const repeated = path.indexOf(current);
      if (repeated >= 0) {
        const cycle = path.slice(repeated);
        const key = [...cycle].sort((a, b) => a - b).join(",");
        if (!reportedCycles.has(key)) {
          reportedCycles.add(key);
          issues.push({ entityId: Math.max(...cycle.map((id) => parents.get(id)!.relation)), code: "AGGREGATE_CYCLE",
            message: `Decomposition cycle among ${cycle.map((id) => `#${id}`).join(" → ")}` });
        }
        break;
      }
      path.push(current);
      current = parents.get(current)?.parent;
    }
  }
  return issues;
}
