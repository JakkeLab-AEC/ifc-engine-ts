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

/** Read a closed 2D straight-segment profile curve with positive winding. */
export function closedProfileCurve(byId: Map<number, StepEntity>, curve: StepValue | undefined):
  Array<[number, number]> {
  const entity = curve?.kind === "reference" ? byId.get(curve.id) : undefined;
  if (!entity) throw new Error("Expected profile curve reference");
  const kind = entity.type.toUpperCase();
  let vertices: Array<[number, number]>;
  if (kind === "IFCPOLYLINE") {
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
      const indices: number[] = [];
      for (const segment of segments.values) {
        if (segment.kind !== "typed" || segment.type.toUpperCase() !== "IFCLINEINDEX" ||
          segment.value.kind !== "aggregate" || segment.value.values.length < 2) {
          throw new Error("Only IfcLineIndex profile segments are supported");
        }
        const line = segment.value.values.map((entry) => {
          if (entry.kind !== "integer" || !Number.isSafeInteger(entry.value) ||
            entry.value < 1 || entry.value > coordinates.length) {
            throw new Error("Indexed profile point index is out of range");
          }
          return entry.value;
        });
        if (indices.length && indices.at(-1) !== line[0]) {
          throw new Error("Indexed profile segments must be consecutive");
        }
        indices.push(...(indices.length ? line.slice(1) : line));
      }
      vertices = indices.map((index) => coordinates[index - 1]);
    }
  } else throw new Error("Unsupported profile curve");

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
