import type { StepEntity } from "@jakkelab-aec/ifc-step-writer";
import type { TriangleMesh } from "./index.js";
import { createIfcProfileExtrusion } from "./extrusion.js";

/** Tessellate a rectangular IfcExtrudedAreaSolidTapered with aligned profile axes. */
export function createIfcTaperedRectangleExtrusion(entities: readonly StepEntity[], itemId: number): TriangleMesh {
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  const item = byId.get(itemId);
  if (item?.type.toUpperCase() !== "IFCEXTRUDEDAREASOLIDTAPERED") {
    throw new Error(`Expected IfcExtrudedAreaSolidTapered #${itemId}`);
  }
  const startRef = item.attributes.SweptArea;
  const endRef = item.attributes.EndSweptArea;
  const start = startRef?.kind === "reference" ? byId.get(startRef.id) : undefined;
  const end = endRef?.kind === "reference" ? byId.get(endRef.id) : undefined;
  if (start?.type.toUpperCase() !== "IFCRECTANGLEPROFILEDEF" ||
      end?.type.toUpperCase() !== "IFCRECTANGLEPROFILEDEF") {
    throw new Error("Unsupported tapered extrusion profile");
  }
  const positionId = (profile: StepEntity): number | null => {
    const value = profile.attributes.Position;
    return value?.kind === "reference" ? value.id : null;
  };
  if (positionId(start) !== positionId(end)) throw new Error("Unsupported tapered profile position change");
  const withProfile = (profileId: number) => entities.map((entity) => entity.id === itemId ? {
    ...entity, type: "IfcExtrudedAreaSolid", attributes: { ...item.attributes,
      SweptArea: { kind: "reference" as const, id: profileId } },
  } : entity);
  const lower = createIfcProfileExtrusion(withProfile(start.id), itemId);
  const upper = createIfcProfileExtrusion(withProfile(end.id), itemId);
  if (lower.points.length !== 8 || upper.points.length !== 8 || lower.triangles.length !== 12) {
    throw new Error("Invalid tapered rectangle mesh");
  }
  return { points: [...lower.points.slice(0, 4), ...upper.points.slice(4)], triangles: lower.triangles };
}
