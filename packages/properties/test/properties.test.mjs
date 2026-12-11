import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parseSchema } from "@jakkelab-aec/ifc-express-parser";
import { compileSchema } from "@jakkelab-aec/ifc-schema-model";
import { inspectIfc } from "@jakkelab-aec/ifc-step-inspect";
import { readStepFile } from "@jakkelab-aec/ifc-step-reader";
import { writeStepFile, validateStepEntityValues } from "@jakkelab-aec/ifc-step-writer";
import { createPropertySetEntities, createElementQuantityEntities, createClassificationEntities, createDocumentEntities, createMaterialEntities, createMaterialLayerSetEntities, createMaterialListEntities, createMaterialProfileSetEntities, createMaterialConstituentSetEntities, readIfcProductProperties, createIfcPropertyReadIndex,
  readIfcProductMaterials, readIfcProductClassifications, readIfcProductDocuments } from "@jakkelab-aec/ifc-properties";

test("complex properties preserve nested members and diagnose cycles", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/complex-property-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 67);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "complex-property-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const result = readIfcProductProperties(entities, 24);
  const index = createIfcPropertyReadIndex(entities);
  assert.deepEqual(readIfcProductProperties(entities, 24, index), result);
  assert.deepEqual(readIfcProductProperties(entities, 25, index).sets, []);
  assert.deepEqual(result.issues, []);
  const outer = result.sets[0].entries[0];
  assert.deepEqual([outer.name, outer.usageName, outer.children.map((item) => item.name)],
    ["Specification", "slab", ["Identity", "DesignLoad"]]);
  assert.deepEqual(outer.children[0].children.map(({ name, value }) => [name, value]),
    [["Manufacturer", "JakkeLab"], ["Model", "SL-01"]]);
  assert.equal(outer.children[1].value, 5.5);
  const cyclic = entities.map((item) => item.id === 63 ? {
    ...item, attributes: { ...item.attributes, HasProperties: { kind: "aggregate", values: [
      { kind: "reference", id: 61 }, { kind: "reference", id: 65 },
    ] } },
  } : item);
  const partial = readIfcProductProperties(cyclic, 24);
  assert.match(partial.issues[0], /Cyclic complex property #65/);
  assert.equal(partial.sets[0].entries[0].children[0].children[0].value, "JakkeLab");
});

test("property builder writes nested complex properties with consecutive ids", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/complex-property-writer-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 67);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "complex-property-writer-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  assert.deepEqual(entities.slice(-7).map((entity) => [entity.id, entity.type]), [
    [61, "IfcComplexProperty"], [62, "IfcComplexProperty"], [63, "IfcPropertySingleValue"],
    [64, "IfcPropertySingleValue"], [65, "IfcPropertySingleValue"],
    [66, "IfcPropertySet"], [67, "IfcRelDefinesByProperties"],
  ]);
  const entry = readIfcProductProperties(entities, 24).sets[0].entries[0];
  assert.deepEqual(entry.children[0].children.map(({ value }) => value), ["JakkeLab", "SL-01"]);
  const options = { baseId: 61, name: "Pset_Nested", targetIds: [24],
    setGlobalId: guid(66), relationGlobalId: guid(67) };
  for (const [value, error] of [
    [{ kind: "complex", usageName: " ", properties: [{ name: "A", value: { kind: "real", value: 1 } }] }, /complex usage/],
    [{ kind: "complex", usageName: "valid", properties: [] }, /at least one member/],
    [{ kind: "complex", usageName: "valid", properties: [
      { name: "A", value: { kind: "real", value: 1 } }, { name: "A", value: { kind: "real", value: 2 } },
    ] }, /Duplicate property name/],
  ]) assert.throws(() => createPropertySetEntities({ ...options, properties: [{ name: "Group", value }] }), error);
});

