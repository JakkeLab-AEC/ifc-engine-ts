import assert from "node:assert/strict";
import test from "node:test";
import * as sdk from "@jakkelab-aec/ifc-engine-ts";

test("the published SDK entry exposes the parser, model, inspector, reader and writer", () => {
  for (const name of ["parseSchema", "compileSchema", "inspectIfc", "readStepFile", "writeStepFile", "validateStepEntityValues", "compressIfcGuid", "expandIfcGuid", "createTriangulatedRepresentation", "createIfcRectangleExtrusion", "createIfcProfileExtrusion", "resolveIfcLocalPlacement", "resolveIfcLengthUnitScale", "resolveIfcTessellatedProducts", "resolveIfcProductMeshes", "resolveIfcProductMeshesReport", "resolveIfcMappedItem", "createPropertySetEntities", "createElementQuantityEntities"]) {
    assert.equal(typeof sdk[name], "function", name);
  }
});
