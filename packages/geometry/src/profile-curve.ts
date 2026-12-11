import type { StepValue } from "@jakkelab-aec/ifc-step-codec";
import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";
import { triangulateSimplePolygon } from "./polygon.js";

function point(value: StepValue | undefined): [number, number] {
  if (value?.kind !== "aggregate" || value.values.length !== 2 || value.values.some((entry) =>
    (entry.kind !== "real" && entry.kind !== "integer") || !Number.isFinite(entry.value))) {
    throw new Error("Invalid profile curve point");
  }
  return [(value.values[0] as { value: number }).value, (value.values[1] as { value: number }).value];
}

function arcPoints(start: [number, number], middle: [number, number], end: [number, number]): Array<[number, number]> {
  const [ax, ay] = start, [bx, by] = middle, [cx, cy] = end;
  const determinant = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
  const scale = Math.max(1, Math.hypot(ax - bx, ay - by), Math.hypot(bx - cx, by - cy));
  if (Math.abs(determinant) < 1e-12 * scale * scale) throw new Error("Degenerate IfcArcIndex profile segment");
  const a2 = ax * ax + ay * ay, b2 = bx * bx + by * by, c2 = cx * cx + cy * cy;
  const ox = (a2 * (by - cy) + b2 * (cy - ay) + c2 * (ay - by)) / determinant;
  const oy = (a2 * (cx - bx) + b2 * (ax - cx) + c2 * (bx - ax)) / determinant;
  const radius = Math.hypot(ax - ox, ay - oy);
  const first = Math.atan2(ay - oy, ax - ox);
  const middleAngle = Math.atan2(by - oy, bx - ox);
  const last = Math.atan2(cy - oy, cx - ox);
  const wrap = (angle: number) => (angle % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
  const ccw = wrap(last - first);
  const sweep = wrap(middleAngle - first) < ccw ? ccw : ccw - 2 * Math.PI;
  const count = Math.max(2, Math.ceil(Math.abs(sweep) / (Math.PI / 16)));
  return Array.from({ length: count }, (_, index) => {
    if (index === count - 1) return end;
    const angle = first + sweep * (index + 1) / count;
    return [ox + radius * Math.cos(angle), oy + radius * Math.sin(angle)];
  });
}

/** Read a closed 2D profile curve with positive winding. */
export function closedProfileCurve(byId: Map<number, StepEntity>, curve: StepValue | undefined):
  Array<[number, number]> {
  const entity = curve?.kind === "reference" ? byId.get(curve.id) : undefined;
  if (!entity) throw new Error("Expected profile curve reference");
  const kind = entity.type.toUpperCase();
  let vertices: Array<[number, number]>;
  if (kind === "IFCCIRCLE") {
    const radius = entity.attributes.Radius;
    if ((radius?.kind !== "real" && radius?.kind !== "integer") ||
      !Number.isFinite(radius.value) || radius.value <= 0) throw new Error("Invalid profile circle radius");
    const placement = entity.attributes.Position?.kind === "reference" ?
      byId.get(entity.attributes.Position.id) : undefined;
    if (placement?.type.toUpperCase() !== "IFCAXIS2PLACEMENT2D") {
      throw new Error("Expected profile circle 2D placement");
    }
    const location = placement.attributes.Location?.kind === "reference" ?
      byId.get(placement.attributes.Location.id) : undefined;
    if (location?.type.toUpperCase() !== "IFCCARTESIANPOINT") {
      throw new Error("Expected profile circle location");
    }
    const [cx, cy] = point(location.attributes.Coordinates);
    const direction = placement.attributes.RefDirection?.kind === "reference" ?
      byId.get(placement.attributes.RefDirection.id) : undefined;
    const [dx, dy] = direction ? (() => {
      if (direction.type.toUpperCase() !== "IFCDIRECTION") throw new Error("Invalid profile circle direction");
      return point(direction.attributes.DirectionRatios);
    })() : [1, 0];
    const magnitude = Math.hypot(dx, dy);
    if (magnitude < 1e-12) throw new Error("Invalid profile circle direction");
    vertices = Array.from({ length: 65 }, (_, index) => {
      const angle = index * Math.PI * 2 / 64;
      const x = Math.cos(angle) * radius.value;
      const y = Math.sin(angle) * radius.value;
      return [cx + (dx * x - dy * y) / magnitude,
        cy + (dy * x + dx * y) / magnitude];
    });
  } else if (kind === "IFCPOLYLINE") {
    const values = entity.attributes.Points;
    if (values?.kind !== "aggregate" || values.values.length < 4) {
      throw new Error("Closed profile requires at least three polyline vertices");
    }
    vertices = values.values.map((value) => {
      const item = value.kind === "reference" ? byId.get(value.id) : undefined;
      if (item?.type.toUpperCase() !== "IFCCARTESIANPOINT") throw new Error("Expected IfcCartesianPoint reference");
      return point(item.attributes.Coordinates);
    });
  } else if (kind === "IFCINDEXEDPOLYCURVE") {
    const segments = entity.attributes.Segments;
    const list = entity.attributes.Points?.kind === "reference" ? byId.get(entity.attributes.Points.id) : undefined;
    if (list?.type.toUpperCase() !== "IFCCARTESIANPOINTLIST2D") {
      throw new Error("Indexed profile curve requires IfcCartesianPointList2D");
    }
    const values = list.attributes.CoordList;
    if (values?.kind !== "aggregate" || values.values.length < 3) {
      throw new Error("Closed indexed profile requires at least three vertices");
    }
    const coordinates = values.values.map(point);
    if (!segments || segments.kind === "null") vertices = coordinates;
    else {
      if (segments.kind !== "aggregate" || !segments.values.length) {
        throw new Error("Invalid indexed profile segments");
      }
      const sampled: Array<[number, number]> = [];
      let previous: number | undefined;
      for (const segment of segments.values) {
        const type = segment.kind === "typed" ? segment.type.toUpperCase() : undefined;
        if ((type !== "IFCLINEINDEX" && type !== "IFCARCINDEX") ||
          segment.kind !== "typed" || segment.value.kind !== "aggregate" ||
          segment.value.values.length < (type === "IFCARCINDEX" ? 3 : 2) ||
          (type === "IFCARCINDEX" && segment.value.values.length !== 3)) {
          throw new Error("Only IfcLineIndex and IfcArcIndex profile segments are supported");
        }
        const line = segment.value.values.map((entry) => {
          if (entry.kind !== "integer" || !Number.isSafeInteger(entry.value) ||
            entry.value < 1 || entry.value > coordinates.length) {
            throw new Error("Indexed profile point index is out of range");
          }
          return entry.value;
        });
        if (previous !== undefined && previous !== line[0]) {
          throw new Error("Indexed profile segments must be consecutive");
        }
        if (!sampled.length) sampled.push(coordinates[line[0] - 1]);
        if (type === "IFCARCINDEX") sampled.push(...arcPoints(...line.map((index) => coordinates[index - 1]) as
          [[number, number], [number, number], [number, number]]));
        else sampled.push(...line.slice(1).map((index) => coordinates[index - 1]));
        previous = line.at(-1);
      }
      vertices = sampled;
    }
  } else throw new Error("Unsupported profile curve");

  if (vertices.length > 2048) throw new Error("Too many profile curve vertices");

  const first = vertices[0], last = vertices.at(-1)!;
  if (Math.hypot(first[0] - last[0], first[1] - last[1]) > 1e-9) {
    throw new Error("Profile curve must be closed");
  }
  vertices.pop();
  const area2 = vertices.reduce((sum, [x, y], index) => {
    const next = vertices[(index + 1) % vertices.length];
    return sum + x * next[1] - next[0] * y;
  }, 0);
  if (Math.abs(area2) < 1e-12) throw new Error("Degenerate profile curve");
  if (area2 < 0) vertices.reverse();
  triangulateSimplePolygon(vertices);
  return vertices;
}