test("complex quantities retain nested measures and diagnose cycles", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/complex-quantity-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 67);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "complex-quantity-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const result = readIfcProductProperties(entities, 24);
  assert.deepEqual(result.issues, []);
  const outer = result.sets[0].entries[0];
  assert.equal(outer.name, "Assembly");
  assert.equal(outer.quantityGroup.discrimination, "elements");
  assert.deepEqual(outer.children[0].quantityGroup, { discrimination: "panel", quality: "design", usage: "slab" });
  assert.deepEqual(outer.children[0].children.map(({ name, value }) => [name, value]),
    [["PanelLength", 3], ["PanelArea", 6]]);
  assert.equal(outer.children[1].value, 4);
  const cyclic = entities.map((item) => item.id === 63 ? { ...item, attributes: {
    ...item.attributes, HasQuantities: { kind: "aggregate", values: [
      { kind: "reference", id: 61 }, { kind: "reference", id: 65 },
    ] },
  } } : item);
  const partial = readIfcProductProperties(cyclic, 24);
  assert.match(partial.issues[0], /Cyclic complex quantity #65/);
  assert.equal(partial.sets[0].entries[0].children[0].children[0].value, 3);
});

test("quantity builder writes nested complex quantities with consecutive ids", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/complex-quantity-writer-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 67);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "complex-quantity-writer-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  assert.deepEqual(entities.slice(-7).map(({ id, type }) => [id, type]), [
    [61, "IfcPhysicalComplexQuantity"], [62, "IfcPhysicalComplexQuantity"],
    [63, "IfcQuantityLength"], [64, "IfcQuantityArea"], [65, "IfcQuantityCount"],
    [66, "IfcElementQuantity"], [67, "IfcRelDefinesByProperties"],
  ]);
  const entry = readIfcProductProperties(entities, 24).sets[0].entries[0];
  assert.deepEqual(entry.children[0].children.map(({ value }) => value), [3, 6]);
  const options = { baseId: 61, name: "Qto_Nested", targetIds: [24],
    setGlobalId: guid(66), relationGlobalId: guid(67) };
  for (const [quantity, error] of [
    [{ name: "A", kind: "complex", discrimination: " ", quantities: [{ name: "B", kind: "length", value: 1 }] }, /discrimination/],
    [{ name: "A", kind: "complex", discrimination: "part", quantities: [] }, /at least one member/],
    [{ name: "A", kind: "complex", discrimination: "part", quantities: [
      { name: "B", kind: "length", value: 1 }, { name: "B", kind: "area", value: 2 },
    ] }, /Duplicate quantity name/],
  ]) assert.throws(() => createElementQuantityEntities({ ...options, quantities: [quantity] }), error);
});

test("document links retain reference metadata and type assignment", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/document-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 67);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "document-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const result = readIfcProductDocuments(entities, 24);
  assert.deepEqual(result.issues, []);
  assert.deepEqual(result.assignments.map((item) => [item.source, item.identification, item.name, item.revision]), [
    ["direct", "SPEC-001", "Slab specification", "B"],
    ["type", "QA-002", "Quality checklist", "1"],
  ]);
  assert.equal(result.assignments[0].location, "https://example.org/spec-001.pdf");
  assert.equal(result.assignments[0].status, "FINAL");
  assert.equal(result.assignments[1].typeObjectId, 64);
  assert.deepEqual(readIfcProductDocuments(entities, 29).assignments, []);
  const damaged = entities.map((item) => item.id === 62 ? { ...item,
    attributes: { ...item.attributes, ReferencedDocument: { kind: "reference", id: 999 } } } : item);
  const partial = readIfcProductDocuments(damaged, 24);
  assert.deepEqual(partial.assignments.map((item) => item.identification), ["QA-002"]);
  assert.match(partial.issues[0], /Unsupported document link/);
});

test("document builder writes information, reference and product relation", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/document-writer-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 63);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "document-writer-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  assert.deepEqual(entities.slice(-3).map(({ id, type }) => [id, type]), [
    [61, "IfcDocumentInformation"], [62, "IfcDocumentReference"], [63, "IfcRelAssociatesDocument"],
  ]);
  const result = readIfcProductDocuments(entities, 24);
  assert.deepEqual(result.issues, []);
  assert.deepEqual(result.assignments.map(({ identification, revision, status, location }) =>
    [identification, revision, status, location]), [["SPEC-001", "B", "FINAL", "https://example.org/spec-001.pdf"]]);
  const options = { baseId: 61, identification: "SPEC-001", name: "Slab specification",
    targetIds: [24], relationGlobalId: guid(63) };
  for (const [override, error] of [
    [{ identification: " " }, /identification/],
    [{ status: "UNKNOWN" }, /status/],
    [{ targetIds: [24, 24] }, /nonempty and unique/],
  ]) assert.throws(() => createDocumentEntities({ ...options, ...override }), error);
});

