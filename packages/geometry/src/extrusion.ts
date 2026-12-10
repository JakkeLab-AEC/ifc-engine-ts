import type { StepValue } from "@jakkelab-aec/ifc-step-codec";
import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";
import earcut, { deviation } from "earcut";
import { transformTessellation, type Point3, type TriangleMesh } from "./index.js";
import { resolveIfcAxis2Placement3D } from "./placement.js";
import { triangulateSimplePolygon } from "./polygon.js";

function record(byId: Map<number, StepEntity>, value: StepValue | undefined, type: string): StepEntity {
  const entity = value?.kind === "reference" ? byId.get(value.id) : undefined;
  if (!entity || entity.type.toUpperCase() !== type.toUpperCase()) throw new Error(`Expected ${type} reference`);
  return entity;
}

function components(value: StepValue | undefined, size: number, label: string): number[] {
  if (value?.kind !== "aggregate" || value.values.length !== size || value.values.some((entry) =>
    (entry.kind !== "integer" && entry.kind !== "real") || !Number.isFinite(entry.value))) {
    throw new Error(`Invalid ${label}`);
  }
  return value.values.map((entry) => (entry as { value: number }).value);
}

function positive(value: StepValue | undefined, label: string): number {
  if ((value?.kind !== "real" && value?.kind !== "integer") || !Number.isFinite(value.value) || value.value <= 0) {
    throw new Error(`Invalid ${label}`);
  }
  return value.value;
}

function closedPolyline(byId: Map<number, StepEntity>, curve: StepValue | undefined):
  Array<readonly [number, number]> {
  const polyline = record(byId, curve, "IfcPolyline");
  const pointsValue = polyline.attributes.Points;
  if (pointsValue?.kind !== "aggregate" || pointsValue.values.length < 4) {
    throw new Error("Closed profile requires at least three polyline vertices");
  }
  const vertices = pointsValue.values.map((point) => components(
    record(byId, point, "IfcCartesianPoint").attributes.Coordinates, 2, "polyline point"));
  const first = vertices[0];
  const last = vertices.at(-1)!;
  if (Math.hypot(first[0] - last[0], first[1] - last[1]) > 1e-9) {
    throw new Error("IfcPolyline profile must be closed");
  }
  vertices.pop();
  const area2 = vertices.reduce((sum, [x, y], index) => {
    const next = vertices[(index + 1) % vertices.length];
    return sum + x * next[1] - next[0] * y;
  }, 0);
  if (Math.abs(area2) < 1e-12) throw new Error("Degenerate polyline profile");
  if (area2 < 0) vertices.reverse();
  triangulateSimplePolygon(vertices as Array<[number, number]>);
  return vertices as Array<[number, number]>;
}

function cross2(a: readonly [number, number], b: readonly [number, number], c: readonly [number, number]): number {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function insideContour(point: readonly [number, number], loop: readonly (readonly [number, number])[]): boolean {
  let inside = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const a = loop[j], b = loop[i];
    if (Math.abs(cross2(a, b, point)) < 1e-10 &&
      point[0] >= Math.min(a[0], b[0]) - 1e-10 && point[0] <= Math.max(a[0], b[0]) + 1e-10 &&
      point[1] >= Math.min(a[1], b[1]) - 1e-10 && point[1] <= Math.max(a[1], b[1]) + 1e-10) return false;
    if ((a[1] > point[1]) !== (b[1] > point[1]) &&
      point[0] < a[0] + (point[1] - a[1]) * (b[0] - a[0]) / (b[1] - a[1])) inside = !inside;
  }
  return inside;
}

