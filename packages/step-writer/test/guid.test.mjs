import assert from "node:assert/strict";
import test from "node:test";
import { compressIfcGuid, expandIfcGuid } from "@jakkelab-aec/ifc-step-writer";

test("IFC GlobalId matches the buildingSMART published UUID example", () => {
  const uuid = "f70dd363-bfe3-495d-84a0-2c02dcb7d4d2";
  const ifcGuid = "3t3TDZl_D9NOIWB0BSjzJI";
  assert.equal(compressIfcGuid(uuid), ifcGuid);
  assert.equal(expandIfcGuid(ifcGuid), uuid);
});

test("IFC GlobalId round-trips boundary UUIDs and rejects malformed input", () => {
  for (const uuid of ["00000000-0000-0000-0000-000000000000", "ffffffff-ffff-ffff-ffff-ffffffffffff"])
    assert.equal(expandIfcGuid(compressIfcGuid(uuid)), uuid);
  assert.throws(() => compressIfcGuid("not-a-uuid"), /Invalid UUID/);
  assert.throws(() => expandIfcGuid("4" + "0".repeat(21)), /Invalid IFC GlobalId/);
  assert.throws(() => expandIfcGuid("0".repeat(21)), /Invalid IFC GlobalId/);
});