test("reference properties retain material, classification and document targets", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/reference-property-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 77);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "reference-property-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const result = readIfcProductProperties(entities, 24);
  assert.deepEqual(result.issues, []);
  const referenced = result.sets[0].entries.filter((entry) => entry.reference);
  assert.deepEqual(referenced.map(({ name, value, reference }) =>
    [name, value, reference.id, reference.entityType]), [
    ["SpecificationMaterial", "Concrete C30", 71, "IfcMaterial"],
    ["ClassificationLink", "Structural slab", 73, "IfcClassificationReference"],
    ["InspectionDocument", "Inspection sheet", 74, "IfcDocumentReference"],
  ]);
  assert.equal(referenced[0].reference.usageName, "primary");
  const invalid = entities.map((entity) => entity.id === 76 ? { ...entity,
    attributes: { ...entity.attributes, PropertyReference: { kind: "reference", id: 999 } } } : entity);
  const partial = readIfcProductProperties(invalid, 24);
  assert.equal(partial.sets[0].entries.filter((entry) => entry.reference).length, 2);
  assert.match(partial.issues[0], /Invalid PropertyReference/);
});

test("property builder writes reference values for material, classification and document", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/reference-property-writer-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 69);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "reference-property-writer-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const result = readIfcProductProperties(entities, 24);
  assert.deepEqual(result.sets[0].entries.map((entry) => entry.reference?.id), [61, 63, 64]);
  assert.equal(result.sets[0].entries[0].reference.usageName, "primary");
  const options = { baseId: 65, name: "Pset_ReferenceLinks", targetIds: [24],
    setGlobalId: guid(68), relationGlobalId: guid(69), properties: [
      { name: "Link", value: { kind: "reference", targetId: 61, usageName: "primary" } },
    ] };
  assert.deepEqual(createPropertySetEntities(options).map((item) => item.type),
    ["IfcPropertyReferenceValue", "IfcPropertySet", "IfcRelDefinesByProperties"]);
  assert.throws(() => createPropertySetEntities({ ...options, properties: [
    { name: "Link", value: { kind: "reference", targetId: 0 } },
  ] }), /Invalid IFC entity id/);
  assert.throws(() => createPropertySetEntities({ ...options, properties: [
    { name: "Link", value: { kind: "reference", targetId: 61, usageName: " " } },
  ] }), /usage name/);
});

test("classification references retain hierarchy and direct or type assignment", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/classification-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 68);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "classification-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const result = readIfcProductClassifications(entities, 24);
  assert.deepEqual(result.issues, []);
  assert.deepEqual(result.assignments.map((item) => [item.source, item.system, item.codePath, item.name]), [
    ["direct", "Lab Classification", ["A", "A-01"], "Floor slab"],
    ["type", "Lab Classification", ["B-02"], "Typed construction"],
  ]);
  assert.equal(result.assignments[1].typeObjectId, 65);
  assert.equal(result.assignments[0].description, "Synthetic classification example");
  assert.deepEqual(readIfcProductClassifications(entities, 29).assignments, []);
  const cyclic = entities.map((item) => item.id === 62 ? { ...item,
    attributes: { ...item.attributes, ReferencedSource: { kind: "reference", id: 63 } } } : item);
  const damaged = readIfcProductClassifications(cyclic, 24);
  assert.equal(damaged.assignments.length, 1);
  assert.match(damaged.issues[0], /Cyclic classification/);
  assert.match(damaged.issues[1], /no valid classification system/);
});

