import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parseSchema } from "@jakkelab-aec/ifc-express-parser";
import { compileSchema } from "@jakkelab-aec/ifc-schema-model";
import { readIfcGroupConnections, readStepFile } from "@jakkelab-aec/ifc-step-reader";

test("group building exposes its envelope members", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/group-building.ifc", import.meta.url), "utf8");
  assert.deepEqual(readIfcGroupConnections(readStepFile(source, model).entities), [
    { relationId: 93, groupId: 92, memberIds: [29, 34, 39, 44, 49, 54, 59, 84] },
  ]);
});

test("group reader preserves duplicate membership and assignment factor", () => {
  const ref = (id) => ({ kind: "reference", id });
  const entities = [{ id: 1, type: "IfcRelAssignsToGroupByFactor", attributes: {
    RelatingGroup: ref(2), RelatedObjects: { kind: "aggregate", values: [ref(3), ref(3)] },
    Factor: { kind: "real", value: 0.5 },
  } }];
  assert.deepEqual(readIfcGroupConnections(entities), [
    { relationId: 1, groupId: 2, memberIds: [3, 3], factor: 0.5 },
  ]);
});
