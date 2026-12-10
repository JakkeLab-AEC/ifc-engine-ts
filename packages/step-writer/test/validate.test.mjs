import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parseSchema } from "@jakkelab-aec/ifc-express-parser";
import { compileSchema } from "@jakkelab-aec/ifc-schema-model";
import { readStepFile } from "@jakkelab-aec/ifc-step-reader";
import { validateStepEntityValues } from "@jakkelab-aec/ifc-step-writer";

test("IFC4 building fixture satisfies supported value and aggregate types", async () => {
  const source = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(source));
  const content = await readFile(new URL("../../../fixtures/small-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(content, model).entities;
  const result = validateStepEntityValues(model, entities);
  assert.deepEqual(result.issues, []);
  assert.deepEqual(result.uncheckedAttributes, []);
  assert.equal(result.checkedAttributes, 163);
});

test("validator reports wrong scalar, enum, aggregate and select values", async () => {
  const source = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(source));
  const content = await readFile(new URL("../../../fixtures/small-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(content, model).entities.map((entity) => {
    if (entity.id === 1) return { ...entity, attributes: { ...entity.attributes, Coordinates: { kind: "string", value: "bad" } } };
    if (entity.id === 3) return { ...entity, attributes: { ...entity.attributes, WorldCoordinateSystem: { kind: "reference", id: 1 } } };
    if (entity.id === 11) return { ...entity, attributes: { ...entity.attributes, CompositionType: { kind: "enum", value: "NOT_A_MEMBER" } } };
    if (entity.id === 21) return { ...entity, attributes: { ...entity.attributes,
      CoordIndex: { kind: "aggregate", values: [{ kind: "aggregate", values: [{ kind: "integer", value: 1 }, { kind: "integer", value: 2 }] }] } } };
    if (entity.id === 8) return { ...entity, attributes: { ...entity.attributes, Units: { kind: "aggregate", values: [] } } };
    return entity;
  });
  const result = validateStepEntityValues(model, entities);
  assert.deepEqual(result.issues.map((issue) => issue.code),
    ["TYPE_MISMATCH", "TYPE_MISMATCH", "CARDINALITY", "TYPE_MISMATCH", "CARDINALITY"]);
  assert.deepEqual(result.uncheckedAttributes, []);
});

test("validator reports duplicate IFC GlobalId across distinct products", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/duplicate-globalid-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  const issues = validateStepEntityValues(model, entities).issues;
  assert.deepEqual(issues.map(({ code, entityId, path }) => [code, entityId, path]), [
    ["DUPLICATE_GLOBAL_ID", 29, "IfcBuildingElementProxy.GlobalId"],
  ]);
  assert.match(issues[0].message, /#24/);
});
