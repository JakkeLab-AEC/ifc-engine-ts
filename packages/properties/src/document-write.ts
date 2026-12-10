import type { StepValue } from "@jakkelab-aec/ifc-step-codec";
import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";

export interface DocumentEntitiesOptions {
  baseId: number;
  identification: string;
  name: string;
  description?: string;
  location?: string;
  revision?: string;
  status?: "DRAFT" | "FINALDRAFT" | "FINAL" | "REVISION" | "NOTDEFINED";
  targetIds: readonly number[];
  relationGlobalId: string;
}

const ref = (id: number): StepValue => ({ kind: "reference", id });
const str = (value: string): StepValue => ({ kind: "string", value });

function checkId(id: number): void {
  if (!Number.isSafeInteger(id) || id < 1) throw new Error("Invalid IFC entity id");
}

function checkText(value: string, label: string): void {
  if (!value.trim() || value.length > 255) throw new Error(`Invalid ${label}`);
}

/** Create IFC4 document information, a reference and a product/type association. */
export function createDocumentEntities(options: DocumentEntitiesOptions): StepEntity[] {
  checkId(options.baseId);
  if (options.baseId + 2 > Number.MAX_SAFE_INTEGER) throw new Error("Document ids overflow");
  checkText(options.identification, "document identification");
  checkText(options.name, "document name");
  if (!options.targetIds.length || new Set(options.targetIds).size !== options.targetIds.length) {
    throw new Error("Document targets must be nonempty and unique");
  }
  options.targetIds.forEach(checkId);
  if (!/^[0-3][0-9A-Za-z_$]{21}$/.test(options.relationGlobalId)) throw new Error("Invalid IFC GlobalId");
  const info: Record<string, StepValue> = { Identification: str(options.identification), Name: str(options.name) };
  if (options.description !== undefined) info.Description = str(options.description);
  if (options.revision !== undefined) { checkText(options.revision, "document revision"); info.Revision = str(options.revision); }
  if (options.status !== undefined) {
    if (!["DRAFT", "FINALDRAFT", "FINAL", "REVISION", "NOTDEFINED"].includes(options.status)) {
      throw new Error("Invalid document status");
    }
    info.Status = { kind: "enum", value: options.status };
  }
  const documentId = options.baseId;
  const referenceId = documentId + 1;
  const reference: Record<string, StepValue> = {
    Identification: str(options.identification), ReferencedDocument: ref(documentId),
  };
  if (options.location !== undefined) {
    checkText(options.location, "document location");
    reference.Location = str(options.location);
  }
  return [
    { id: documentId, type: "IfcDocumentInformation", attributes: info },
    { id: referenceId, type: "IfcDocumentReference", attributes: reference },
    { id: referenceId + 1, type: "IfcRelAssociatesDocument", attributes: {
      GlobalId: str(options.relationGlobalId),
      RelatedObjects: { kind: "aggregate", values: options.targetIds.map(ref) },
      RelatingDocument: ref(referenceId),
    } },
  ];
}
