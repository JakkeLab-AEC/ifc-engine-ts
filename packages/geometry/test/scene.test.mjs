import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parseSchema } from "@jakkelab-aec/ifc-express-parser";
import { compileSchema } from "@jakkelab-aec/ifc-schema-model";
import { readStepFile } from "@jakkelab-aec/ifc-step-reader";
import { resolveIfcTessellatedProducts } from "@jakkelab-aec/ifc-geometry";

const ref = (id) => ({ kind: "reference", id });
const real = (value) => ({ kind: "real", value });
const aggregate = (values) => ({ kind: "aggregate", values });

test("scene resolver follows building products to eight world-metre face sets", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/small-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities;
  const products = resolveIfcTessellatedProducts(entities);
  assert.equal(products.length, 8);
  assert.equal(products.reduce((sum, product) => sum + product.triangles.length, 0), 96);
  assert.deepEqual(products[0].points[0], [0, 0, -0.25]);
  assert.equal(products[0].name, "Floor slab");
  assert.equal(products[0].closed, true);
  assert.equal(products[0].productId, 24);

  const millimetres = entities.map((item) => item.id === 4 ? {
    ...item, attributes: { ...item.attributes, Prefix: { kind: "enum", value: "MILLI" } },
  } : item.id === 19 ? {
    ...item, attributes: { ...item.attributes, RelativePlacement: ref(62) },
  } : item);
  millimetres.push({ id: 61, type: "IfcCartesianPoint", attributes: { Coordinates: aggregate([real(1000), real(0), real(0)]) } });
  millimetres.push({ id: 62, type: "IfcAxis2Placement3D", attributes: { Location: ref(61) } });
  const relocated = resolveIfcTessellatedProducts(millimetres);
  assert.deepEqual(relocated[0].points[0], [1, 0, -0.00025]);
  assert.deepEqual(relocated[0].points[1], [1.008, 0, -0.00025]);
});

test("scene resolver applies optional PnIndex indirection", async () => {
  const schema = await readFile(new URL("../../../references/ifc4/IFC4_ADD2_TC1.exp", import.meta.url), "utf8");
  const model = compileSchema(parseSchema(schema));
  const source = await readFile(new URL("../../../fixtures/small-building.ifc", import.meta.url), "utf8");
  const entities = readStepFile(source, model).entities.map((item) => item.id === 21 ? {
    ...item, attributes: { ...item.attributes, PnIndex: aggregate([2, 1, 3, 4, 5, 6, 7, 8].map((value) => ({ kind: "integer", value }))) },
  } : item);
  assert.deepEqual(resolveIfcTessellatedProducts(entities)[0].triangles[0], [2, 3, 1]);
});
