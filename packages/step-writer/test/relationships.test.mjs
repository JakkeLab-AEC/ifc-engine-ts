import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parseSchema } from "@jakkelab-aec/ifc-express-parser";
import { compileSchema } from "@jakkelab-aec/ifc-schema-model";
import { readStepFile } from "@jakkelab-aec/ifc-step-reader";
import { validateIfcRelationships } from "@jakkelab-aec/ifc-step-writer";

const ref = (id) => ({ kind: "reference", id });
const list = (...ids) => ({ kind: "aggregate", values: ids.map(ref) });

test("building spatial relationships have one parent, container and type", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/material-profile-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.deepEqual(validateIfcRelationships(entities), []);

  const broken = [...entities,
    { id: 91, type: "IfcRelAggregates", attributes: { RelatingObject: ref(15), RelatedObjects: list(9) } },
    { id: 92, type: "IfcRelAggregates", attributes: { RelatingObject: ref(11), RelatedObjects: list(15) } },
    { id: 93, type: "IfcRelContainedInSpatialStructure", attributes: {
      RelatingStructure: ref(13), RelatedElements: list(24),
    } },
    { id: 94, type: "IfcRelDefinesByType", attributes: { RelatingType: ref(73), RelatedObjects: list(24) } },
  ];
  assert.deepEqual(validateIfcRelationships(broken).map(({ code, entityId }) => [code, entityId]), [
    ["MULTIPLE_DECOMPOSITION", 92], ["MULTIPLE_CONTAINMENT", 93], ["MULTIPLE_TYPE", 94],
    ["AGGREGATE_CYCLE", 91],
  ]);
});

test("invalid relationship building keeps geometry data while reporting three semantic issues", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/invalid-relationships-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 93);
  assert.deepEqual(validateIfcRelationships(entities).map(({ code }) => code), [
    "MULTIPLE_CONTAINMENT", "MULTIPLE_TYPE", "AGGREGATE_CYCLE",
  ]);
});
