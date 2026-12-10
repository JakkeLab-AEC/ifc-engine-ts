import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parseSchema } from "@jakkelab-aec/ifc-express-parser";
import { compileSchema } from "@jakkelab-aec/ifc-schema-model";
import { readIfcSpatialConnections, readStepFile } from "@jakkelab-aec/ifc-step-reader";

test("spatial links follow project to storey and from storey to window", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/window-building.ifc", import.meta.url), "utf8");
  const links = readIfcSpatialConnections(readStepFile(source, model).entities);
  assert.deepEqual(links.filter(({ childId }) => [11, 13, 15, 44, 84].includes(childId)), [
    { parentId: 9, childId: 11, relationId: 16, kind: "aggregation" },
    { parentId: 11, childId: 13, relationId: 17, kind: "aggregation" },
    { parentId: 13, childId: 15, relationId: 18, kind: "aggregation" },
    { parentId: 15, childId: 84, relationId: 60, kind: "containment" },
    { parentId: 75, childId: 44, relationId: 76, kind: "aggregation" },
  ]);
});

test("spatial reader retains duplicate and self links for diagnostics", () => {
  const ref = (id) => ({ kind: "reference", id });
  const entities = [
    { id: 1, type: "IfcRelAggregates", attributes: { RelatingObject: ref(2), RelatedObjects:
      { kind: "aggregate", values: [ref(2), ref(3), ref(3)] } } },
    { id: 4, type: "IfcRelNests", attributes: { RelatingObject: ref(2), RelatedObjects:
      { kind: "aggregate", values: [ref(3)] } } },
  ];
  assert.deepEqual(readIfcSpatialConnections(entities), [
    { parentId: 2, childId: 2, relationId: 1, kind: "aggregation" },
    { parentId: 2, childId: 3, relationId: 1, kind: "aggregation" },
    { parentId: 2, childId: 3, relationId: 1, kind: "aggregation" },
    { parentId: 2, childId: 3, relationId: 4, kind: "nesting" },
  ]);
});
