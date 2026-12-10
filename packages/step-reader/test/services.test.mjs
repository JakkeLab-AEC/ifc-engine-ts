import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parseSchema } from "@jakkelab-aec/ifc-express-parser";
import { compileSchema } from "@jakkelab-aec/ifc-schema-model";
import { readIfcSystemNetworks, readIfcSystemServices, readStepFile } from "@jakkelab-aec/ifc-step-reader";

test("cold water system services a building and storey after IFC4 round-trip", async () => {
  const schema = compileSchema(parseSchema(await readFile("references/ifc4/IFC4_ADD2_TC1.exp", "utf8")));
  const entities = readStepFile(await readFile("fixtures/system-service-building.ifc", "utf8"), schema).entities;
  assert.deepEqual(readIfcSystemServices(entities), [
    { relationId: 111, systemId: 110, spatialElementIds: [13, 15] },
  ]);
});

test("system service reader skips invalid system and retains multiple spaces", () => {
  const ref = (id) => ({ kind: "reference", id });
  assert.deepEqual(readIfcSystemServices([
    { id: 1, type: "IfcRelServicesBuildings", attributes: {
      RelatingSystem: ref(2), RelatedBuildings: { kind: "aggregate", values: [ref(3), ref(4)] },
    } },
    { id: 5, type: "IfcRelServicesBuildings", attributes: {
      RelatingSystem: { kind: "null" }, RelatedBuildings: { kind: "aggregate", values: [ref(3)] },
    } },
  ]), [{ relationId: 1, systemId: 2, spatialElementIds: [3, 4] }]);
});

test("system network joins serviced spaces, member pipes and connected ports", async () => {
  const schema = compileSchema(parseSchema(await readFile("references/ifc4/IFC4_ADD2_TC1.exp", "utf8")));
  const entities = readStepFile(await readFile("fixtures/system-network-building.ifc", "utf8"), schema).entities;
  assert.deepEqual(readIfcSystemNetworks(entities), [{ systemId: 110,
    spatialElementIds: [13, 15], memberIds: [88, 89], portIds: [86, 87],
    portFlows: [{ portId: 86, direction: "SOURCE" }, { portId: 87, direction: "SINK" }],
    portConnectionIds: [92] }]);
});
