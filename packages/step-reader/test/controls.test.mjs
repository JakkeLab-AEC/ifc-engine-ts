import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parseSchema } from "@jakkelab-aec/ifc-express-parser";
import { compileSchema } from "@jakkelab-aec/ifc-schema-model";
import { readIfcControlAssignments, readStepFile } from "@jakkelab-aec/ifc-step-reader";

test("cost control links two building columns after IFC4 round-trip", async () => {
  const schema = compileSchema(parseSchema(await readFile("references/ifc4/IFC4_ADD2_TC1.exp", "utf8")));
  const entities = readStepFile(await readFile("fixtures/control-assignment-building.ifc", "utf8"), schema).entities;
  assert.deepEqual(readIfcControlAssignments(entities), [
    { relationId: 102, controlId: 101, relatedObjectIds: [73, 82] },
  ]);
});

test("control reader retains repeated relations and skips malformed ones", () => {
  const ref = (id) => ({ kind: "reference", id });
  const objects = { kind: "aggregate", values: [ref(4), ref(5)] };
  assert.deepEqual(readIfcControlAssignments([
    { id: 1, type: "IfcRelAssignsToControl", attributes: { RelatingControl: ref(3), RelatedObjects: objects } },
    { id: 2, type: "IfcRelAssignsToControl", attributes: { RelatingControl: ref(3), RelatedObjects: objects } },
    { id: 6, type: "IfcRelAssignsToControl", attributes: { RelatingControl: { kind: "null" }, RelatedObjects: objects } },
  ]), [
    { relationId: 1, controlId: 3, relatedObjectIds: [4, 5] },
    { relationId: 2, controlId: 3, relatedObjectIds: [4, 5] },
  ]);
});
