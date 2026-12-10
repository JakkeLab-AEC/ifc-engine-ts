import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parseSchema } from "@jakkelab-aec/ifc-express-parser";
import { compileSchema } from "@jakkelab-aec/ifc-schema-model";
import { readIfcOpeningConnections, readStepFile } from "@jakkelab-aec/ifc-step-reader";

test("opening links reveal the door and window from their host elements", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/window-building.ifc", import.meta.url), "utf8");
  const connections = readIfcOpeningConnections(readStepFile(source, model).entities);
  assert.deepEqual(connections, [
    { openingId: 77, voids: [{ elementId: 75, relationId: 78 }],
      fills: [{ elementId: 73, relationId: 79 }] },
    { openingId: 85, voids: [{ elementId: 39, relationId: 86 }],
      fills: [{ elementId: 84, relationId: 87 }] },
  ]);
});

test("opening link reader retains duplicate links for diagnostic display", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/invalid-opening-relations-building.ifc", import.meta.url), "utf8");
  const connections = readIfcOpeningConnections(readStepFile(source, model).entities);
  assert.deepEqual(connections, [{ openingId: 91,
    voids: [{ elementId: 24, relationId: 92 }, { elementId: 29, relationId: 93 }],
    fills: [{ elementId: 34, relationId: 94 }, { elementId: 34, relationId: 95 }],
  }]);
});
