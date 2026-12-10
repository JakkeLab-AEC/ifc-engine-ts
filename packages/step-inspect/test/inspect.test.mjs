import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { inspectIfc, splitStepArguments } from "../dist/index.js";

const fixture = await readFile(new URL("../../../fixtures/minimal-tessellation.ifc", import.meta.url), "utf8");

test("inspects IFC envelope, schema, records and references", () => {
  const result = inspectIfc(fixture);
  assert.deepEqual(result.schemaIdentifiers, ["IFC4"]);
  assert.equal(result.fileName, "minimal-tessellation.ifc");
  assert.equal(result.records.length, 2);
  assert.equal(result.records[1].type, "IFCTRIANGULATEDFACESET");
  assert.deepEqual(result.records[1].references, [1]);
  assert.equal(result.referenceCount, 1);
  assert.deepEqual(result.issues, []);
});

test("does not split semicolons or references inside strings and comments", () => {
  const source = fixture.replace(
    "#1=IFCCARTESIANPOINTLIST3D",
    "/* ignored ; #400 */ #1=IFCCARTESIANPOINTLIST3D",
  ).replace(
    "('JakkeLab'),('JakkeLab')",
    "('JakkeLab; #999'),('JakkeLab')",
  );
  const result = inspectIfc(source);
  assert.equal(result.records.length, 2);
  assert.equal(result.referenceCount, 1);
  assert.deepEqual(result.issues, []);
});

test("optionally retains the exact statement span with internal comments", () => {
  const source = fixture.replace("#1=IFCCARTESIANPOINTLIST3D", "#1=/* keep ; #999 */IFCCARTESIANPOINTLIST3D");
  const result = inspectIfc(source, { preserveRecordSource: true });
  assert.match(result.records[0].sourceRaw, /^#1=\/\* keep ; #999 \*\/IFCCARTESIANPOINTLIST3D/);
  assert.doesNotMatch(result.records[0].raw, /keep/);
  assert.equal(result.referenceCount, 1);
  assert.deepEqual(result.issues, []);
});

test("reports duplicate ids and dangling references", () => {
  const source = fixture.replace(
    "ENDSEC;\nEND-ISO",
    "#1=IFCBEAM(#900);\nENDSEC;\nEND-ISO",
  );
  const result = inspectIfc(source);
  assert.deepEqual(result.issues.map((issue) => issue.code), ["DUPLICATE_ID", "DANGLING_REF"]);
});

test("reports malformed sections without claiming schema validity", () => {
  const result = inspectIfc("ISO-10303-21;HEADER;FILE_SCHEMA(('IFC4'));ENDSEC;DATA;#1=IFCBEAM($);");
  assert.deepEqual(result.issues.map((issue) => issue.code), ["UNCLOSED_SECTION", "MISSING_END"]);
  assert.equal(result.records[0].type, "IFCBEAM");
});

test("splits nested STEP values", () => {
  assert.deepEqual(splitStepArguments("#1,$,.T.,((1,2,3),(4,5,6)),'a,b''c'"),
    ["#1", "$", ".T.", "((1,2,3),(4,5,6))", "'a,b''c'"]);
  assert.throws(() => splitStepArguments("((1,2)"), /Unclosed argument list/);
});
