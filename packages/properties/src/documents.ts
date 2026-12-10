import type { StepValue } from "@jakkelab-aec/ifc-step-codec";
import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";

export interface IfcDocumentAssignment {
  relationId: number;
  documentId: number;
  referenceId?: number;
  source: "direct" | "type";
  typeObjectId?: number;
  identification: string;
  name: string;
  description?: string;
  location?: string;
  revision?: string;
  status?: string;
}

export interface IfcProductDocuments {
  productId: number;
  assignments: IfcDocumentAssignment[];
  issues: string[];
}

const refs = (value: StepValue | undefined): number[] | null => value?.kind === "aggregate" &&
  value.values.every((entry) => entry.kind === "reference") ?
    value.values.map((entry) => (entry as { id: number }).id) : null;
const str = (value: StepValue | undefined): string | undefined => value?.kind === "string" ? value.value : undefined;

/** Read IFC4 document links attached to a product or its type object. */
export function readIfcProductDocuments(entities: readonly StepEntity[], productId: number): IfcProductDocuments {
  if (!Number.isSafeInteger(productId) || productId < 1) throw new Error("Invalid IFC product id");
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  const result: IfcProductDocuments = { productId, assignments: [], issues: [] };
  const typeIds = new Set<number>();
  for (const relation of entities) {
    if (relation.type.toUpperCase() !== "IFCRELDEFINESBYTYPE" ||
      !refs(relation.attributes.RelatedObjects)?.includes(productId)) continue;
    if (relation.attributes.RelatingType?.kind === "reference") typeIds.add(relation.attributes.RelatingType.id);
  }
  for (const relation of entities) {
    if (relation.type.toUpperCase() !== "IFCRELASSOCIATESDOCUMENT") continue;
    const targets = refs(relation.attributes.RelatedObjects);
    if (!targets) continue;
    const direct = targets.includes(productId);
    const typeObjectId = targets.find((id) => typeIds.has(id));
    if (!direct && typeObjectId === undefined) continue;
    const link = relation.attributes.RelatingDocument;
    const target = link?.kind === "reference" ? byId.get(link.id) : undefined;
    if (!target) { result.issues.push(`Relation #${relation.id} has no document`); continue; }
    const reference = target.type.toUpperCase() === "IFCDOCUMENTREFERENCE" ? target : undefined;
    const documentRef = reference?.attributes.ReferencedDocument;
    const document = reference ? documentRef?.kind === "reference" ? byId.get(documentRef.id) : undefined :
      target.type.toUpperCase() === "IFCDOCUMENTINFORMATION" ? target : undefined;
    if (document && document.type.toUpperCase() !== "IFCDOCUMENTINFORMATION") {
      result.issues.push(`Invalid referenced document #${document.id}`); continue;
    }
    if (!reference && !document || reference && documentRef?.kind === "reference" && !document) {
      result.issues.push(`Unsupported document link at #${target.id}`); continue;
    }
    const identification = str(reference?.attributes.Identification) ?? str(document?.attributes.Identification);
    const name = str(reference?.attributes.Name) ?? str(document?.attributes.Name);
    if (!identification || !name) {
      result.issues.push(`Document #${target.id} has no identification or name`); continue;
    }
    const description = str(reference?.attributes.Description) ?? str(document?.attributes.Description);
    const location = str(reference?.attributes.Location) ?? str(document?.attributes.Location);
    const revision = str(document?.attributes.Revision);
    const status = document?.attributes.Status?.kind === "enum" ? document.attributes.Status.value : undefined;
    result.assignments.push({ relationId: relation.id, documentId: document?.id ?? target.id,
      ...(reference ? { referenceId: reference.id } : {}), source: direct ? "direct" : "type",
      ...(!direct ? { typeObjectId } : {}), identification, name,
      ...(description ? { description } : {}), ...(location ? { location } : {}),
      ...(revision ? { revision } : {}), ...(status ? { status } : {}) });
  }
  return result;
}
