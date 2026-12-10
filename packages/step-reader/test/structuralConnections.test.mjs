import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parseSchema } from "@jakkelab-aec/ifc-express-parser";
import { compileSchema } from "@jakkelab-aec/ifc-schema-model";
import { readIfcStructuralActivities, readIfcStructuralConnections, readStepFile } from "@jakkelab-aec/ifc-step-reader";

test("structural member links survive the IFC4 building fixture", async () => {
  const schema = compileSchema(parseSchema(await readFile("references/ifc4/IFC4_ADD2_TC1.exp", "utf8")));
  const entities = readStepFile(await readFile("fixtures/structural-connection-building.ifc", "utf8"), schema).entities;
  assert.deepEqual(readIfcStructuralConnections(entities), [
    { relationId: 96, memberId: 93, connectionId: 95 },
    { relationId: 97, memberId: 94, connectionId: 95 },
  ]);
});

test("structural link reader keeps optional length, coordinate system and eccentricity", () => {
  const ref = (id) => ({ kind: "reference", id });
  assert.deepEqual(readIfcStructuralConnections([
    { id: 9, type: "IfcRelConnectsWithEccentricity", attributes: {
      RelatingStructuralMember: ref(3), RelatedStructuralConnection: ref(4),
      SupportedLength: { kind: "real", value: 1.25 }, ConditionCoordinateSystem: ref(5),
      ConnectionConstraint: ref(6),
    } },
    { id: 10, type: "IfcRelConnectsStructuralMember", attributes: {
      RelatingStructuralMember: ref(3), RelatedStructuralConnection: { kind: "null" },
    } },
  ]), [{ relationId: 9, memberId: 3, connectionId: 4, supportedLength: 1.25,
    conditionCoordinateSystemId: 5, connectionConstraintId: 6 }]);
});

test("structural point load follows the activity relation and applied load", async () => {
  const schema = compileSchema(parseSchema(await readFile("references/ifc4/IFC4_ADD2_TC1.exp", "utf8")));
  const entities = readStepFile(await readFile("fixtures/structural-load-building.ifc", "utf8"), schema).entities;
  assert.deepEqual(readIfcStructuralActivities(entities), [
    { relationId: 100, elementId: 95, activityId: 99, loadId: 98,
      loadType: "IfcStructuralLoadSingleForce", loadComponents: [{ name: "ForceZ", value: -12000 }] },
  ]);
});
