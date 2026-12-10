import assert from "node:assert/strict";
import test from "node:test";
import { decodeStepString, decodeStepValue, encodeStepString, encodeStepValue } from "../dist/index.js";

test("STEP strings escape quotes, backslashes, Korean and astral characters", () => {
  const value = "O'Brien \\ 서울 😀";
  const token = encodeStepString(value);
  assert.equal(token, "'O''Brien \\\\ \\X2\\C11C\\X0\\\\X2\\C6B8\\X0\\ \\X4\\0001F600\\X0\\'");
  assert.equal(decodeStepString(token), value);
  assert.equal(decodeStepString("'\\X\\C4'"), "Ä");
});

test("STEP values round-trip nested data and typed selections", () => {
  const value = { kind: "aggregate", values: [
    { kind: "reference", id: 42 },
    { kind: "typed", type: "IfcLabel", value: { kind: "string", value: "Wall" } },
    { kind: "aggregate", values: [{ kind: "real", value: 1 }, { kind: "enum", value: "t" }] },
    { kind: "null" }, { kind: "derived" },
  ] };
  assert.equal(encodeStepValue(value), "(#42,IFCLABEL('Wall'),(1.,.T.),$,*)");
  assert.deepEqual(decodeStepValue(encodeStepValue(value)), {
    ...value,
    values: [value.values[0], { ...value.values[1], type: "IFCLABEL" },
      { ...value.values[2], values: [value.values[2].values[0], { kind: "enum", value: "T" }] },
      value.values[3], value.values[4]],
  });
  assert.deepEqual(decodeStepValue("  ( #2 , ( ), -1.25E+2 )  ").values[2],
    { kind: "real", value: -125 });
});

test("rejects unsafe values and malformed tokens", () => {
  assert.throws(() => encodeStepValue({ kind: "integer", value: Number.MAX_SAFE_INTEGER + 1 }), /Invalid STEP integer/);
  assert.throws(() => encodeStepValue({ kind: "real", value: Infinity }), /Invalid STEP real/);
  assert.throws(() => encodeStepValue({ kind: "future" }), /Unsupported STEP value kind/);
  assert.throws(() => decodeStepValue("(#0)"), /Invalid STEP reference/);
  assert.throws(() => decodeStepValue("(1,,2)"), /Unsupported STEP value/);
  assert.throws(() => decodeStepString("'\\X2\\C11C'"), /Unterminated STEP Unicode control/);
  assert.throws(() => decodeStepValue("1.2garbage"), /Trailing STEP input/);
  assert.throws(() => decodeStepValue("(1,2)", { maxChars: 4 }), /STEP value exceeds size limit/);
  assert.equal(decodeStepValue("(1,2)", { maxChars: 5 }).values.length, 2);
});
