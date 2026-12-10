import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parseSchema } from "@jakkelab-aec/ifc-express-parser";
import { compileSchema } from "@jakkelab-aec/ifc-schema-model";
import { writeStepFile } from "@jakkelab-aec/ifc-step-writer";
import { inspectIfc } from "@jakkelab-aec/ifc-step-inspect";
import { readStepFile, readStepInspection } from "../dist/index.js";

const schema = parseSchema(await readFile(
  new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8"));
const model = compileSchema(schema);
const header = { fileName: "roundtrip.ifc", timestamp: "2026-12-10T23:40:00", authors: ["테스트"] };
const aggregate = (values) => ({ kind: "aggregate", values });
const real = (value) => ({ kind: "real", value });
const integer = (value) => ({ kind: "integer", value });
const records = [
  { id: 2, type: "IfcTriangulatedFaceSet", attributes: {
    Coordinates: { kind: "reference", id: 1 },
    Closed: { kind: "enum", value: "T" },
    CoordIndex: aggregate([aggregate([integer(1), integer(2), integer(3)])]),
  } },
  { id: 1, type: "IfcCartesianPointList3D", attributes: {
    CoordList: aggregate([[0, 0, 0], [1, 0, 0], [0, 1, 0]].map((point) => aggregate(point.map(real)))),
  } },
];

test("reads Writer output by schema slots and writes the same STEP text", () => {
  const source = writeStepFile(model, records, header);
  const parsed = readStepFile(source, model);
  assert.equal(parsed.entities.length, 2);
  assert.deepEqual(parsed.unknownRecords, []);
  assert.equal(parsed.entities[1].attributes.Closed.value, "T");
  assert.equal(writeStepFile(model, parsed.entities, header), source);
});

test("reuses a completed inspection without scanning the IFC text again", () => {
  const source = writeStepFile(model, records, header);
  const inspection = inspectIfc(source);
  assert.deepEqual(readStepInspection(inspection, model).entities, readStepFile(source, model).entities);
  assert.throws(() => readStepInspection({ ...inspection, schemaIdentifiers: ["IFC2X3"] }, model),
    /FILE_SCHEMA does not match/);
});

test("reads derived placeholders and preserves unknown record text", () => {
  const source = writeStepFile(model, [{ id: 1, type: "IfcSIUnit", attributes: {
    UnitType: { kind: "enum", value: "LENGTHUNIT" },
    Name: { kind: "enum", value: "METRE" },
  } }], header);
  const withUnknown = source.replace("ENDSEC;\nEND-ISO", "#2=IFCFUTURETYPE('raw');\nENDSEC;\nEND-ISO");
  const parsed = readStepFile(withUnknown, model);
  assert.equal(parsed.entities[0].attributes.Dimensions, undefined);
  assert.equal(parsed.entities[0].attributes.Prefix.kind, "null");
  assert.equal(parsed.unknownRecords[0].raw, "#2=IFCFUTURETYPE('raw');");
  assert.equal(writeStepFile(model, parsed.entities, header, { opaqueRecords: parsed.unknownRecords }), withUnknown);
});

test("preserves unknown records that reference known entities", () => {
  const source = writeStepFile(model, records, header);
  const withUnknown = source.replace("ENDSEC;\nEND-ISO", "#3=IFCFUTURETYPE(#1,'raw');\nENDSEC;\nEND-ISO");
  const parsed = readStepFile(withUnknown, model);
  assert.equal(writeStepFile(model, parsed.entities, header, { opaqueRecords: parsed.unknownRecords }), withUnknown);
});

test("retains internal comments in unknown records through read and write", () => {
  const source = writeStepFile(model, records, header);
  const withUnknown = source.replace("ENDSEC;\nEND-ISO", "#3=IFCFUTURETYPE(#1,/* keep ; #999 */'raw');\nENDSEC;\nEND-ISO");
  const parsed = readStepFile(withUnknown, model);
  assert.equal(parsed.unknownRecords[0].sourceRaw, "#3=IFCFUTURETYPE(#1,/* keep ; #999 */'raw');");
  assert.equal(writeStepFile(model, parsed.entities, header, { opaqueRecords: parsed.unknownRecords }), withUnknown);
});

test("reads the existing tessellation fixture", async () => {
  const source = await readFile(new URL("../../../fixtures/minimal-tessellation.ifc", import.meta.url), "utf8");
  const parsed = readStepFile(source, model);
  assert.equal(parsed.entities.length, 2);
  assert.equal(parsed.entities[0].attributes.CoordList.values.length, 5);
  assert.equal(parsed.entities[1].attributes.CoordIndex.values.length, 6);
});

test("rejects schema mismatch, wrong slot count and invalid value", () => {
  const source = writeStepFile(model, records, header);
  assert.throws(() => readStepFile(source.replace("'IFC4'", "'IFC2X3'"), model), /FILE_SCHEMA does not match/);
  assert.throws(() => readStepFile(source.replace(/#1=IFCCARTESIANPOINTLIST3D\([^;]+;/,
    "#1=IFCCARTESIANPOINTLIST3D();"), model), /Attribute count mismatch/);
  assert.throws(() => readStepFile(source.replace("#1=IFCCARTESIANPOINTLIST3D(",
    "#1=IFCCARTESIANPOINTLIST3D(@"), model), /Invalid value/);
});
