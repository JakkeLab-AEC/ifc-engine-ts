import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parseSchema } from "@jakkelab-aec/ifc-express-parser";
import { compileSchema } from "@jakkelab-aec/ifc-schema-model";
import { readIfcProductAssignments, readStepFile } from "@jakkelab-aec/ifc-step-reader";

test("product assignment building links entrance columns to the relating product", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/product-assignment-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 83);
  assert.deepEqual(readIfcProductAssignments(entities), [
    { relationId: 83, relatingProductId: 82, relatedObjectIds: [73, 24] },
  ]);
});

test("product assignment reader preserves repeated related objects", () => {
  const ref = (id) => ({ kind: "reference", id });
  const entities = [{ id: 1, type: "IfcRelAssignsToProduct", attributes: {
    RelatingProduct: ref(2), RelatedObjects: { kind: "aggregate", values: [ref(3), ref(3)] },
  } }];
  assert.deepEqual(readIfcProductAssignments(entities), [
    { relationId: 1, relatingProductId: 2, relatedObjectIds: [3, 3] },
  ]);
});
