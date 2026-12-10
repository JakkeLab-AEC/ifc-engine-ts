export type Point2 = readonly [number, number];

function cross(a: Point2, b: Point2, c: Point2): number {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

/** Triangulate a simple polygon, retaining the supplied winding and zero-based vertex IDs. */
export function triangulateSimplePolygon(points: readonly Point2[]): Array<readonly [number, number, number]> {
  if (points.length < 3 || points.length > 512 ||
    points.some((point) => point.length !== 2 || point.some((value) => !Number.isFinite(value)))) {
    throw new Error("Invalid polygon outline");
  }
  const xs = points.map((point) => point[0]);
  const ys = points.map((point) => point[1]);
  const span = Math.max(1, Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  const epsilon = 1e-12 * span * span;
  if (!Number.isFinite(epsilon)) throw new Error("Invalid polygon coordinate range");
  const area2 = points.reduce((sum, point, index) => {
    const next = points[(index + 1) % points.length];
    return sum + point[0] * next[1] - next[0] * point[1];
  }, 0);
  if (!Number.isFinite(area2) || Math.abs(area2) <= epsilon) throw new Error("Degenerate polygon outline");
  const sign = Math.sign(area2);
  for (let index = 0; index < points.length; index++) {
    const a = points[index];
    const b = points[(index + 1) % points.length];
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) <= 1e-12 * span) {
      throw new Error("Duplicate polygon vertex");
    }
  }
  for (let index = 0; index < points.length; index++) {
    const a = points[index];
    const b = points[(index + 1) % points.length];
    if (Math.abs(cross(a, b, points[(index + 2) % points.length])) <= epsilon) {
      throw new Error("Collinear polygon vertices");
    }
    for (let other = index + 2; other < points.length; other++) {
      if ((other + 1) % points.length === index) continue;
      const c = points[other];
      const d = points[(other + 1) % points.length];
      const abC = cross(a, b, c);
      const abD = cross(a, b, d);
      const cdA = cross(c, d, a);
      const cdB = cross(c, d, b);
      const touches = (point: Point2, first: Point2, second: Point2) =>
        Math.abs(cross(first, second, point)) <= epsilon &&
        point[0] >= Math.min(first[0], second[0]) - 1e-12 * span &&
        point[0] <= Math.max(first[0], second[0]) + 1e-12 * span &&
        point[1] >= Math.min(first[1], second[1]) - 1e-12 * span &&
        point[1] <= Math.max(first[1], second[1]) + 1e-12 * span;
      if ((abC > epsilon && abD < -epsilon || abC < -epsilon && abD > epsilon) &&
        (cdA > epsilon && cdB < -epsilon || cdA < -epsilon && cdB > epsilon) ||
        touches(c, a, b) || touches(d, a, b) || touches(a, c, d) || touches(b, c, d)) {
        throw new Error("Self-intersecting polygon outline");
      }
    }
  }
  const remaining = points.map((_, index) => index);
  const triangles: Array<readonly [number, number, number]> = [];
  while (remaining.length > 3) {
    let ear = -1;
    for (let index = 0; index < remaining.length; index++) {
      const a = remaining[(index - 1 + remaining.length) % remaining.length];
      const b = remaining[index];
      const c = remaining[(index + 1) % remaining.length];
      if (sign * cross(points[a], points[b], points[c]) <= epsilon) continue;
      const contains = remaining.some((candidate) => candidate !== a && candidate !== b && candidate !== c &&
        sign * cross(points[a], points[b], points[candidate]) >= -epsilon &&
        sign * cross(points[b], points[c], points[candidate]) >= -epsilon &&
        sign * cross(points[c], points[a], points[candidate]) >= -epsilon);
      if (!contains) { ear = index; triangles.push([a, b, c]); break; }
    }
    if (ear < 0) throw new Error("Cannot triangulate polygon outline");
    remaining.splice(ear, 1);
  }
  triangles.push(remaining as [number, number, number]);
  return triangles;
}
