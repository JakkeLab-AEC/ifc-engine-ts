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

test("an opening voids one element and a filling element fills one opening", () => {
  const entities = [
    { id: 1, type: "IfcRelVoidsElement", attributes: { RelatingBuildingElement: ref(10), RelatedOpeningElement: ref(20) } },
    { id: 2, type: "IfcRelVoidsElement", attributes: { RelatingBuildingElement: ref(11), RelatedOpeningElement: ref(20) } },
    { id: 3, type: "IfcRelFillsElement", attributes: { RelatingOpeningElement: ref(20), RelatedBuildingElement: ref(30) } },
    { id: 4, type: "IfcRelFillsElement", attributes: { RelatingOpeningElement: ref(21), RelatedBuildingElement: ref(30) } },
    { id: 5, type: "IfcRelFillsElement", attributes: { RelatingOpeningElement: ref(20), RelatedBuildingElement: ref(31) } },
  ];
  assert.deepEqual(validateIfcRelationships(entities).map(({ code, entityId }) => [code, entityId]), [
    ["MULTIPLE_VOIDING", 2], ["MULTIPLE_FILLING", 4],
  ]);
});

test("opening relationship fixture preserves the building and reports both duplicate inverse links", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/invalid-opening-relations-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 95);
  assert.deepEqual(validateIfcRelationships(entities).map(({ code, entityId }) => [code, entityId]), [
    ["MULTIPLE_VOIDING", 93], ["MULTIPLE_FILLING", 95],
  ]);
});

test("group relationship rejects a group assigning itself", () => {
  const entities = [{ id: 1, type: "IfcRelAssignsToGroup", attributes: {
    RelatingGroup: ref(2), RelatedObjects: list(2, 3),
  } }];
  assert.deepEqual(validateIfcRelationships(entities).map(({ code, entityId }) => [code, entityId]), [
    ["GROUP_SELF_REFERENCE", 1],
  ]);
});

test("product assignment rejects a product assigning itself", () => {
  const entities = [{ id: 1, type: "IfcRelAssignsToProduct", attributes: {
    RelatingProduct: ref(2), RelatedObjects: list(2, 3),
  } }];
  assert.deepEqual(validateIfcRelationships(entities).map(({ code, entityId }) => [code, entityId]), [
    ["PRODUCT_SELF_REFERENCE", 1],
  ]);
});

test("control assignment rejects a control assigning itself", () => {
  const entities = [{ id: 1, type: "IfcRelAssignsToControl", attributes: {
    RelatingControl: ref(2), RelatedObjects: list(2, 3),
  } }];
  assert.deepEqual(validateIfcRelationships(entities).map(({ code, entityId }) => [code, entityId]), [
    ["CONTROL_SELF_REFERENCE", 1],
  ]);
});

test("process assignment rejects a process assigning itself", () => {
  const entities = [{ id: 1, type: "IfcRelAssignsToProcess", attributes: {
    RelatingProcess: ref(2), RelatedObjects: list(2, 3),
  } }];
  assert.deepEqual(validateIfcRelationships(entities).map(({ code, entityId }) => [code, entityId]), [
    ["PROCESS_SELF_REFERENCE", 1],
  ]);
});

test("resource assignment rejects a resource assigning itself", () => {
  const entities = [{ id: 1, type: "IfcRelAssignsToResource", attributes: {
    RelatingResource: ref(2), RelatedObjects: list(2, 3),
  } }];
  assert.deepEqual(validateIfcRelationships(entities).map(({ code, entityId }) => [code, entityId]), [
    ["RESOURCE_SELF_REFERENCE", 1],
  ]);
});

test("one system has at most one services-buildings relation", () => {
  const entities = [
    { id: 1, type: "IfcRelServicesBuildings", attributes: { RelatingSystem: ref(3), RelatedBuildings: list(10) } },
    { id: 2, type: "IfcRelServicesBuildings", attributes: { RelatingSystem: ref(3), RelatedBuildings: list(11) } },
  ];
  assert.deepEqual(validateIfcRelationships(entities).map(({ code, entityId }) => [code, entityId]), [
    ["MULTIPLE_SYSTEM_SERVICE", 2],
  ]);
});

test("process sequence reports a direct and transitive cycle", () => {
  const sequence = (id, from, to) => ({ id, type: "IfcRelSequence", attributes: {
    RelatingProcess: ref(from), RelatedProcess: ref(to),
  } });
  assert.deepEqual(validateIfcRelationships([
    sequence(1, 10, 11), sequence(2, 11, 12), sequence(3, 12, 10), sequence(4, 13, 13),
  ]).map(({ code, entityId }) => [code, entityId]), [
    ["PROCESS_SEQUENCE_CYCLE", 3], ["PROCESS_SEQUENCE_CYCLE", 4],
  ]);
});

test("element connection rejects a self connection", () => {
  const entities = [{ id: 1, type: "IfcRelConnectsElements", attributes: {
    RelatingElement: ref(2), RelatedElement: ref(2),
  } }];
  assert.deepEqual(validateIfcRelationships(entities).map(({ code, entityId }) => [code, entityId]), [
    ["ELEMENT_SELF_CONNECTION", 1],
  ]);
});

test("path connection rejects priorities outside IFC's 0 to 100 range", () => {
  const entities = [{ id: 1, type: "IfcRelConnectsPathElements", attributes: {
    RelatingElement: ref(2), RelatedElement: ref(3),
    RelatingPriorities: { kind: "aggregate", values: [{ kind: "integer", value: 101 }] },
    RelatedPriorities: { kind: "aggregate", values: [{ kind: "integer", value: -1 }] },
  } }];
  assert.deepEqual(validateIfcRelationships(entities).map(({ code, entityId }) => [code, entityId]), [
    ["PATH_PRIORITY_RANGE", 1], ["PATH_PRIORITY_RANGE", 1],
  ]);
});

test("port connection rejects a self connection", () => {
  const entities = [{ id: 1, type: "IfcRelConnectsPorts", attributes: {
    RelatingPort: ref(2), RelatedPort: ref(2),
  } }];
  assert.deepEqual(validateIfcRelationships(entities).map(({ code, entityId }) => [code, entityId]), [
    ["PORT_SELF_CONNECTION", 1],
  ]);
});

test("structural activity can be assigned to only one element", () => {
  const entities = [
    { id: 1, type: "IfcRelConnectsStructuralActivity", attributes: {
      RelatingElement: ref(3), RelatedStructuralActivity: ref(5),
    } },
    { id: 2, type: "IfcRelConnectsStructuralActivity", attributes: {
      RelatingElement: ref(4), RelatedStructuralActivity: ref(5),
    } },
  ];
  assert.deepEqual(validateIfcRelationships(entities).map(({ code, entityId }) => [code, entityId]), [
    ["MULTIPLE_STRUCTURAL_ACTIVITY_ASSIGNMENT", 2],
  ]);
});
