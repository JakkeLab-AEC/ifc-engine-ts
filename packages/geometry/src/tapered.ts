import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";
import type { TriangleMesh } from "./index.js";
import { createIfcProfileExtrusion } from "./extrusion.js";

/** Tessellate tapered profiles whose start and end contours share vertex order. */
export function createIfcTaperedProfileExtrusion(entities: readonly StepEntity[], itemId: number): TriangleMesh {
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  const item = byId.get(itemId);
  if (item?.type.toUpperCase() !== "IFCEXTRUDEDAREASOLIDTAPERED") {
    throw new Error(`Expected IfcExtrudedAreaSolidTapered #${itemId}`);
  }
  const startRef = item.attributes.SweptArea;
  const endRef = item.attributes.EndSweptArea;
  const start = startRef?.kind === "reference" ? byId.get(startRef.id) : undefined;
  const end = endRef?.kind === "reference" ? byId.get(endRef.id) : undefined;
  const profileType = start?.type.toUpperCase();
  if (!start || !end || !profileType || profileType !== end.type.toUpperCase() ||
      !["IFCRECTANGLEPROFILEDEF", "IFCCIRCLEPROFILEDEF", "IFCELLIPSEPROFILEDEF",
        "IFCTRAPEZIUMPROFILEDEF", "IFCROUNDEDRECTANGLEPROFILEDEF"].includes(profileType)) {
    throw new Error("Unsupported tapered extrusion profile");
  }
  const withProfile = (profileId: number) => entities.map((entity) => entity.id === itemId ? {
    ...entity, type: "IfcExtrudedAreaSolid", attributes: { ...item.attributes,
      SweptArea: { kind: "reference" as const, id: profileId } },
  } : entity);
  const lower = createIfcProfileExtrusion(withProfile(start.id), itemId);
  const upper = createIfcProfileExtrusion(withProfile(end.id), itemId);
  const vertexCount = lower.points.length / 2;
  if (!Number.isInteger(vertexCount) || vertexCount < 3 ||
      upper.points.length !== lower.points.length ||
      lower.triangles.length !== vertexCount * 4 - 4) {
    throw new Error("Invalid tapered profile mesh");
  }
  return { points: [...lower.points.slice(0, vertexCount), ...upper.points.slice(vertexCount)], triangles: lower.triangles };
}

/** Backward-compatible rectangular-only entry point. */
export function createIfcTaperedRectangleExtrusion(entities: readonly StepEntity[], itemId: number): TriangleMesh {
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  const item = byId.get(itemId);
  if (item?.type.toUpperCase() !== "IFCEXTRUDEDAREASOLIDTAPERED") {
    throw new Error(`Expected IfcExtrudedAreaSolidTapered #${itemId}`);
  }
  for (const key of ["SweptArea", "EndSweptArea"]) {
    const value = item.attributes[key];
    if (value?.kind !== "reference" || byId.get(value.id)?.type.toUpperCase() !== "IFCRECTANGLEPROFILEDEF") {
      throw new Error("Unsupported tapered extrusion profile");
    }
  }
  const startRef = item.attributes.SweptArea;
  const endRef = item.attributes.EndSweptArea;
  const startPosition = startRef?.kind === "reference" ? byId.get(startRef.id)?.attributes.Position : undefined;
  const endPosition = endRef?.kind === "reference" ? byId.get(endRef.id)?.attributes.Position : undefined;
  const positionId = (value: typeof startPosition) => value?.kind === "reference" ? value.id : null;
  if (positionId(startPosition) !== positionId(endPosition)) {
    throw new Error("Unsupported tapered profile position change");
  }
  return createIfcTaperedProfileExtrusion(entities, itemId);
}
