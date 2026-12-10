import { parseSchema } from "@jakkelab-aec/ifc-express-parser";
import type { IfcInspection } from "@jakkelab-aec/ifc-step-inspect/source";
import { resolveIfcLengthUnitScale, resolveIfcProductMeshesReport } from "@jakkelab-aec/ifc-geometry";
import { compileSchema } from "@jakkelab-aec/ifc-schema-model";
import { readIfcControlAssignments, readIfcElementConnections, readIfcGroupConnections, readIfcOpeningConnections, readIfcPortConnections, readIfcProcessAssignments, readIfcProcessSequences, readIfcProductAssignments, readIfcResourceAssignments, readIfcSpatialConnections, readIfcStructuralActivities, readIfcStructuralConnections, readIfcSystemNetworks, readIfcSystemServices, readIfcTaskSchedules, readIfcTypeConnections, readStepInspection } from "@jakkelab-aec/ifc-step-reader";
import { validateIfcRelationships, validateStepEntityValues } from "@jakkelab-aec/ifc-step-writer";
import { readIfcProductClassifications, readIfcProductDocuments, readIfcProductMaterials, readIfcProductProperties } from "@jakkelab-aec/ifc-properties";
import schemaText from "../../references/ifc4/IFC4_ADD2_TC1.exp?raw";
import { MAX_MESHES, MAX_POINTS, MAX_TRIANGLES, type PreviewResult } from "./preview";

const model = compileSchema(parseSchema(schemaText));

/** Resolve supported IFC4 products to world metres while respecting the tester's preview budget. */
export function buildWorldTessellationPreview(inspection: IfcInspection): PreviewResult {
  const entities = readStepInspection(inspection, model, { maxValueChars: Number.MAX_SAFE_INTEGER }).entities;
  const validation = validateStepEntityValues(model, entities);
  const report = resolveIfcProductMeshesReport(entities);
  const lengthUnitScale = resolveIfcLengthUnitScale(entities);
  const products = report.meshes;
  const result: PreviewResult = {
    meshes: [], triangleCount: 0, skippedCount: report.issues.length, notes: [], coordinates: "world-metres",
    geometryIssues: report.issues,
    valueValidation: validation,
    relationshipIssues: validateIfcRelationships(entities),
    openingConnections: readIfcOpeningConnections(entities),
    spatialConnections: readIfcSpatialConnections(entities),
    typeConnections: readIfcTypeConnections(entities),
    groupConnections: readIfcGroupConnections(entities),
    productAssignments: readIfcProductAssignments(entities),
    controlAssignments: readIfcControlAssignments(entities),
    processAssignments: readIfcProcessAssignments(entities),
    processSequences: readIfcProcessSequences(entities),
    resourceAssignments: readIfcResourceAssignments(entities),
    taskSchedules: readIfcTaskSchedules(entities),
    systemServices: readIfcSystemServices(entities),
    systemNetworks: readIfcSystemNetworks(entities),
    elementConnections: readIfcElementConnections(entities),
    portConnections: readIfcPortConnections(entities),
    structuralConnections: readIfcStructuralConnections(entities),
    structuralActivities: readIfcStructuralActivities(entities),
    propertiesByProduct: {},
    materialsByProduct: {},
    classificationsByProduct: {},
    documentsByProduct: {},
  };
  let pointCount = 0;
  let budgetSkipped = 0;
  for (const product of products) {
    const coloured = product.faceColors?.length === product.triangles.length;
    const renderPoints = coloured ? product.triangles.length * 3 : product.points.length;
    if (result.meshes.length >= MAX_MESHES || pointCount + renderPoints > MAX_POINTS ||
      result.triangleCount + product.triangles.length > MAX_TRIANGLES) {
      result.skippedCount++;
      budgetSkipped++;
      continue;
    }
    result.meshes.push({
      recordId: product.itemId,
      productId: product.productId,
      positions: coloured ? product.triangles.flatMap((triangle) => triangle.flatMap((index) =>
        [...product.points[index - 1]])) : product.points.flatMap((point) => [...point]),
      indices: coloured ? Array.from({ length: renderPoints }, (_, index) => index) :
        product.triangles.flatMap((triangle) => triangle.map((index) => index - 1)),
      ...(coloured ? { vertexColors: product.faceColors!.flatMap((color) => [...color, ...color, ...color]) } : {}),
      ...(product.color ? { color: product.color } : {}),
      ...(product.opacity !== undefined ? { opacity: product.opacity } : {}),
    });
    pointCount += renderPoints;
    result.triangleCount += product.triangles.length;
  }
  if (budgetSkipped) result.notes.push(`${budgetSkipped} product meshes exceeded the preview limit.`);
  for (const productId of new Set(result.meshes.map((mesh) => mesh.productId).filter((id): id is number => id !== undefined))) {
    const properties = readIfcProductProperties(entities, productId);
    if (properties.sets.length || properties.issues.length) result.propertiesByProduct![productId] = properties;
    const materials = readIfcProductMaterials(entities, productId);
    if (materials.assignments.length || materials.issues.length) result.materialsByProduct![productId] = materials;
    const classifications = readIfcProductClassifications(entities, productId);
    if (classifications.assignments.length || classifications.issues.length) {
      result.classificationsByProduct![productId] = classifications;
    }
    const documents = readIfcProductDocuments(entities, productId);
    if (documents.assignments.length || documents.issues.length) result.documentsByProduct![productId] = documents;
  }
  for (const issue of report.issues.slice(0, 5)) {
    result.notes.push(`#${issue.productId}${issue.itemId ? ` / #${issue.itemId}` : ""}: ${issue.message}`);
  }
  if (report.issues.length > 5) result.notes.push(`${report.issues.length - 5} more product issues omitted.`);
  result.notes.push(`Product placement and project length units were applied (${lengthUnitScale} m/unit); coordinates are world metres.`);
  if (!result.meshes.length) result.notes.push("No supported product-linked geometry found.");
  return result;
}
