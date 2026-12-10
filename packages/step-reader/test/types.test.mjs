import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parseSchema } from "@jakkelab-aec/ifc-express-parser";
import { compileSchema } from "@jakkelab-aec/ifc-schema-model";
import { readIfcTypeConnections, readStepFile } from "@jakkelab-aec/ifc-step-reader";

test("type links connect a typed slab to its type object", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/typed-properties-building.ifc", import.meta.url), "utf8");
  assert.deepEqual(readIfcTypeConnections(readStepFile(source, model).entities), [
    { relationId: 74, typeId: 73, productIds: [24] },
  ]);
});

test("type reader preserves conflicting and duplicate assignments", () => {
  const ref = (id) => ({ kind: "reference", id });
  const entities = [
    { id: 1, type: "IfcRelDefinesByType", attributes: { RelatingType: ref(10), RelatedObjects:
      { kind: "aggregate", values: [ref(20), ref(20)] } } },
    { id: 2, type: "IfcRelDefinesByType", attributes: { RelatingType: ref(11), RelatedObjects:
      { kind: "aggregate", values: [ref(20)] } } },
  ];
  assert.deepEqual(readIfcTypeConnections(entities), [
    { relationId: 1, typeId: 10, productIds: [20, 20] },
    { relationId: 2, typeId: 11, productIds: [20] },
  ]);
});
