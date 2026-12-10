import earcut, { deviation } from "earcut";
import type { Point3, Triangle, TriangleMesh } from "./index.js";

export interface WallOpeningBounds {
  wallMin: Point3;
  wallMax: Point3;
  /** Opening coordinates in the wall's YZ plane. */
  openingMin: readonly [number, number];
  openingMax: readonly [number, number];
}

/** Build a single closed, axis-aligned wall shell with one rectangular through opening. */
export function createWallWithRectangularOpening(bounds: WallOpeningBounds): TriangleMesh {
  const { wallMin: [x0, y0, z0], wallMax: [x1, y1, z1],
    openingMin: [a, b], openingMax: [c, d] } = bounds;
  if (![x0, y0, z0, x1, y1, z1, a, b, c, d].every(Number.isFinite) ||
    !(x0 < x1 && y0 < a && a < c && c < y1 && z0 < b && b < d && d < z1)) {
    throw new Error("Invalid wall or rectangular opening bounds");
  }
  const outer: Array<readonly [number, number]> = [[y0, z0], [y1, z0], [y1, z1], [y0, z1]];
  const inner: Array<readonly [number, number]> = [[a, b], [a, d], [c, d], [c, b]];
  const outline = [...outer, ...inner];
  const flat = outline.flatMap(([y, z]) => [y, z]);
  const cap = earcut(flat, [4], 2);
  if (cap.length !== 24 || deviation(flat, [4], 2, cap) > 1e-10) {
    throw new Error("Cannot triangulate wall opening");
  }
  const points: Point3[] = [
    ...outline.map(([y, z]): Point3 => [x0, y, z]),
    ...outline.map(([y, z]): Point3 => [x1, y, z]),
  ];
  const triangles: Triangle[] = [];
  for (let index = 0; index < cap.length; index += 3) {
    const [a, b, c] = cap.slice(index, index + 3);
    const cross = (outline[b][0] - outline[a][0]) * (outline[c][1] - outline[a][1]) -
      (outline[b][1] - outline[a][1]) * (outline[c][0] - outline[a][0]);
    if (Math.abs(cross) < 1e-12) throw new Error("Degenerate wall opening cap");
    triangles.push(cross > 0 ? [a + 1, c + 1, b + 1] : [a + 1, b + 1, c + 1]);
    triangles.push(cross > 0 ? [a + 9, b + 9, c + 9] : [a + 9, c + 9, b + 9]);
  }
  for (const start of [0, 4]) for (let index = 0; index < 4; index++) {
    const a = start + index + 1;
    const b = start + (index + 1) % 4 + 1;
    triangles.push([a, b, b + 8], [a, b + 8, a + 8]);
  }
  return { points, triangles };
}
