import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parseSchema } from "@jakkelab-aec/ifc-express-parser";
import { compileSchema } from "@jakkelab-aec/ifc-schema-model";
import { inspectIfc } from "@jakkelab-aec/ifc-step-inspect";
import { readStepFile } from "@jakkelab-aec/ifc-step-reader";
import { writeStepFile, validateStepEntityValues } from "@jakkelab-aec/ifc-step-writer";
import { createPropertySetEntities, createElementQuantityEntities } from "@jakkelab-aec/ifc-properties";

const guid = (id) => id.toString(36).padStart(22, "0");

test("property and quantity builders attach typed values to an existing building product", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const building = await readFile(new URL("../../../fixtures/small-building.ifc", import.meta.url), "utf8");
  const parsed = readStepFile(building, model);
  const properties = createPropertySetEntities({
    baseId: 61, name: "Pset_TestSlab", targetIds: [24], setGlobalId: guid(64), relationGlobalId: guid(65),
    properties: [
      { name: "Material", value: { kind: "label", value: "Concrete" } },
      { name: "LoadBearing", value: { kind: "boolean", value: true } },
      { name: "ReferenceLength", value: { kind: "length", value: 8 } },
    ],
  });
  const quantities = createElementQuantityEntities({
    baseId: 66, name: "BaseQuantities", targetIds: [24], setGlobalId: guid(69), relationGlobalId: guid(70),
    quantities: [
      { name: "Length", kind: "length", value: 8 },
      { name: "Area", kind: "area", value: 48 },
      { name: "Volume", kind: "volume", value: 12 },
    ],
  });
  const header = { fileName: "building-properties.ifc", timestamp: "2026-12-11T00:00:00" };
  const content = writeStepFile(model, [...parsed.entities, ...properties, ...quantities], header);
  const inspection = inspectIfc(content);
  assert.deepEqual(inspection.issues, []);
  const validation = validateStepEntityValues(model, [...parsed.entities, ...properties, ...quantities]);
  assert.deepEqual(validation.issues, []);
  assert.deepEqual(validation.uncheckedAttributes, []);
  assert.equal(inspection.records.length, 70);
  assert.match(content, /IFCLABEL\('Concrete'\)/);
  assert.match(content, /IFCBOOLEAN\(\.T\.\)/);
  assert.match(content, /IFCLENGTHMEASURE\(8\.\)/);
  assert.deepEqual(readStepFile(content, model).entities.filter((entity) => entity.type === "IfcRelDefinesByProperties")
    .map((entity) => entity.attributes.RelatedObjects.values[0].id), [24, 24]);
  assert.equal(writeStepFile(model, readStepFile(content, model).entities, header), content);
});

test("property and quantity builders reject duplicates and invalid units", () => {
  const base = { baseId: 1, name: "Test", targetIds: [24], setGlobalId: guid(1), relationGlobalId: guid(2) };
  assert.throws(() => createPropertySetEntities({ ...base, properties: [
    { name: "A", value: { kind: "label", value: "x" } }, { name: "A", value: { kind: "label", value: "y" } },
  ] }), /Duplicate property/);
  assert.throws(() => createPropertySetEntities({ ...base, properties: [
    { name: "A", value: { kind: "real", value: Infinity } },
  ] }), /Invalid property number/);
  assert.throws(() => createElementQuantityEntities({ ...base, quantities: [
    { name: "V", kind: "volume", value: -1 },
  ] }), /nonnegative/);
  assert.throws(() => createElementQuantityEntities({ ...base, quantities: [
    { name: "V", kind: "volume", value: 1, unitId: 0 },
  ] }), /entity id/);
});
