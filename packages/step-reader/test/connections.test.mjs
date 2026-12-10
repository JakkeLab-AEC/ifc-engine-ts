import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parseSchema } from "@jakkelab-aec/ifc-express-parser";
import { compileSchema } from "@jakkelab-aec/ifc-schema-model";
import { readIfcElementConnections, readStepFile } from "@jakkelab-aec/ifc-step-reader";

test("building wall and roof expose their element connection", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/element-connection-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 84);
  assert.deepEqual(readIfcElementConnections(entities), [
    { relationId: 84, relatingElementId: 29, relatedElementId: 59, connectionType: "elements" },
  ]);
});

test("element connection reader retains path and realizing subtypes", () => {
  const ref = (id) => ({ kind: "reference", id });
  const entities = [
    { id: 1, type: "IfcRelConnectsPathElements", attributes: { RelatingElement: ref(4), RelatedElement: ref(5) } },
    { id: 2, type: "IfcRelConnectsWithRealizingElements", attributes: {
      RelatingElement: ref(4), RelatedElement: ref(5),
      RealizingElements: { kind: "aggregate", values: [ref(6), ref(7)] },
      ConnectionType: { kind: "string", value: "bolted" },
    } },
  ];
  assert.deepEqual(readIfcElementConnections(entities), [
    { relationId: 1, relatingElementId: 4, relatedElementId: 5, connectionType: "path" },
    { relationId: 2, relatingElementId: 4, relatedElementId: 5, connectionType: "realizing",
      realizingElementIds: [6, 7], connectionLabel: "bolted" },
  ]);
});

test("path connection building preserves both wall priorities and endpoints", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/path-connection-building.ifc", import.meta.url), "utf8");
  const connections = readIfcElementConnections(readStepFile(source, model).entities);
  assert.deepEqual(connections.at(-1), {
    relationId: 85, relatingElementId: 29, relatedElementId: 34, connectionType: "path",
    relatingPriorities: [50], relatedPriorities: [40],
    relatingConnectionType: "ATEND", relatedConnectionType: "ATSTART",
  });
});
