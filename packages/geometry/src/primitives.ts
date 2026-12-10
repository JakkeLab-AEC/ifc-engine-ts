import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";
import type { StepValue } from "@jakkelab-aec/ifc-step-codec";
import { transformTessellation, type Point3, type Triangle, type TriangleMesh } from "./index.js";
import { resolveIfcAxis2Placement3D } from "./placement.js";

function length(value: StepValue | undefined, label: string): number {
  if ((value?.kind !== "real" && value?.kind !== "integer") || !Number.isFinite(value.value) || value.value <= 0) {
    throw new Error(`Invalid IfcBlock ${label}`);
  }
  return value.value;
}

/** IFC4 block in its primitive placement, starting at (0,0,0). */
export function createIfcBlock(entities: readonly StepEntity[], itemId: number): TriangleMesh {
  const block = entities.find((item) => item.id === itemId);
  if (block?.type.toUpperCase() !== "IFCBLOCK") throw new Error(`Expected IfcBlock #${itemId}`);
  const x = length(block.attributes.XLength, "XLength");
  const y = length(block.attributes.YLength, "YLength");
  const z = length(block.attributes.ZLength, "ZLength");
  const points: Point3[] = [[0, 0, 0], [x, 0, 0], [x, y, 0], [0, y, 0],
    [0, 0, z], [x, 0, z], [x, y, z], [0, y, z]];
  const triangles: Triangle[] = [[1, 3, 2], [1, 4, 3], [5, 6, 7], [5, 7, 8],
    [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 4, 8], [3, 8, 7], [4, 1, 5], [4, 5, 8]];
  const position = block.attributes.Position;
  if (position?.kind !== "reference") throw new Error("Expected IfcBlock Position reference");
  return transformTessellation({ points, triangles }, {
    matrix: resolveIfcAxis2Placement3D(entities, position.id),
  });
}