test("classification builder writes a code chain and product relation", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/classification-writer-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 64);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "classification-writer-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const result = readIfcProductClassifications(entities, 24);
  assert.deepEqual(result.issues, []);
  assert.deepEqual(result.assignments[0].codePath, ["A", "A-01"]);
  assert.equal(result.assignments[0].name, "Floor slab");
  const options = { baseId: 61, systemName: "Lab Classification", targetIds: [24],
    relationGlobalId: guid(64) };
  assert.deepEqual(createClassificationEntities({ ...options, codePath: [{ code: "A", name: "Elements" }] })
    .map(({ type }) => type), ["IfcClassification", "IfcClassificationReference", "IfcRelAssociatesClassification"]);
  for (const [override, error] of [
    [{ codePath: [] }, /at least one code/],
    [{ targetIds: [24, 24], codePath: [{ code: "A", name: "Elements" }] }, /nonempty and unique/],
    [{ codePath: [{ code: "A", name: "Elements" }, { code: "A", name: "Duplicate" }] }, /Duplicate classification code/],
  ]) assert.throws(() => createClassificationEntities({ ...options, ...override }), error);
});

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
  const readback = readIfcProductProperties(readStepFile(content, model).entities, 24);
  assert.deepEqual(readback.issues, []);
  assert.deepEqual(readback.sets.map((set) => [set.name, set.kind, set.entries.length]),
    [["Pset_TestSlab", "property-set", 3], ["BaseQuantities", "element-quantity", 3]]);
  assert.deepEqual(readback.sets[0].entries.map(({ name, type, value }) => [name, type, value]), [
    ["Material", "IFCLABEL", "Concrete"], ["LoadBearing", "IFCBOOLEAN", true],
    ["ReferenceLength", "IFCLENGTHMEASURE", 8],
  ]);
  assert.deepEqual(readback.sets[1].entries.map(({ name, value }) => [name, value]),
    [["Length", 8], ["Area", 48], ["Volume", 12]]);
  assert.deepEqual(readIfcProductProperties(readStepFile(content, model).entities, 29).sets, []);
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

