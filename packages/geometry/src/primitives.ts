import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";
import type { StepValue } from "@jakkelab-aec/ifc-step-codec";
import { transformTessellation, type Point3, type Triangle, type TriangleMesh } from "./index.js";
import { resolveIfcAxis2Placement3D } from "./placement.js";

function length(value: StepValue | undefined, label: string, primitive: string): number {
  if ((value?.kind !== "real" && value?.kind !== "integer") || !Number.isFinite(value.value) || value.value <= 0) {
    throw new Error(`Invalid ${primitive} ${label}`);
  }
  return value.value;
}

/** IFC4 block in its primitive placement, starting at (0,0,0). */
export function createIfcBlock(entities: readonly StepEntity[], itemId: number): TriangleMesh {
  const block = entities.find((item) => item.id === itemId);
  if (block?.type.toUpperCase() !== "IFCBLOCK") throw new Error(`Expected IfcBlock #${itemId}`);
  const x = length(block.attributes.XLength, "XLength", "IfcBlock");
  const y = length(block.attributes.YLength, "YLength", "IfcBlock");
  const z = length(block.attributes.ZLength, "ZLength", "IfcBlock");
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

/** IFC4 axis-aligned bounding box in product-local coordinates. */
export function createIfcBoundingBox(entities: readonly StepEntity[], itemId: number): TriangleMesh {
  const box = entities.find((item) => item.id === itemId);
  if (box?.type.toUpperCase() !== "IFCBOUNDINGBOX") throw new Error(`Expected IfcBoundingBox #${itemId}`);
  const cornerValue = box.attributes.Corner;
  const corner = cornerValue?.kind === "reference" ? entities.find((item) => item.id === cornerValue.id) : undefined;
  if (corner?.type.toUpperCase() !== "IFCCARTESIANPOINT") throw new Error("Expected IfcBoundingBox Corner point");
  const coordinates = corner.attributes.Coordinates;
  if (coordinates?.kind !== "aggregate" || coordinates.values.length !== 3 ||
    coordinates.values.some((value) => (value.kind !== "integer" && value.kind !== "real") || !Number.isFinite(value.value))) {
    throw new Error("Invalid IfcBoundingBox Corner coordinates");
  }
  const [cx, cy, cz] = coordinates.values.map((value) => (value as { value: number }).value);
  const x = length(box.attributes.XDim, "XDim", "IfcBoundingBox");
  const y = length(box.attributes.YDim, "YDim", "IfcBoundingBox");
  const z = length(box.attributes.ZDim, "ZDim", "IfcBoundingBox");
  const points: Point3[] = [[cx, cy, cz], [cx + x, cy, cz], [cx + x, cy + y, cz], [cx, cy + y, cz],
    [cx, cy, cz + z], [cx + x, cy, cz + z], [cx + x, cy + y, cz + z], [cx, cy + y, cz + z]];
  const triangles: Triangle[] = [[1, 3, 2], [1, 4, 3], [5, 6, 7], [5, 7, 8],
    [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 4, 8], [3, 8, 7], [4, 1, 5], [4, 5, 8]];
  return { points, triangles };
}

/** IFC4 circular cylinder with its bottom cap centred at the primitive origin. */
export function createIfcRightCircularCylinder(entities: readonly StepEntity[], itemId: number): TriangleMesh {
  const cylinder = entities.find((item) => item.id === itemId);
  if (cylinder?.type.toUpperCase() !== "IFCRIGHTCIRCULARCYLINDER") {
    throw new Error(`Expected IfcRightCircularCylinder #${itemId}`);
  }
  const height = length(cylinder.attributes.Height, "Height", "IfcRightCircularCylinder");
  const radius = length(cylinder.attributes.Radius, "Radius", "IfcRightCircularCylinder");
  const segments = 32;
  const bottom: Point3[] = Array.from({ length: segments }, (_, index) => {
    const angle = index * 2 * Math.PI / segments;
    return [radius * Math.cos(angle), radius * Math.sin(angle), 0];
  });
  const points: Point3[] = [...bottom, ...bottom.map(([x, y]) => [x, y, height] as Point3)];
  const triangles: Triangle[] = [];
  for (let index = 1; index < segments - 1; index++) {
    triangles.push([1, index + 2, index + 1], [segments + 1, segments + index + 1, segments + index + 2]);
  }
  for (let index = 0; index < segments; index++) {
    const a = index + 1, b = (index + 1) % segments + 1;
    triangles.push([a, b, b + segments], [a, b + segments, a + segments]);
  }
  const position = cylinder.attributes.Position;
  if (position?.kind !== "reference") throw new Error("Expected IfcRightCircularCylinder Position reference");
  return transformTessellation({ points, triangles }, {
    matrix: resolveIfcAxis2Placement3D(entities, position.id),
  });
}

/** IFC4 right circular cone with its base centred at the primitive origin. */
export function createIfcRightCircularCone(entities: readonly StepEntity[], itemId: number): TriangleMesh {
  const cone = entities.find((item) => item.id === itemId);
  if (cone?.type.toUpperCase() !== "IFCRIGHTCIRCULARCONE") {
    throw new Error(`Expected IfcRightCircularCone #${itemId}`);
  }
  const height = length(cone.attributes.Height, "Height", "IfcRightCircularCone");
  const radius = length(cone.attributes.BottomRadius, "BottomRadius", "IfcRightCircularCone");
  const segments = 32;
  const points: Point3[] = Array.from({ length: segments }, (_, index) => {
    const angle = index * 2 * Math.PI / segments;
    return [radius * Math.cos(angle), radius * Math.sin(angle), 0];
  });
  points.push([0, 0, height]);
  const triangles: Triangle[] = [];
  for (let index = 1; index < segments - 1; index++) triangles.push([1, index + 2, index + 1]);
  for (let index = 0; index < segments; index++) {
    triangles.push([index + 1, (index + 1) % segments + 1, segments + 1]);
  }
  const position = cone.attributes.Position;
  if (position?.kind !== "reference") throw new Error("Expected IfcRightCircularCone Position reference");
  return transformTessellation({ points, triangles }, {
    matrix: resolveIfcAxis2Placement3D(entities, position.id),
  });
}

/** IFC4 sphere centred at the primitive placement origin. */
export function createIfcSphere(entities: readonly StepEntity[], itemId: number): TriangleMesh {
  const sphere = entities.find((item) => item.id === itemId);
  if (sphere?.type.toUpperCase() !== "IFCSPHERE") throw new Error(`Expected IfcSphere #${itemId}`);
  const radius = length(sphere.attributes.Radius, "Radius", "IfcSphere");
  const longitude = 32, latitude = 16;
  const points: Point3[] = [[0, 0, radius]];
  for (let ring = 1; ring < latitude; ring++) {
    const polar = ring * Math.PI / latitude;
    for (let segment = 0; segment < longitude; segment++) {
      const angle = segment * 2 * Math.PI / longitude;
      points.push([radius * Math.sin(polar) * Math.cos(angle),
        radius * Math.sin(polar) * Math.sin(angle), radius * Math.cos(polar)]);
    }
  }
  points.push([0, 0, -radius]);
  const south = points.length;
  const triangles: Triangle[] = [];
  for (let segment = 0; segment < longitude; segment++) {
    const next = (segment + 1) % longitude;
    triangles.push([1, 2 + segment, 2 + next]);
  }
  for (let ring = 0; ring < latitude - 2; ring++) {
    const upper = 2 + ring * longitude, lower = upper + longitude;
    for (let segment = 0; segment < longitude; segment++) {
      const next = (segment + 1) % longitude;
      triangles.push([upper + segment, lower + segment, upper + next],
        [upper + next, lower + segment, lower + next]);
    }
  }
  const last = south - longitude;
  for (let segment = 0; segment < longitude; segment++) {
    triangles.push([last + segment, south, last + (segment + 1) % longitude]);
  }
  const position = sphere.attributes.Position;
  if (position?.kind !== "reference") throw new Error("Expected IfcSphere Position reference");
  return transformTessellation({ points, triangles }, {
    matrix: resolveIfcAxis2Placement3D(entities, position.id),
  });
}

/** IFC4 rectangular pyramid with its base centred at the primitive origin. */
export function createIfcRectangularPyramid(entities: readonly StepEntity[], itemId: number): TriangleMesh {
  const pyramid = entities.find((item) => item.id === itemId);
  if (pyramid?.type.toUpperCase() !== "IFCRECTANGULARPYRAMID") {
    throw new Error(`Expected IfcRectangularPyramid #${itemId}`);
  }
  const x = length(pyramid.attributes.XLength, "XLength", "IfcRectangularPyramid");
  const y = length(pyramid.attributes.YLength, "YLength", "IfcRectangularPyramid");
  const height = length(pyramid.attributes.Height, "Height", "IfcRectangularPyramid");
  const points: Point3[] = [[-x / 2, -y / 2, 0], [x / 2, -y / 2, 0],
    [x / 2, y / 2, 0], [-x / 2, y / 2, 0], [0, 0, height]];
  const triangles: Triangle[] = [[1, 3, 2], [1, 4, 3],
    [1, 2, 5], [2, 3, 5], [3, 4, 5], [4, 1, 5]];
  const position = pyramid.attributes.Position;
  if (position?.kind !== "reference") throw new Error("Expected IfcRectangularPyramid Position reference");
  return transformTessellation({ points, triangles }, {
    matrix: resolveIfcAxis2Placement3D(entities, position.id),
  });
}
