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
    if (segments && segments.kind !== "null") throw new Error("Indexed profile curve segments are not supported");
    const list = entity.attributes.Points?.kind === "reference" ? byId.get(entity.attributes.Points.id) : undefined;
    if (list?.type.toUpperCase() !== "IFCCARTESIANPOINTLIST2D") {
      throw new Error("Indexed profile curve requires IfcCartesianPointList2D");
    }
    const values = list.attributes.CoordList;
    if (values?.kind !== "aggregate" || values.values.length < 4) {
      throw new Error("Closed indexed profile requires at least three vertices");
    }
    vertices = values.values.map(point);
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