test("property reader reports unsupported members without hiding valid values", () => {
  const properties = createPropertySetEntities({
    baseId: 1, name: "Pset_Test", targetIds: [24], setGlobalId: guid(1), relationGlobalId: guid(2),
    properties: [
      { name: "A", value: { kind: "label", value: "ok" } },
      { name: "B", value: { kind: "real", value: 2 } },
    ],
  });
  const mixed = properties.map((item) => item.id === 2 ? {
    ...item, type: "IfcPropertyTableValue", attributes: { Name: { kind: "string", value: "B" } },
  } : item);
  const result = readIfcProductProperties(mixed, 24);
  assert.deepEqual(result.sets[0].entries.map((entry) => entry.name), ["A"]);
  assert.match(result.issues[0], /Invalid table value at #2/);
  assert.deepEqual(readIfcProductProperties(mixed, 25).sets, []);
});

test("list and enumerated property values retain IFC types and reference membership", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/property-values-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "property-values-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const properties = readIfcProductProperties(entities, 24);
  assert.deepEqual(properties.issues, []);
  assert.equal(properties.sets.length, 2);
  assert.deepEqual(properties.sets[0].entries.slice(-2).map(({ name, type, value, enumerationId }) =>
    [name, type, value, enumerationId ?? null]), [
    ["FireCompartments", "IFCLABEL", ["A", "B"], null],
    ["DesignStatus", "IFCLABEL", ["Approved"], 66],
  ]);
  const outside = entities.map((item) => item.id === 65 ? {
    ...item, attributes: { ...item.attributes, EnumerationValues: {
      kind: "aggregate", values: [{ kind: "typed", type: "IfcLabel", value: { kind: "string", value: "Rejected" } }],
    } },
  } : item);
  const report = readIfcProductProperties(outside, 24);
  assert.equal(report.sets[0].entries.length, 4);
  assert.match(report.issues[0], /outside reference at #65/);
  const mixed = entities.map((item) => item.id === 64 ? {
    ...item, attributes: { ...item.attributes, ListValues: { kind: "aggregate", values: [
      { kind: "typed", type: "IfcLabel", value: { kind: "string", value: "A" } },
      { kind: "typed", type: "IfcInteger", value: { kind: "integer", value: 1 } },
    ] } },
  } : item);
  assert.match(readIfcProductProperties(mixed, 24).issues[0], /Invalid ListValues at #64/);
});

test("property writer allocates contiguous list and enumeration entities", () => {
  const options = { baseId: 61, name: "Pset_Choice", targetIds: [24],
    setGlobalId: guid(67), relationGlobalId: guid(68), properties: [
      { name: "Zones", value: { kind: "list", values: [
        { kind: "label", value: "A" }, { kind: "label", value: "B" },
      ] } },
      { name: "Status", value: { kind: "enumerated", enumerationName: "AllowedStatus",
        allowedValues: [{ kind: "label", value: "Draft" }, { kind: "label", value: "Final" }],
        values: [{ kind: "label", value: "Final" }],
      } },
    ] };
  const entities = createPropertySetEntities(options);
  assert.deepEqual(entities.map((item) => [item.id, item.type]), [
    [61, "IfcPropertyListValue"], [62, "IfcPropertyEnumeratedValue"],
    [63, "IfcPropertyEnumeration"], [64, "IfcPropertySet"], [65, "IfcRelDefinesByProperties"],
  ]);
  assert.deepEqual(entities[3].attributes.HasProperties.values.map((item) => item.id), [61, 62]);
  assert.deepEqual(readIfcProductProperties(entities, 24).sets[0].entries.map((item) => item.value),
    [["A", "B"], ["Final"]]);
  assert.throws(() => createPropertySetEntities({ ...options, properties: [{ name: "Status",
    value: { kind: "enumerated", enumerationName: "AllowedStatus",
      allowedValues: [{ kind: "label", value: "Draft" }], values: [{ kind: "label", value: "Final" }] },
  }] }), /outside allowed values/);
  assert.throws(() => createPropertySetEntities({ ...options, properties: [{ name: "Zones",
    value: { kind: "list", values: [{ kind: "label", value: "A" }, { kind: "integer", value: 1 }] },
  }] }), /one IFC value type/);
  assert.throws(() => createPropertySetEntities({ ...options, properties: [{ name: "Status",
    value: { kind: "enumerated", enumerationName: "AllowedStatus",
      allowedValues: [{ kind: "label", value: "Draft" }, { kind: "label", value: "Draft" }],
      values: [{ kind: "label", value: "Draft" }] },
  }] }), /Duplicate enumeration allowed value/);
});

test("count, weight and time quantities round-trip in stored project units", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/quantity-mix-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "quantity-mix-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const quantities = readIfcProductProperties(entities, 24).sets.find((set) => set.kind === "element-quantity");
  assert.deepEqual(quantities?.entries.slice(-3).map(({ name, type, value }) => [name, type, value]), [
    ["PanelCount", "IfcQuantityCount", 4], ["Mass", "IfcQuantityWeight", 1250],
    ["InstallTime", "IfcQuantityTime", 7.5],
  ]);
  for (const kind of ["count", "weight", "time"]) {
    assert.throws(() => createElementQuantityEntities({ baseId: 1, name: "Bad", targetIds: [24],
      setGlobalId: guid(1), relationGlobalId: guid(2), quantities: [{ name: "Invalid", kind, value: -1 }],
    }), /nonnegative/);
  }
});

test("bounded properties retain typed bounds and optional set point", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/bounded-property-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "bounded-property-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  assert.deepEqual(readIfcProductProperties(entities, 24).sets[0].entries.map(({ name, type, value, bounds }) =>
    [name, type, value, bounds]), [
    ["OperatingTemperature", "IFCREAL", 22, { lower: 18, upper: 26 }],
    ["AllowedDeflection", "IFCLENGTHMEASURE", null, { lower: 0, upper: 0.02 }],
  ]);
  const options = { baseId: 1, name: "Bounds", targetIds: [24], setGlobalId: guid(1), relationGlobalId: guid(2) };
  for (const value of [
    { kind: "bounded" },
    { kind: "bounded", lower: { kind: "real", value: 3 }, upper: { kind: "integer", value: 5 } },
  ]) assert.throws(() => createPropertySetEntities({ ...options, properties: [{ name: "Invalid", value }] }), /one IFC value type/);
  assert.throws(() => createPropertySetEntities({ ...options, properties: [{ name: "Invalid", value: {
    kind: "bounded", lower: { kind: "real", value: 5 }, upper: { kind: "real", value: 3 },
  } }] }), /exceeds upper/);
  assert.throws(() => createPropertySetEntities({ ...options, properties: [{ name: "Invalid", value: {
    kind: "bounded", lower: { kind: "real", value: 1 }, upper: { kind: "real", value: 3 },
    setPoint: { kind: "real", value: 4 },
  } }] }), /outside bounds/);
});

