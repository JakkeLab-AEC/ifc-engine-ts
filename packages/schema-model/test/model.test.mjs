import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parseSchema } from "@jakkelab-aec/ifc-express-parser";
import { compileSchema, entityModel } from "../dist/index.js";

test("flattens inherited STEP slots and retains derived placeholders", () => {
  const source = `SCHEMA Demo;
ENTITY Base; A : STRING; B : OPTIONAL INTEGER; END_ENTITY;
ENTITY Child SUBTYPE OF (Base);
 C : REAL;
 DERIVE SELF\\Base.A : STRING := 'computed'; D : INTEGER := 1;
 INVERSE Back : SET OF Base FOR A;
 END_ENTITY;
END_SCHEMA;`;
  const model = compileSchema(parseSchema(source));
  assert.deepEqual(entityModel(model, "Child")?.attributes.map((attribute) =>
    [attribute.name, attribute.declaredIn, attribute.optional, attribute.derived]), [
    ["A", "Base", false, true],
    ["B", "Base", true, false],
    ["C", "Child", false, false],
  ]);
});

test("rejects an unknown supertype and a missing derived target", () => {
  assert.throws(() => compileSchema(parseSchema(
    "SCHEMA X; ENTITY A SUBTYPE OF (Missing); END_ENTITY; END_SCHEMA;")), /Unknown supertype/);
  assert.throws(() => compileSchema(parseSchema(
    "SCHEMA X; ENTITY A; DERIVE SELF\\A.Unknown : INTEGER := 1; END_ENTITY; END_SCHEMA;")),
  /Cannot resolve derived redeclaration/);
});

test("compiles the pinned IFC4 schema with deterministic attribute order", async () => {
  const source = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const schema = parseSchema(source);
  const model = compileSchema(schema);
  assert.equal(model.entities.length, 776);
  assert.equal(model.types.length, 397);
  assert.deepEqual(entityModel(model, "IfcBeam")?.attributes.slice(0, 4).map((item) => item.name),
    ["GlobalId", "OwnerHistory", "Name", "Description"]);
  assert.deepEqual(entityModel(model, "IfcSIUnit")?.attributes.map((item) => [item.name, item.derived]),
    [["Dimensions", true], ["UnitType", false], ["Prefix", false], ["Name", false]]);
  assert.equal(JSON.stringify(compileSchema(schema)), JSON.stringify(model));
});
