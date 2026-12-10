import { parseSchema } from "@jakkelab-aec/ifc-express-parser";
import { resolveIfcTessellatedProducts } from "@jakkelab-aec/ifc-geometry";
import { compileSchema } from "@jakkelab-aec/ifc-schema-model";
import { readStepFile } from "@jakkelab-aec/ifc-step-reader";
import schemaText from "../../references/ifc4/IFC4_ADD2_TC1.exp?raw";
import { MAX_MESHES, MAX_POINTS, MAX_TRIANGLES, type PreviewResult } from "./preview";

const model = compileSchema(parseSchema(schemaText));

/** Resolve supported IFC4 products to world metres while respecting the tester's preview budget. */
export function buildWorldTessellationPreview(source: string): PreviewResult {
  const products = resolveIfcTessellatedProducts(readStepFile(source, model).entities);
  const result: PreviewResult = {
    meshes: [], triangleCount: 0, skippedCount: 0, notes: [], coordinates: "world-metres",
  };
  let pointCount = 0;
  for (const product of products) {
    if (result.meshes.length >= MAX_MESHES || pointCount + product.points.length > MAX_POINTS ||
      result.triangleCount + product.triangles.length > MAX_TRIANGLES) {
      result.skippedCount++;
      continue;
    }
    result.meshes.push({
      recordId: product.faceSetId,
      positions: product.points.flatMap((point) => [...point]),
      indices: product.triangles.flatMap((triangle) => triangle.map((index) => index - 1)),
    });
    pointCount += product.points.length;
    result.triangleCount += product.triangles.length;
  }
  if (result.skippedCount) result.notes.push(`${result.skippedCount} product meshes exceeded the preview limit.`);
  result.notes.push("Product placement and IFC SI length units were applied; coordinates are world metres.");
  if (!result.meshes.length) result.notes.push("No supported product-linked IfcTriangulatedFaceSet geometry found.");
  return result;
}