test("table properties retain paired typed values and interpolation", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/table-property-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "table-property-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  assert.deepEqual(readIfcProductProperties(entities, 24).sets[0].entries[0].table, {
    definingType: "IFCREAL", definedType: "IFCREAL", rows: [[0, 0], [1, 10], [2, 20]],
    expression: "y = 10x", curveInterpolation: "LINEAR",
  });
  const options = { baseId: 1, name: "Table", targetIds: [24], setGlobalId: guid(1), relationGlobalId: guid(2) };
  for (const [definingValues, definedValues, error] of [
    [[], [], /at least one/],
    [[{ kind: "real", value: 1 }], [], /equal length/],
    [[{ kind: "real", value: 1 }, { kind: "real", value: 1 }],
      [{ kind: "real", value: 2 }, { kind: "real", value: 3 }], /Duplicate table defining/],
  ]) assert.throws(() => createPropertySetEntities({ ...options, properties: [{ name: "Bad", value: {
    kind: "table", definingValues, definedValues,
  } }] }), error);
});

test("type relationship contributes an inherited Pset beside direct Pset and Qto", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/typed-properties-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 74);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "typed-properties-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const result = readIfcProductProperties(entities, 24);
  assert.deepEqual(result.issues, []);
  assert.deepEqual(result.sets.map((set) => [set.name, set.source, set.typeObjectId ?? null]), [
    ["Pset_TestSlab", "direct", null], ["BaseQuantities", "direct", null],
    ["Pset_TypeFire", "type", 73],
  ]);
  assert.deepEqual(result.sets[2].entries.map((entry) => [entry.name, entry.value]), [["FireRating", "120min"]]);
  assert.deepEqual(readIfcProductProperties(entities, 29).sets, []);
});

test("material reader resolves direct, type and layer-set usage assignments", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/material-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 84);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "material-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const slab = readIfcProductMaterials(entities, 24);
  assert.deepEqual(slab.issues, []);
  assert.deepEqual(slab.assignments.map(({ name, source, typeObjectId }) =>
    [name, source, typeObjectId ?? null]), [["Concrete", "direct", null], ["Concrete", "type", 73]]);
  const wall = readIfcProductMaterials(entities, 29);
  assert.deepEqual(wall.issues, []);
  assert.equal(wall.assignments[0].kind, "layer-set-usage");
  assert.equal(wall.assignments[0].name, "External wall");
  assert.deepEqual(wall.assignments[0].parts.map(({ name, thickness }) => [name, thickness]),
    [["Brick outer", 0.12], ["Thermal layer", 0.08]]);
  assert.deepEqual(readIfcProductMaterials(entities, 34).assignments, []);
  const damaged = entities.map((item) => item.id === 80 ? {
    ...item, attributes: { ...item.attributes, LayerThickness: { kind: "real", value: -0.1 } },
  } : item);
  const partial = readIfcProductMaterials(damaged, 29);
  assert.deepEqual(partial.assignments[0].parts.map((part) => part.name), ["Brick outer"]);
  assert.match(partial.issues[0], /Invalid material layer thickness #80/);
});

test("material builder writes a direct material association", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/material-writer-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 62);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "material-writer-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  assert.deepEqual(entities.slice(-2).map(({ id, type }) => [id, type]),
    [[61, "IfcMaterial"], [62, "IfcRelAssociatesMaterial"]]);
  const result = readIfcProductMaterials(entities, 24);
  assert.deepEqual(result.issues, []);
  assert.deepEqual(result.assignments.map(({ name, kind, source }) => [name, kind, source]),
    [["Concrete C30", "material", "direct"]]);
  const options = { baseId: 61, name: "Concrete C30", targetIds: [24], relationGlobalId: guid(62) };
  for (const [override, error] of [
    [{ name: " " }, /material name/],
    [{ targetIds: [24, 24] }, /nonempty and unique/],
    [{ category: " " }, /material category/],
  ]) assert.throws(() => createMaterialEntities({ ...options, ...override }), error);
});

