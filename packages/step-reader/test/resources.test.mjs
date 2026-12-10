import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parseSchema } from "@jakkelab-aec/ifc-express-parser";
import { compileSchema } from "@jakkelab-aec/ifc-schema-model";
import { readIfcResourceAssignments, readStepFile } from "@jakkelab-aec/ifc-step-reader";

test("labor resource links to the installation task after IFC4 round-trip", async () => {
  const schema = compileSchema(parseSchema(await readFile("references/ifc4/IFC4_ADD2_TC1.exp", "utf8")));
  const entities = readStepFile(await readFile("fixtures/resource-assignment-building.ifc", "utf8"), schema).entities;
  assert.deepEqual(readIfcResourceAssignments(entities), [
    { relationId: 108, resourceId: 107, relatedObjectIds: [103] },
  ]);
});

test("resource reader retains multiple assigned objects and skips missing resource", () => {
  const ref = (id) => ({ kind: "reference", id });
  assert.deepEqual(readIfcResourceAssignments([
    { id: 5, type: "IfcRelAssignsToResource", attributes: {
      RelatingResource: ref(1), RelatedObjects: { kind: "aggregate", values: [ref(2), ref(3)] },
    } },
    { id: 6, type: "IfcRelAssignsToResource", attributes: {
      RelatingResource: { kind: "null" }, RelatedObjects: { kind: "aggregate", values: [ref(2)] },
    } },
  ]), [{ relationId: 5, resourceId: 1, relatedObjectIds: [2, 3] }]);
});
