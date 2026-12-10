import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parseSchema } from "@jakkelab-aec/ifc-express-parser";
import { compileSchema } from "@jakkelab-aec/ifc-schema-model";
import { readIfcPortConnections, readStepFile } from "@jakkelab-aec/ifc-step-reader";

test("port connection building exposes each port's pipe and opposite port", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/port-connection-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 92);
  assert.deepEqual(readIfcPortConnections(entities), [
    { relationId: 90, kind: "element", relatingPortId: 86, relatedElementId: 88 },
    { relationId: 91, kind: "element", relatingPortId: 87, relatedElementId: 89 },
    { relationId: 92, kind: "ports", relatingPortId: 86, relatedPortId: 87 },
  ]);
});

test("port reader includes optional realizing element", () => {
  const ref = (id) => ({ kind: "reference", id });
  assert.deepEqual(readIfcPortConnections([{ id: 1, type: "IfcRelConnectsPorts", attributes: {
    RelatingPort: ref(2), RelatedPort: ref(3), RealizingElement: ref(4),
  } }]), [{ relationId: 1, kind: "ports", relatingPortId: 2,
    relatedPortId: 3, realizingElementId: 4 }]);
});