test("material layer builder writes ordered wall layers and usage", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/material-layer-writer-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 67);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "material-layer-writer-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  assert.deepEqual(entities.slice(-7).map(({ id, type }) => [id, type]), [
    [61, "IfcMaterial"], [62, "IfcMaterialLayer"], [63, "IfcMaterial"], [64, "IfcMaterialLayer"],
    [65, "IfcMaterialLayerSet"], [66, "IfcMaterialLayerSetUsage"], [67, "IfcRelAssociatesMaterial"],
  ]);
  const result = readIfcProductMaterials(entities, 29);
  assert.deepEqual(result.issues, []);
  assert.deepEqual(result.assignments[0].parts.map(({ name, thickness }) => [name, thickness]),
    [["Brick outer", 0.12], ["Thermal layer", 0.08]]);
  const options = { baseId: 61, name: "Wall", targetIds: [29], relationGlobalId: guid(67) };
  for (const [override, error] of [
    [{ layers: [] }, /layer count/],
    [{ layers: [{ materialName: "Brick", layerName: "Outer", thickness: -0.1 }] }, /thickness/],
    [{ layers: [{ materialName: "Brick", layerName: "Outer", thickness: 0.1 }], direction: "AXIS4" }, /direction/],
  ]) assert.throws(() => createMaterialLayerSetEntities({ ...options, ...override }), error);
});

test("material list assignment retains each named material", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/material-list-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "material-list-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const result = readIfcProductMaterials(entities, 24);
  assert.deepEqual(result.issues, []);
  assert.deepEqual(result.assignments.map(({ kind, materialId, source }) => [kind, materialId, source]),
    [["material-list", 63, "direct"]]);
  assert.deepEqual(result.assignments[0].parts.map(({ id, materialId, name }) => [id, materialId, name]),
    [[61, 61, "Concrete"], [62, 62, "Steel"]]);
  const damaged = entities.map((item) => item.id === 62 ? { ...item, type: "IfcCartesianPoint" } : item);
  const partial = readIfcProductMaterials(damaged, 24);
  assert.deepEqual(partial.assignments[0].parts.map((part) => part.name), ["Concrete"]);
  assert.match(partial.issues[0], /Invalid list material #62/);
});

test("material list builder preserves material order and rejects duplicates", () => {
  const options = { baseId: 61, materialNames: ["Concrete", "Steel"], targetIds: [24], relationGlobalId: guid(64) };
  const entities = createMaterialListEntities(options);
  assert.deepEqual(entities.map(({ id, type }) => [id, type]), [
    [61, "IfcMaterial"], [62, "IfcMaterial"], [63, "IfcMaterialList"], [64, "IfcRelAssociatesMaterial"],
  ]);
  assert.deepEqual(entities[2].attributes.Materials.values.map(({ id }) => id), [61, 62]);
  for (const [override, error] of [
    [{ materialNames: [] }, /material list count/],
    [{ materialNames: ["Concrete", "Concrete"] }, /Duplicate material name/],
    [{ targetIds: [24, 24] }, /nonempty and unique/],
  ]) assert.throws(() => createMaterialListEntities({ ...options, ...override }), error);
});

test("material profile set usage resolves a named section and material", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/material-profile-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 90);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "material-profile-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const result = readIfcProductMaterials(entities, 34);
  assert.deepEqual(result.issues, []);
  assert.deepEqual(result.assignments.map(({ kind, name, source }) => [kind, name, source]),
    [["profile-set-usage", "Frame section", "direct"]]);
  assert.deepEqual(result.assignments[0].parts.map(({ name, profileId, materialId }) =>
    [name, profileId, materialId]), [["Steel section", 85, 86]]);
  const directSet = entities.map((item) => item.id === 90 ? {
    ...item, attributes: { ...item.attributes, RelatingMaterial: { kind: "reference", id: 88 } },
  } : item);
  assert.equal(readIfcProductMaterials(directSet, 34).assignments[0].kind, "profile-set");
  const damaged = entities.map((item) => item.id === 87 ? {
    ...item, attributes: { ...item.attributes, Profile: { kind: "reference", id: 999 } },
  } : item);
  const partial = readIfcProductMaterials(damaged, 34);
  assert.deepEqual(partial.assignments[0].parts, []);
  assert.match(partial.issues[0], /Invalid profile geometry at #87/);
});

