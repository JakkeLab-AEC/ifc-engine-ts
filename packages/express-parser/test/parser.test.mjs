import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { ExpressSyntaxError, parseSchema, tokenize } from "../dist/index.js";

const fixture = await readFile(new URL("../../../fixtures/demo.exp", import.meta.url), "utf8");

test("lexer handles comments, escaped strings, numbers and locations", () => {
  const tokens = tokenize("A(* x (* y *) z *)'it''s' 1.2E-3 -- line\r\nB");
  assert.deepEqual(tokens.map((token) => token.text), ["A", "'it''s'", "1.2E-3", "B"]);
  assert.equal(tokens[3].line, 2);
  assert.equal(tokens[3].column, 1);
});

test("lexer rejects malformed input with a source location", () => {
  assert.throws(() => tokenize("(* unclosed"), (error) =>
    error instanceof ExpressSyntaxError && error.line === 1 && error.column === 1);
  assert.throws(() => tokenize("1E+"), /Invalid exponent at 1:1/);
  assert.throws(() => tokenize("'unclosed"), /Unterminated string at 1:1/);
  assert.throws(() => tokenize("\n@"), /Unexpected character "@" at 2:1/);
});

test("lexer recognizes original checkpoint composite operators and BOM", () => {
  const tokens = tokenize("\uFEFF-- note\r\nA :<>: :=: <* ** <= >= <> := || B");
  assert.deepEqual(tokens.map((token) => token.text),
    ["A", ":<>:", ":=:", "<*", "**", "<=", ">=", "<>", ":=", "||", "B"]);
  assert.equal(tokens[0].line, 2);
  assert.equal(tokens[0].column, 1);
});

test("parser reads entity inheritance, optional attributes and type members", () => {
  const schema = parseSchema(fixture);
  assert.equal(schema.name, "Demo");
  assert.deepEqual(schema.types.map((type) => type.kind), ["enumeration", "select", "defined"]);
  assert.deepEqual(schema.types[0].members, ["A", "B"]);
  assert.deepEqual(schema.types[1].members, ["DemoBase", "DemoChild"]);
  assert.equal(schema.types[2].trailingClauses.startsWith("WHERE"), true);
  assert.deepEqual(schema.types[2].whereRules,
    [{ label: "Positive", expression: "SELF > 0.", line: 9 }]);
  assert.equal(schema.entities[0].abstract, true);
  assert.deepEqual(schema.entities[1].supertypes, ["DemoBase"]);
  assert.deepEqual(schema.entities[0].attributes.map((attr) => attr.optional), [false, true]);
  assert.deepEqual(schema.entities[0].uniqueRules.map((rule) => rule.label), ["UR1"]);
  assert.equal(schema.entities[1].attributes[0].typeExpression, "LIST [1:?] OF REAL");
  assert.deepEqual(schema.entities[1].derivedAttributes.map((attr) => [attr.name, attr.expression]),
    [["Count", "SIZEOF(Values)"]]);
  assert.deepEqual(schema.entities[1].inverseAttributes.map((attr) => [attr.name, attr.forAttribute]),
    [["Links", "Child"]]);
  assert.deepEqual(schema.entities[1].whereRules.map((rule) => rule.label), ["NonEmpty"]);
  assert.match(schema.entities[1].trailingClauses, /DERIVE[\s\S]*INVERSE[\s\S]*WHERE/);
});

test("parser rejects incomplete declarations", () => {
  assert.throws(() => parseSchema("SCHEMA X; ENTITY A; X : STRING; END_ENTITY;"),
    /Unexpected end of schema/);
  assert.throws(() => parseSchema("SCHEMA X; ENTITY A; DERIVE X : INTEGER; END_ENTITY; END_SCHEMA;"),
    /Expected derived type and assignment/);
  assert.throws(() => parseSchema("SCHEMA X; ENTITY A; INVERSE X : SET OF A; END_ENTITY; END_SCHEMA;"),
    /Expected inverse type and FOR attribute/);
  assert.throws(() => parseSchema("SCHEMA X; ENTITY A; UNIQUE U : X; UNIQUE U2 : X; END_ENTITY; END_SCHEMA;"),
    /Unexpected or duplicate ENTITY section/);
  assert.throws(() => parseSchema("SCHEMA X; ENTITY A; X : STRING END_ENTITY; END_SCHEMA;"),
    /Missing semicolon before END_ENTITY/);
});

test("official IFC4 schema parses and preserves representative declarations", async () => {
  const source = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const schema = parseSchema(source);
  assert.equal(schema.name, "IFC4");
  assert.equal(schema.entities.length, 776);
  assert.equal(schema.types.length, 397);
  const root = schema.entities.find((entity) => entity.name === "IfcRoot");
  assert.ok(root?.abstract);
  assert.deepEqual(root.attributes.map((attribute) => attribute.name),
    ["GlobalId", "OwnerHistory", "Name", "Description"]);
  assert.deepEqual(root.uniqueRules.map((rule) => [rule.label, rule.expression]),
    [["UR1", "GlobalId"]]);
  assert.deepEqual(schema.entities.find((entity) => entity.name === "IfcBeam")?.supertypes,
    ["IfcBuildingElement"]);
  const siUnit = schema.entities.find((entity) => entity.name === "IfcSIUnit");
  assert.deepEqual(siUnit?.derivedAttributes.map((attribute) => attribute.declaration),
    ["SELF\\IfcNamedUnit.Dimensions"]);
  assert.equal(siUnit?.derivedAttributes[0].name, "Dimensions");
  const objectDefinition = schema.entities.find((entity) => entity.name === "IfcObjectDefinition");
  assert.equal(objectDefinition?.inverseAttributes.length, 7);
  assert.deepEqual(objectDefinition?.inverseAttributes[0].forAttribute, "RelatedObjects");
  assert.equal(schema.entities.find((entity) => entity.name === "IfcCartesianPoint")?.whereRules[0].label,
    "CP2Dor3D");
  assert.deepEqual(schema.types.find((type) => type.name === "IfcBeamTypeEnum")?.members.slice(0, 2),
    ["BEAM", "JOIST"]);
  assert.equal(schema.types.find((type) => type.name === "IfcActorSelect")?.kind, "select");
  assert.equal(schema.types.find((type) => type.name === "IfcPositiveLengthMeasure")?.whereRules[0].expression,
    "SELF > 0.");
});
