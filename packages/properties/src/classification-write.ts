import type { StepValue } from "@jakkelab-aec/ifc-step-codec";
import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";

export interface ClassificationCodeSpec {
  code: string;
  name: string;
  description?: string;
  location?: string;
}

export interface ClassificationEntitiesOptions {
  baseId: number;
  systemName: string;
  source?: string;
  edition?: string;
  location?: string;
  codePath: readonly ClassificationCodeSpec[];
  targetIds: readonly number[];
  relationGlobalId: string;
}

const ref = (id: number): StepValue => ({ kind: "reference", id });
const str = (value: string): StepValue => ({ kind: "string", value });
const refs = (ids: readonly number[]): StepValue => ({ kind: "aggregate", values: ids.map(ref) });

function checkText(value: string, label: string): void {
  if (!value.trim() || value.length > 255) throw new Error(`Invalid ${label}`);
}

function checkId(id: number): void {
  if (!Number.isSafeInteger(id) || id < 1) throw new Error("Invalid IFC entity id");
}

/** Create one IFC4 classification system, a reference chain and its product/type relation. */
export function createClassificationEntities(options: ClassificationEntitiesOptions): StepEntity[] {
  checkId(options.baseId);
  if (options.baseId + options.codePath.length + 1 > Number.MAX_SAFE_INTEGER) throw new Error("Classification ids overflow");
  checkText(options.systemName, "classification system name");
  if (!options.codePath.length) throw new Error("Classification needs at least one code");
  if (!options.targetIds.length || new Set(options.targetIds).size !== options.targetIds.length) {
    throw new Error("Classification targets must be nonempty and unique");
  }
  options.targetIds.forEach(checkId);
  if (!/^[0-3][0-9A-Za-z_$]{21}$/.test(options.relationGlobalId)) throw new Error("Invalid IFC GlobalId");
  const attributes: Record<string, StepValue> = { Name: str(options.systemName) };
  for (const [key, value] of [["Source", options.source], ["Edition", options.edition], ["Location", options.location]] as const) {
    if (value !== undefined) { checkText(value, `classification ${key}`); attributes[key] = str(value); }
  }
  const entities: StepEntity[] = [{ id: options.baseId, type: "IfcClassification", attributes }];
  let sourceId = options.baseId;
  const codes = new Set<string>();
  for (const spec of options.codePath) {
    checkText(spec.code, "classification code");
    checkText(spec.name, "classification name");
    if (codes.has(spec.code)) throw new Error("Duplicate classification code " + spec.code);
    codes.add(spec.code);
    const id = options.baseId + entities.length;
    const fields: Record<string, StepValue> = {
      Identification: str(spec.code), Name: str(spec.name), ReferencedSource: ref(sourceId),
    };
    if (spec.description !== undefined) fields.Description = str(spec.description);
    if (spec.location !== undefined) fields.Location = str(spec.location);
    entities.push({ id, type: "IfcClassificationReference", attributes: fields });
    sourceId = id;
  }
  entities.push({ id: options.baseId + entities.length, type: "IfcRelAssociatesClassification", attributes: {
    GlobalId: str(options.relationGlobalId), RelatedObjects: refs(options.targetIds),
    RelatingClassification: ref(sourceId),
  } });
  return entities;
}