test("material profile builder writes a section usage and rejects invalid profiles", () => {
  const options = { baseId: 86, name: "Frame section", targetIds: [34], cardinalPoint: 5,
    relationGlobalId: guid(90), profiles: [{ name: "Steel section", materialName: "Steel", profileId: 85 }] };
  const entities = createMaterialProfileSetEntities(options);
  assert.deepEqual(entities.map(({ id, type }) => [id, type]), [
    [86, "IfcMaterial"], [87, "IfcMaterialProfile"], [88, "IfcMaterialProfileSet"],
    [89, "IfcMaterialProfileSetUsage"], [90, "IfcRelAssociatesMaterial"],
  ]);
  assert.equal(entities[1].attributes.Profile.id, 85);
  assert.deepEqual(entities[2].attributes.MaterialProfiles.values.map(({ id }) => id), [87]);
  assert.equal(entities[3].attributes.CardinalPoint.value, 5);
  for (const [override, error] of [
    [{ profiles: [] }, /material profile count/],
    [{ profiles: [options.profiles[0], options.profiles[0]] }, /Duplicate material profile name/],
    [{ profiles: [{ ...options.profiles[0], profileId: 0 }] }, /entity id/],
    [{ targetIds: [34, 34] }, /nonempty and unique/],
    [{ cardinalPoint: 0 }, /entity id/],
  ]) assert.throws(() => createMaterialProfileSetEntities({ ...options, ...override }), error);
});

test("material constituent set reads each material and fraction", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/material-constituent-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  assert.equal(entities.length, 96);
  assert.deepEqual(validateStepEntityValues(model, entities).issues, []);
  assert.equal(writeStepFile(model, entities, { fileName: "material-constituent-building.ifc",
    timestamp: "2026-12-11T00:00:00" }), source);
  const result = readIfcProductMaterials(entities, 39);
  assert.deepEqual(result.issues, []);
  assert.deepEqual(result.assignments.map(({ kind, name }) => [kind, name]),
    [["constituent-set", "Window assembly"]]);
  assert.deepEqual(result.assignments[0].parts.map(({ name, materialId, fraction }) =>
    [name, materialId, fraction]), [["Frame", 91, 0.3], ["Glazing", 92, 0.7]]);
  const damaged = entities.map((item) => item.id === 94 ? {
    ...item, attributes: { ...item.attributes, Fraction: { kind: "real", value: 1.2 } },
  } : item);
  const partial = readIfcProductMaterials(damaged, 39);
  assert.deepEqual(partial.assignments[0].parts.map((part) => part.name), ["Frame"]);
  assert.match(partial.issues[0], /Invalid material fraction at #94/);
});

test("material constituent builder writes named fractions in stable order", () => {
  const options = { baseId: 91, name: "Window assembly", targetIds: [39], relationGlobalId: guid(96),
    constituents: [
      { name: "Frame", materialName: "Aluminium", fraction: 0.3 },
      { name: "Glazing", materialName: "Glass", fraction: 0.7 },
    ] };
  const entities = createMaterialConstituentSetEntities(options);
  assert.deepEqual(entities.map(({ id, type }) => [id, type]), [
    [91, "IfcMaterial"], [92, "IfcMaterial"], [93, "IfcMaterialConstituent"],
    [94, "IfcMaterialConstituent"], [95, "IfcMaterialConstituentSet"], [96, "IfcRelAssociatesMaterial"],
  ]);
  assert.deepEqual(entities[4].attributes.MaterialConstituents.values.map(({ id }) => id), [93, 94]);
  for (const [override, error] of [
    [{ constituents: [] }, /constituent count/],
    [{ constituents: [{ name: "Frame", materialName: "Aluminium", fraction: 1.2 }] }, /fraction/],
    [{ constituents: [options.constituents[0], options.constituents[0]] }, /Duplicate material constituent name/],
  ]) assert.throws(() => createMaterialConstituentSetEntities({ ...options, ...override }), error);
});