function contoursIntersect(a: readonly (readonly [number, number])[],
  b: readonly (readonly [number, number])[]): boolean {
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) {
    const p = a[i], q = a[(i + 1) % a.length], r = b[j], s = b[(j + 1) % b.length];
    if (cross2(p, q, r) * cross2(p, q, s) <= 0 && cross2(r, s, p) * cross2(r, s, q) <= 0 &&
      Math.max(Math.min(p[0], q[0]), Math.min(r[0], s[0])) <= Math.min(Math.max(p[0], q[0]), Math.max(r[0], s[0])) &&
      Math.max(Math.min(p[1], q[1]), Math.min(r[1], s[1])) <= Math.min(Math.max(p[1], q[1]), Math.max(r[1], s[1]))) return true;
  }
  return false;
}

/** Tessellate supported IFC4 closed profile extrusions. */
export function createIfcProfileExtrusion(entities: readonly StepEntity[], itemId: number): TriangleMesh {
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  const item = byId.get(itemId);
  if (item?.type.toUpperCase() !== "IFCEXTRUDEDAREASOLID") throw new Error(`Expected IfcExtrudedAreaSolid #${itemId}`);
  const profile = item.attributes.SweptArea?.kind === "reference" ? byId.get(item.attributes.SweptArea.id) : undefined;
  const profileType = profile?.type.toUpperCase();
  if (!profile || !["IFCRECTANGLEPROFILEDEF", "IFCRECTANGLEHOLLOWPROFILEDEF",
    "IFCROUNDEDRECTANGLEPROFILEDEF",
    "IFCCIRCLEPROFILEDEF", "IFCCIRCLEHOLLOWPROFILEDEF", "IFCELLIPSEPROFILEDEF",
    "IFCARBITRARYCLOSEDPROFILEDEF", "IFCARBITRARYPROFILEDEFWITHVOIDS", "IFCISHAPEPROFILEDEF", "IFCTSHAPEPROFILEDEF",
    "IFCLSHAPEPROFILEDEF", "IFCUSHAPEPROFILEDEF", "IFCZSHAPEPROFILEDEF", "IFCCSHAPEPROFILEDEF",
    "IFCTRAPEZIUMPROFILEDEF"].includes(profileType!)) {
    throw new Error("Unsupported extrusion profile");
  }
  if (profile.attributes.ProfileType?.kind !== "enum" || profile.attributes.ProfileType.value.toUpperCase() !== "AREA") {
    throw new Error("Extrusion requires AREA profile");
  }
  const outline: Array<readonly [number, number]> = ["IFCRECTANGLEPROFILEDEF", "IFCRECTANGLEHOLLOWPROFILEDEF"].includes(profileType!) ? (() => {
    const width = positive(profile.attributes.XDim, "rectangle XDim");
    const height = positive(profile.attributes.YDim, "rectangle YDim");
    return [[-width / 2, -height / 2], [width / 2, -height / 2],
      [width / 2, height / 2], [-width / 2, height / 2]];
  })() : profileType === "IFCROUNDEDRECTANGLEPROFILEDEF" ? (() => {
    const width = positive(profile.attributes.XDim, "rounded rectangle XDim");
    const height = positive(profile.attributes.YDim, "rounded rectangle YDim");
    const radius = positive(profile.attributes.RoundingRadius, "rounded rectangle RoundingRadius");
    if (2 * radius > Math.min(width, height)) throw new Error("Invalid rounded rectangle RoundingRadius");
    const x = width / 2, y = height / 2;
    const arcs = [[x - radius, y - radius], [-x + radius, y - radius],
      [-x + radius, -y + radius], [x - radius, -y + radius]];
    const vertices: Array<readonly [number, number]> = [];
    for (let corner = 0; corner < 4; corner++) {
      const [cx, cy] = arcs[corner];
      for (let segment = 0; segment <= 8; segment++) {
        const angle = (corner * 8 + segment) * Math.PI / 16;
        const point: readonly [number, number] = [cx + radius * Math.cos(angle),
          cy + radius * Math.sin(angle)];
        if (!vertices.length || Math.hypot(point[0] - vertices.at(-1)![0],
          point[1] - vertices.at(-1)![1]) > 1e-12) vertices.push(point);
      }
    }
    if (Math.hypot(vertices[0][0] - vertices.at(-1)![0],
      vertices[0][1] - vertices.at(-1)![1]) <= 1e-12) vertices.pop();
    return vertices;
  })() : profileType === "IFCTRAPEZIUMPROFILEDEF" ? (() => {
    const bottom = positive(profile.attributes.BottomXDim, "trapezium BottomXDim");
    const top = positive(profile.attributes.TopXDim, "trapezium TopXDim");
    const height = positive(profile.attributes.YDim, "trapezium YDim");
    const value = profile.attributes.TopXOffset;
    if ((value?.kind !== "real" && value?.kind !== "integer") || !Number.isFinite(value.value)) {
      throw new Error("Invalid trapezium TopXOffset");
    }
    const left = -bottom / 2 + value.value;
    return [[-bottom / 2, -height / 2], [bottom / 2, -height / 2],
      [left + top, height / 2], [left, height / 2]];
  })() : ["IFCCIRCLEPROFILEDEF", "IFCCIRCLEHOLLOWPROFILEDEF", "IFCELLIPSEPROFILEDEF"].includes(profileType!) ? (() => {
    const radiusX = profileType !== "IFCELLIPSEPROFILEDEF" ? positive(profile.attributes.Radius, "circle Radius") :
      positive(profile.attributes.SemiAxis1, "ellipse SemiAxis1");
    const radiusY = profileType !== "IFCELLIPSEPROFILEDEF" ? radiusX :
      positive(profile.attributes.SemiAxis2, "ellipse SemiAxis2");
    return Array.from({ length: 32 }, (_, index) => {
      const angle = index * 2 * Math.PI / 32;
      return [radiusX * Math.cos(angle), radiusY * Math.sin(angle)];
    });
  })() : profileType === "IFCISHAPEPROFILEDEF" ? (() => {
    const width = positive(profile.attributes.OverallWidth, "I-shape OverallWidth");
    const height = positive(profile.attributes.OverallDepth, "I-shape OverallDepth");
    const web = positive(profile.attributes.WebThickness, "I-shape WebThickness");
    const flange = positive(profile.attributes.FlangeThickness, "I-shape FlangeThickness");
    if (web >= width || 2 * flange >= height) throw new Error("Invalid I-shape thickness");
    for (const label of ["FilletRadius", "FlangeEdgeRadius", "FlangeSlope"] as const) {
      const value = profile.attributes[label];
      if (value && value.kind !== "null") {
        if ((value.kind !== "real" && value.kind !== "integer") || !Number.isFinite(value.value) ||
          Math.abs(value.value) > 1e-12) throw new Error(`Unsupported I-shape ${label}`);
      }
    }
    const x = width / 2, a = web / 2, y = height / 2, b = y - flange;
    return [[-x, -y], [x, -y], [x, -b], [a, -b], [a, b], [x, b],
      [x, y], [-x, y], [-x, b], [-a, b], [-a, -b], [-x, -b]];
  })() : profileType === "IFCTSHAPEPROFILEDEF" ? (() => {
    const depth = positive(profile.attributes.Depth, "T-shape Depth");
    const width = positive(profile.attributes.FlangeWidth, "T-shape FlangeWidth");
    const web = positive(profile.attributes.WebThickness, "T-shape WebThickness");
    const flange = positive(profile.attributes.FlangeThickness, "T-shape FlangeThickness");
    if (web >= width || flange >= depth) throw new Error("Invalid T-shape thickness");
    for (const label of ["FilletRadius", "FlangeEdgeRadius", "WebEdgeRadius", "WebSlope", "FlangeSlope"] as const) {
      const value = profile.attributes[label];
      if (value && value.kind !== "null") {
        if ((value.kind !== "real" && value.kind !== "integer") || !Number.isFinite(value.value) ||
          Math.abs(value.value) > 1e-12) throw new Error(`Unsupported T-shape ${label}`);
      }
    }
    const x = width / 2, a = web / 2, y = depth / 2, b = y - flange;
    return [[-a, -y], [a, -y], [a, b], [x, b], [x, y], [-x, y], [-x, b], [-a, b]];
  })() : profileType === "IFCLSHAPEPROFILEDEF" ? (() => {
    const depth = positive(profile.attributes.Depth, "L-shape Depth");
    const width = positive(profile.attributes.Width, "L-shape Width");
    const thickness = positive(profile.attributes.Thickness, "L-shape Thickness");
    if (thickness >= depth || thickness >= width) throw new Error("Invalid L-shape thickness");
    for (const label of ["FilletRadius", "EdgeRadius", "LegSlope"] as const) {
      const value = profile.attributes[label];
      if (value && value.kind !== "null") {
        if ((value.kind !== "real" && value.kind !== "integer") || !Number.isFinite(value.value) ||
          Math.abs(value.value) > 1e-12) throw new Error(`Unsupported L-shape ${label}`);
      }
    }
    const x = width / 2, y = depth / 2;
    return [[-x, -y], [x, -y], [x, -y + thickness], [-x + thickness, -y + thickness],
      [-x + thickness, y], [-x, y]];
  })() : profileType === "IFCUSHAPEPROFILEDEF" ? (() => {
    const depth = positive(profile.attributes.Depth, "U-shape Depth");
    const width = positive(profile.attributes.FlangeWidth, "U-shape FlangeWidth");
    const web = positive(profile.attributes.WebThickness, "U-shape WebThickness");
    const flange = positive(profile.attributes.FlangeThickness, "U-shape FlangeThickness");
    if (web >= width || 2 * flange >= depth) throw new Error("Invalid U-shape thickness");
    for (const label of ["FilletRadius", "EdgeRadius", "FlangeSlope"] as const) {
      const value = profile.attributes[label];
      if (value && value.kind !== "null") {
        if ((value.kind !== "real" && value.kind !== "integer") || !Number.isFinite(value.value) ||
          Math.abs(value.value) > 1e-12) throw new Error(`Unsupported U-shape ${label}`);
      }
    }
    const x = width / 2, y = depth / 2, innerX = -x + web, innerY = y - flange;
    return [[-x, -y], [x, -y], [x, -innerY], [innerX, -innerY],
      [innerX, innerY], [x, innerY], [x, y], [-x, y]];
  })() : profileType === "IFCZSHAPEPROFILEDEF" ? (() => {
    const depth = positive(profile.attributes.Depth, "Z-shape Depth");
    const width = positive(profile.attributes.FlangeWidth, "Z-shape FlangeWidth");
    const web = positive(profile.attributes.WebThickness, "Z-shape WebThickness");
    const flange = positive(profile.attributes.FlangeThickness, "Z-shape FlangeThickness");
    if (web >= width || 2 * flange >= depth) throw new Error("Invalid Z-shape thickness");
    for (const label of ["FilletRadius", "EdgeRadius"] as const) {
      const value = profile.attributes[label];
      if (value && value.kind !== "null") {
        if ((value.kind !== "real" && value.kind !== "integer") || !Number.isFinite(value.value) ||
          Math.abs(value.value) > 1e-12) throw new Error(`Unsupported Z-shape ${label}`);
      }
    }
    const y = depth / 2, left = -width + web / 2, right = width - web / 2;
    const wl = -web / 2, wr = web / 2;
    return [[left, -y], [wr, -y], [wr, y - flange], [right, y - flange],
      [right, y], [wl, y], [wl, -y + flange], [left, -y + flange]];
  })() : profileType === "IFCCSHAPEPROFILEDEF" ? (() => {
    const depth = positive(profile.attributes.Depth, "C-shape Depth");
    const width = positive(profile.attributes.Width, "C-shape Width");
    const wall = positive(profile.attributes.WallThickness, "C-shape WallThickness");
    const girth = positive(profile.attributes.Girth, "C-shape Girth");
    if (2 * wall >= width || 2 * wall >= depth || girth <= wall || 2 * girth >= depth) {
      throw new Error("Invalid C-shape thickness or girth");
    }
    const radius = profile.attributes.InternalFilletRadius;
    if (radius && radius.kind !== "null" &&
      ((radius.kind !== "real" && radius.kind !== "integer") || !Number.isFinite(radius.value) ||
        Math.abs(radius.value) > 1e-12)) throw new Error("Unsupported C-shape InternalFilletRadius");
    const x = width / 2, y = depth / 2;
    return [[-x, -y], [x, -y], [x, -y + girth], [x - wall, -y + girth],
      [x - wall, -y + wall], [-x + wall, -y + wall], [-x + wall, y - wall],
      [x - wall, y - wall], [x - wall, y - girth], [x, y - girth], [x, y], [-x, y]];
  })() : closedPolyline(byId, profile.attributes.OuterCurve);
  const depth = positive(item.attributes.Depth, "extrusion Depth");
  const direction = components(record(byId, item.attributes.ExtrudedDirection, "IfcDirection")
    .attributes.DirectionRatios, 3, "extrusion direction");
  const length = Math.hypot(...direction);
  if (length < 1e-12 || Math.abs(direction[2]) < 1e-12) throw new Error("Invalid extrusion direction");
  const displacement = direction.map((component) => component * depth / length);

  let origin = [0, 0];
  let xAxis = [1, 0];
  const profilePosition = profile.attributes.Position;
  if (profilePosition && profilePosition.kind !== "null") {
    const placement = record(byId, profilePosition, "IfcAxis2Placement2D");
    origin = components(record(byId, placement.attributes.Location, "IfcCartesianPoint")
      .attributes.Coordinates, 2, "profile position");
    const reference = placement.attributes.RefDirection;
    if (reference && reference.kind !== "null") {
      const axis = components(record(byId, reference, "IfcDirection").attributes.DirectionRatios, 2, "profile direction");
      const magnitude = Math.hypot(...axis);
      if (magnitude < 1e-12) throw new Error("Invalid profile direction");
      xAxis = axis.map((component) => component / magnitude);
    }
  }
  if (profileType === "IFCARBITRARYPROFILEDEFWITHVOIDS") {
    const innerCurves = profile.attributes.InnerCurves;
    if (innerCurves?.kind !== "aggregate" || !innerCurves.values.length) {
      throw new Error("Arbitrary profile requires at least one inner curve");
    }
    const holes = innerCurves.values.map((curve) => closedPolyline(byId, curve));
    if (holes.reduce((count, hole) => count + hole.length, outline.length) > 2048) {
      throw new Error("Too many profile vertices");
    }
    for (const hole of holes) {
      if (hole.some((point) => !insideContour(point, outline)) || contoursIntersect(outline, hole)) {
        throw new Error("Inner curve must lie inside outer curve");
      }
    }
    for (let i = 0; i < holes.length; i++) for (let j = i + 1; j < holes.length; j++) {
      if (contoursIntersect(holes[i], holes[j]) || insideContour(holes[i][0], holes[j]) ||
        insideContour(holes[j][0], holes[i])) throw new Error("Inner curves must not overlap");
    }
    const loops = [outline, ...holes];
    const planar = loops.flat();
    const holeIndices = holes.map((_, index) => loops.slice(0, index + 1).reduce((sum, loop) => sum + loop.length, 0));
    const flat = planar.flatMap(([x, y]) => [x, y]);
    const capIndices = earcut(flat, holeIndices, 2);
    if (!capIndices.length || deviation(flat, holeIndices, 2, capIndices) > 1e-8) {
      throw new Error("Cannot triangulate arbitrary profile voids");
    }
    const place = ([x, y]: readonly [number, number]): Point3 =>
      [origin[0] + xAxis[0] * x - xAxis[1] * y, origin[1] + xAxis[1] * x + xAxis[0] * y, 0];
    const bottom = planar.map(place);
    const count = bottom.length;
    const points: Point3[] = [...bottom, ...bottom.map(([x, y, z]) =>
      [x + displacement[0], y + displacement[1], z + displacement[2]] as Point3)];
    const triangles: Array<readonly [number, number, number]> = [];
    for (let index = 0; index < capIndices.length; index += 3) {
      const [a, b, c] = capIndices.slice(index, index + 3);
      if (Math.abs(cross2(planar[a], planar[b], planar[c])) < 1e-12) continue;
      const oriented = cross2(planar[a], planar[b], planar[c]) > 0 ? [a, b, c] : [a, c, b];
      triangles.push([oriented[0] + 1, oriented[2] + 1, oriented[1] + 1],
        [oriented[0] + count + 1, oriented[1] + count + 1, oriented[2] + count + 1]);
    }
    let offset = 0;
    for (const [loopIndex, loop] of loops.entries()) {
      for (let index = 0; index < loop.length; index++) {
        const a = offset + index + 1, b = offset + (index + 1) % loop.length + 1;
        if (loopIndex === 0) triangles.push([a, b, b + count], [a, b + count, a + count]);
        else triangles.push([a, b + count, b], [a, a + count, b + count]);
      }
      offset += loop.length;
    }
    const mesh: TriangleMesh = { points, triangles: direction[2] > 0 ? triangles :
      triangles.map(([a, b, c]) => [a, c, b]) };
    const position = item.attributes.Position;
    if (!position || position.kind === "null") return mesh;
    if (position.kind !== "reference") throw new Error("Invalid extrusion Position");
    return transformTessellation(mesh, { matrix: resolveIfcAxis2Placement3D(entities, position.id) });
  }
  const hollow = profileType === "IFCCIRCLEHOLLOWPROFILEDEF" || profileType === "IFCRECTANGLEHOLLOWPROFILEDEF";
  if (hollow) {
    const wall = positive(profile.attributes.WallThickness, "hollow WallThickness");
    if (profileType === "IFCRECTANGLEHOLLOWPROFILEDEF") {
      for (const label of ["InnerFilletRadius", "OuterFilletRadius"] as const) {
        const value = profile.attributes[label];
        if (value && value.kind !== "null" &&
          ((value.kind !== "real" && value.kind !== "integer") || !Number.isFinite(value.value) ||
            Math.abs(value.value) > 1e-12)) throw new Error(`Unsupported hollow rectangle ${label}`);
      }
    }
    const inner: Array<readonly [number, number]> = profileType === "IFCCIRCLEHOLLOWPROFILEDEF" ? (() => {
      const radius = positive(profile.attributes.Radius, "circle Radius");
      if (wall >= radius) throw new Error("Invalid hollow circle WallThickness");
      return outline.map(([x, y]) => [x * (radius - wall) / radius, y * (radius - wall) / radius]);
    })() : (() => {
      const width = positive(profile.attributes.XDim, "rectangle XDim");
      const height = positive(profile.attributes.YDim, "rectangle YDim");
      if (2 * wall >= width || 2 * wall >= height) throw new Error("Invalid hollow rectangle WallThickness");
      return [[-width / 2 + wall, -height / 2 + wall], [width / 2 - wall, -height / 2 + wall],
        [width / 2 - wall, height / 2 - wall], [-width / 2 + wall, height / 2 - wall]];
    })();
    const place = ([x, y]: readonly [number, number]): Point3 =>
      [origin[0] + xAxis[0] * x - xAxis[1] * y, origin[1] + xAxis[1] * x + xAxis[0] * y, 0];
    const outerBottom = outline.map(place);
    const innerBottom = inner.map(place);
    const shift = ([x, y, z]: Point3): Point3 =>
      [x + displacement[0], y + displacement[1], z + displacement[2]];
    const count = outline.length;
    const points: Point3[] = [...outerBottom, ...innerBottom,
      ...outerBottom.map(shift), ...innerBottom.map(shift)];
    const triangles: Array<readonly [number, number, number]> = [];
    for (let index = 0; index < count; index++) {
      const a = index + 1, b = (index + 1) % count + 1;
      const ia = a + count, ib = b + count;
      const ta = a + 2 * count, tb = b + 2 * count;
      const tia = a + 3 * count, tib = b + 3 * count;
      triangles.push([a, ib, b], [a, ia, ib], [ta, tb, tib], [ta, tib, tia],
        [a, b, tb], [a, tb, ta], [ia, tib, ib], [ia, tia, tib]);
    }
    const mesh: TriangleMesh = { points, triangles: direction[2] > 0 ? triangles :
      triangles.map(([a, b, c]) => [a, c, b]) };
    const position = item.attributes.Position;
    if (!position || position.kind === "null") return mesh;
    if (position.kind !== "reference") throw new Error("Invalid extrusion Position");
    return transformTessellation(mesh, { matrix: resolveIfcAxis2Placement3D(entities, position.id) });
  }
  const corners: Point3[] = outline.map(([x, y]) =>
    [origin[0] + xAxis[0] * x - xAxis[1] * y, origin[1] + xAxis[1] * x + xAxis[0] * y, 0]);
  const points: Point3[] = [...corners, ...corners.map(([x, y, z]) =>
    [x + displacement[0], y + displacement[1], z + displacement[2]] as Point3)];
  const count = corners.length;
  const triangles: Array<readonly [number, number, number]> = [];
  const caps = profileType === "IFCARBITRARYCLOSEDPROFILEDEF" || profileType === "IFCISHAPEPROFILEDEF" ||
    profileType === "IFCTSHAPEPROFILEDEF" || profileType === "IFCLSHAPEPROFILEDEF" ||
    profileType === "IFCUSHAPEPROFILEDEF" || profileType === "IFCZSHAPEPROFILEDEF" ||
    profileType === "IFCCSHAPEPROFILEDEF" ?
    triangulateSimplePolygon(outline) : Array.from({ length: count - 2 }, (_, index) =>
      [0, index + 1, index + 2] as const);
  for (const [a, b, c] of caps) {
    triangles.push([a + 1, c + 1, b + 1], [count + a + 1, count + b + 1, count + c + 1]);
  }
  for (let index = 0; index < count; index++) {
    const a = index + 1;
    const b = (index + 1) % count + 1;
    triangles.push([a, b, b + count], [a, b + count, a + count]);
  }
  const mesh: TriangleMesh = { points, triangles: direction[2] > 0 ? triangles :
    triangles.map(([a, b, c]) => [a, c, b]) };
  const position = item.attributes.Position;
  if (!position || position.kind === "null") return mesh;
  if (position.kind !== "reference") throw new Error("Invalid extrusion Position");
  return transformTessellation(mesh, { matrix: resolveIfcAxis2Placement3D(entities, position.id) });
}

/** Compatibility helper restricted to IfcRectangleProfileDef. */
export function createIfcRectangleExtrusion(entities: readonly StepEntity[], itemId: number): TriangleMesh {
  const item = entities.find((entity) => entity.id === itemId);
  const sweptArea = item?.attributes.SweptArea;
  const profile = sweptArea?.kind === "reference" ?
    entities.find((entity) => entity.id === sweptArea.id) : undefined;
  if (profile?.type.toUpperCase() !== "IFCRECTANGLEPROFILEDEF") throw new Error("Expected IfcRectangleProfileDef");
  return createIfcProfileExtrusion(entities, itemId);
}
