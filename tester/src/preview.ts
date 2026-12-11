import { splitStepArguments, type StepRecord } from "@jakkelab-aec/ifc-step-inspect/source";
import type { RelationshipIssue, ValueValidationResult } from "@jakkelab-aec/ifc-step-writer";
import type { IfcProductClassifications, IfcProductDocuments, IfcProductMaterials, IfcProductProperties } from "@jakkelab-aec/ifc-properties";
import type { IfcControlAssignment, IfcElementConnection, IfcGroupConnection, IfcOpeningConnection, IfcPortConnection, IfcProcessAssignment, IfcProcessSequence, IfcProductAssignment, IfcResourceAssignment, IfcSpatialConnection, IfcStructuralActivityConnection, IfcStructuralConnection, IfcSystemNetwork, IfcSystemService, IfcTaskSchedule, IfcTypeConnection } from "@jakkelab-aec/ifc-step-reader";

export interface PreviewMesh {
  recordId: number;
  productId?: number;
  positions: number[];
  indices: number[];
  color?: readonly [number, number, number];
  vertexColors?: number[];
  opacity?: number;
}

export interface PreviewResult {
  meshes: PreviewMesh[];
  triangleCount: number;
  skippedCount: number;
  notes: string[];
  coordinates: "raw" | "world-metres";
  geometryIssues: Array<{ productId: number; itemId?: number; code: string; message: string }>;
  valueValidation?: ValueValidationResult;
  relationshipIssues?: RelationshipIssue[];
  openingConnections?: IfcOpeningConnection[];
  spatialConnections?: IfcSpatialConnection[];
  typeConnections?: IfcTypeConnection[];
  groupConnections?: IfcGroupConnection[];
  productAssignments?: IfcProductAssignment[];
  controlAssignments?: IfcControlAssignment[];
  processAssignments?: IfcProcessAssignment[];
  processSequences?: IfcProcessSequence[];
  resourceAssignments?: IfcResourceAssignment[];
  taskSchedules?: IfcTaskSchedule[];
  systemServices?: IfcSystemService[];
  systemNetworks?: IfcSystemNetwork[];
  elementConnections?: IfcElementConnection[];
  portConnections?: IfcPortConnection[];
  structuralConnections?: IfcStructuralConnection[];
  structuralActivities?: IfcStructuralActivityConnection[];
  propertiesByProduct?: Record<number, IfcProductProperties>;
  materialsByProduct?: Record<number, IfcProductMaterials>;
  classificationsByProduct?: Record<number, IfcProductClassifications>;
  documentsByProduct?: Record<number, IfcProductDocuments>;
}

export const MAX_MESHES = 1_200;
export const MAX_POINTS = 350_000;
export const MAX_TRIANGLES = 250_000;

function listValues(value: string): string[] | null {
  const trimmed = value.trim();
  if (!trimmed.startsWith("(") || !trimmed.endsWith(")")) return null;
  return splitStepArguments(trimmed.slice(1, -1));
}

function triples(value: string, integers: boolean): number[][] | null {
  const rows = listValues(value);
  if (!rows) return null;
  const result: number[][] = [];
  for (const row of rows) {
    const items = listValues(row);
    if (!items || items.length !== 3) return null;
    const numbers = items.map(Number);
    if (numbers.some((number) => !Number.isFinite(number) || (integers && (!Number.isSafeInteger(number) || number < 1)))) {
      return null;
    }
    result.push(numbers);
  }
  return result;
}

function integerList(value: string): number[] | null {
  const values = listValues(value);
  if (!values) return null;
  const numbers = values.map(Number);
  if (numbers.some((number) => !Number.isSafeInteger(number) || number < 1)) return null;
  return numbers;
}

/** Developer preview of raw IfcTriangulatedFaceSet coordinates; placements and units are not resolved. */
export function buildRawTessellationPreview(records: StepRecord[]): PreviewResult {
  const byId = new Map(records.map((record) => [record.id, record]));
  const faces = records.filter((record) => record.type === "IFCTRIANGULATEDFACESET");
  const result: PreviewResult = { meshes: [], triangleCount: 0, skippedCount: 0,
    notes: [], coordinates: "raw", geometryIssues: [] };
  let pointBudget = 0;

  for (const face of faces) {
    if (result.meshes.length >= MAX_MESHES) {
      result.skippedCount++;
      continue;
    }
    const args = splitStepArguments(face.arguments);
    const pointId = /^#([1-9]\d*)$/.exec(args[0] ?? "");
    const pointRecord = pointId ? byId.get(Number(pointId[1])) : undefined;
    if (!pointRecord || pointRecord.type !== "IFCCARTESIANPOINTLIST3D") {
      result.skippedCount++;
      continue;
    }
    const pointArgs = splitStepArguments(pointRecord.arguments);
    const points = triples(pointArgs[0] ?? "", false);
    const triangles = triples(args[3] ?? "", true);
    const pnIndex = args[4] && args[4] !== "$" ? integerList(args[4]) : null;
    if (!points || !triangles || (args[4] && args[4] !== "$" && !pnIndex) ||
      pointBudget + points.length > MAX_POINTS || result.triangleCount + triangles.length > MAX_TRIANGLES) {
      result.skippedCount++;
      continue;
    }
    const indices: number[] = [];
    let invalid = false;
    for (const triangle of triangles) {
      for (const vertex of triangle) {
        const coordinate = pnIndex ? pnIndex[vertex - 1] : vertex;
        if (!coordinate || coordinate > points.length) {
          invalid = true;
          break;
        }
        indices.push(coordinate - 1);
      }
      if (invalid) break;
    }
    if (invalid) {
      result.skippedCount++;
      continue;
    }
    pointBudget += points.length;
    result.triangleCount += triangles.length;
    result.meshes.push({
      recordId: face.id,
      positions: points.flat(),
      indices,
    });
  }

  if (result.skippedCount > 0) result.notes.push(result.skippedCount + " tessellated face sets could not be previewed or exceeded the preview limit.");
  if (result.meshes.length > 0) result.notes.push("Raw coordinates only: object placements, unit conversion and mapped geometry are not applied.");
  if (result.meshes.length === 0) result.notes.push("No supported IfcTriangulatedFaceSet geometry found.");
  return result;
}
