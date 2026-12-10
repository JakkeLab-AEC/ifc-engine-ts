import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { inspectIfc } from "@jakkelab-aec/ifc-step-inspect";

const execFileAsync = promisify(execFile);
const root = new URL("../", import.meta.url);

test("project demo is deterministic and connects project, spatial tree and tessellated proxy", async () => {
  await execFileAsync(process.execPath, [fileURLToPath(new URL("../scripts/write-project-demo-ifc.mjs", import.meta.url))], {
    cwd: fileURLToPath(root),
  });
  const source = await readFile(new URL("../generated/project-tessellation.ifc", import.meta.url), "utf8");
  assert.equal(source, await readFile(new URL("../fixtures/project-tessellation.ifc", import.meta.url), "utf8"));
  assert.equal(createHash("sha256").update(source).digest("hex"),
    "9eafd2e1a29b70890f916bf904e78f4fcfff31d8a9e0084fb89e0402ca665ed6");
  const inspected = inspectIfc(source);
  assert.equal(inspected.records.length, 25);
  assert.equal(inspected.referenceCount, 32);
  assert.deepEqual(inspected.issues, []);
  const byId = new Map(inspected.records.map((record) => [record.id, record]));
  for (const [id, type, references] of [
    [9, "IFCPROJECT", [3, 8]],
    [16, "IFCRELAGGREGATES", [9, 11]],
    [17, "IFCRELAGGREGATES", [11, 13]],
    [18, "IFCRELAGGREGATES", [13, 15]],
    [21, "IFCTRIANGULATEDFACESET", [20]],
    [22, "IFCSHAPEREPRESENTATION", [3, 21]],
    [23, "IFCPRODUCTDEFINITIONSHAPE", [22]],
    [24, "IFCBUILDINGELEMENTPROXY", [19, 23]],
    [25, "IFCRELCONTAINEDINSPATIALSTRUCTURE", [24, 15]],
  ]) {
    assert.equal(byId.get(id).type, type);
    assert.deepEqual(byId.get(id).references, references);
  }
});
