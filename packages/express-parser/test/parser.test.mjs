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
  assert.equal(schema.entities[0].abstract, true);
  assert.deepEqual(schema.entities[1].supertypes, ["DemoBase"]);
  assert.deepEqual(schema.entities[0].attributes.map((attr) => attr.optional), [false, true]);
  assert.equal(schema.entities[1].attributes[0].typeExpression, "LIST [1:?] OF REAL");
  assert.match(schema.entities[1].trailingClauses, /DERIVE[\s\S]*WHERE/);
});

test("parser rejects incomplete declarations", () => {
  assert.throws(() => parseSchema("SCHEMA X; ENTITY A; X : STRING; END_ENTITY;"),
    /Unexpected end of schema/);
});

test("official IFC4 schema parses and preserves representative declarations", async () => {
  const source = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const schema = parseSchema(source);
  assert.equal(schema.name, "IFC4");
  assert.ok(schema.entities.length > 700);
  assert.ok(schema.types.length > 300);
  const root = schema.entities.find((entity) => entity.name === "IfcRoot");
  assert.ok(root?.abstract);
  assert.deepEqual(root.attributes.map((attribute) => attribute.name),
    ["GlobalId", "OwnerHistory", "Name", "Description"]);
  assert.deepEqual(schema.entities.find((entity) => entity.name === "IfcBeam")?.supertypes,
    ["IfcBuildingElement"]);
  assert.deepEqual(schema.types.find((type) => type.name === "IfcBeamTypeEnum")?.members.slice(0, 2),
    ["BEAM", "JOIST"]);
  assert.equal(schema.types.find((type) => type.name === "IfcActorSelect")?.kind, "select");
});
