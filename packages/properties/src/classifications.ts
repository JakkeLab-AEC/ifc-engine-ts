import type { StepValue } from "@jakkelab-aec/ifc-step-codec";
import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";

export interface IfcClassificationAssignment {
  relationId: number;
  classificationId: number;
  referenceId?: number;
  source: "direct" | "type";
  typeObjectId?: number;
  system: string;
  codePath: string[];
  name: string;
  description?: string;
  location?: string;
}

export interface IfcProductClassifications {
  productId: number;
  assignments: IfcClassificationAssignment[];
  issues: string[];
}

const refs = (value: StepValue | undefined): number[] | null => value?.kind === "aggregate" &&
  value.values.every((entry) => entry.kind === "reference") ?
    value.values.map((entry) => (entry as { id: number }).id) : null;
const str = (value: StepValue | undefined): string | undefined => value?.kind === "string" ? value.value : undefined;

/** Resolve IFC4 classification relations for a product and its type object. */
export function readIfcProductClassifications(entities: readonly StepEntity[], productId: number):
  IfcProductClassifications {
  if (!Number.isSafeInteger(productId) || productId < 1) throw new Error("Invalid IFC product id");
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  const result: IfcProductClassifications = { productId, assignments: [], issues: [] };
  const typeIds = new Set<number>();
  for (const relation of entities) {
    if (relation.type.toUpperCase() !== "IFCRELDEFINESBYTYPE" ||
      !refs(relation.attributes.RelatedObjects)?.includes(productId)) continue;
    if (relation.attributes.RelatingType?.kind === "reference") typeIds.add(relation.attributes.RelatingType.id);
  }
  for (const relation of entities) {
    if (relation.type.toUpperCase() !== "IFCRELASSOCIATESCLASSIFICATION") continue;
    const targets = refs(relation.attributes.RelatedObjects);
    if (!targets) continue;
    const direct = targets.includes(productId);
    const typeObjectId = targets.find((id) => typeIds.has(id));
    if (!direct && typeObjectId === undefined) continue;
    const classification = relation.attributes.RelatingClassification;
    if (classification?.kind !== "reference") {
      result.issues.push(`Relation #${relation.id} has no classification reference`); continue;
    }
    let current = byId.get(classification.id);
    const seen = new Set<number>();
    const path: StepEntity[] = [];
    while (current?.type.toUpperCase() === "IFCCLASSIFICATIONREFERENCE") {
      if (seen.has(current.id)) { result.issues.push(`Cyclic classification reference #${current.id}`); break; }
      seen.add(current.id);
      path.push(current);
      const source = current.attributes.ReferencedSource;
      current = source?.kind === "reference" ? byId.get(source.id) : undefined;
    }
    if (current?.type.toUpperCase() !== "IFCCLASSIFICATION") {
      result.issues.push(`Relation #${relation.id} has no valid classification system`); continue;
    }
    const leaf = path[0];
    const system = str(current.attributes.Name);
    if (!system) { result.issues.push(`Classification #${current.id} has no name`); continue; }
    const codes = path.reverse().map((entry) => str(entry.attributes.Identification)).filter((code): code is string => !!code);
    result.assignments.push({ relationId: relation.id, classificationId: current.id,
      ...(leaf ? { referenceId: leaf.id } : {}), source: direct ? "direct" : "type",
      ...(!direct ? { typeObjectId } : {}), system, codePath: codes,
      name: str(leaf?.attributes.Name) ?? system,
      ...(str(leaf?.attributes.Description) ? { description: str(leaf?.attributes.Description) } : {}),
      ...(str(leaf?.attributes.Location) ?? str(current.attributes.Location) ?
        { location: str(leaf?.attributes.Location) ?? str(current.attributes.Location) } : {}) });
  }
  return result;
}
