import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parseSchema } from "@jakkelab-aec/ifc-express-parser";
import { compileSchema } from "@jakkelab-aec/ifc-schema-model";
import { readIfcProcessAssignments, readIfcProcessSequences, readStepFile } from "@jakkelab-aec/ifc-step-reader";

test("installation task links two columns after IFC4 round-trip", async () => {
  const schema = compileSchema(parseSchema(await readFile("references/ifc4/IFC4_ADD2_TC1.exp", "utf8")));
  const entities = readStepFile(await readFile("fixtures/process-assignment-building.ifc", "utf8"), schema).entities;
  assert.deepEqual(readIfcProcessAssignments(entities), [
    { relationId: 104, processId: 103, relatedObjectIds: [73, 82] },
  ]);
});

test("process reader retains quantity reference when provided", () => {
  const ref = (id) => ({ kind: "reference", id });
  assert.deepEqual(readIfcProcessAssignments([{ id: 5, type: "IfcRelAssignsToProcess", attributes: {
    RelatingProcess: ref(1), RelatedObjects: { kind: "aggregate", values: [ref(2), ref(3)] },
    QuantityInProcess: ref(4),
  } }]), [{ relationId: 5, processId: 1, relatedObjectIds: [2, 3], quantityInProcessId: 4 }]);
});

test("process sequence links installation to inspection in IFC4 fixture", async () => {
  const schema = compileSchema(parseSchema(await readFile("references/ifc4/IFC4_ADD2_TC1.exp", "utf8")));
  const entities = readStepFile(await readFile("fixtures/process-sequence-building.ifc", "utf8"), schema).entities;
  assert.deepEqual(readIfcProcessSequences(entities), [
    { relationId: 106, predecessorId: 103, successorId: 105, sequenceType: "FINISH_START" },
  ]);
});

test("user-defined sequence type and lag reference survive reading", () => {
  const ref = (id) => ({ kind: "reference", id });
  assert.deepEqual(readIfcProcessSequences([{ id: 9, type: "IfcRelSequence", attributes: {
    RelatingProcess: ref(1), RelatedProcess: ref(2), TimeLag: ref(8),
    SequenceType: { kind: "enum", value: "USERDEFINED" },
    UserDefinedSequenceType: { kind: "string", value: "handoff" },
  } }]), [{ relationId: 9, predecessorId: 1, successorId: 2,
    sequenceType: "handoff", timeLagId: 8 }]);
});
