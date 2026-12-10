import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import test from "node:test";
import { inspectIfc, splitStepArguments } from "@jakkelab-aec/ifc-step-inspect";

const execFileAsync = promisify(execFile);

test("building fixture has eight connected box meshes and a reproducible door opening", async () => {
  const root = new URL("../", import.meta.url);
  await execFileAsync(process.execPath, [fileURLToPath(new URL("../scripts/write-building-demo-ifc.mjs", import.meta.url))], {
    cwd: fileURLToPath(root),
  });
  const content = await readFile(new URL("../generated/small-building.ifc", import.meta.url), "utf8");
  assert.equal(content, await readFile(new URL("../fixtures/small-building.ifc", import.meta.url), "utf8"));
  assert.equal(createHash("sha256").update(content).digest("hex"),
    "df37ccfda9a60d95f11f932bbb34607ac475338a7b460779e11f36a2f4f5425c");
  const result = inspectIfc(content);
  assert.deepEqual(result.issues, []);
  assert.equal(result.records.length, 60);
  assert.equal(result.referenceCount, 81);
  const faces = result.records.filter((record) => record.type === "IFCTRIANGULATEDFACESET");
  assert.equal(faces.length, 8);
  assert.equal(faces.reduce((sum, record) => {
    const faceRows = splitStepArguments(record.arguments)[3];
    return sum + splitStepArguments(faceRows.slice(1, -1)).length;
  }, 0), 96);
  const products = result.records.filter((record) => record.type === "IFCBUILDINGELEMENTPROXY");
  assert.equal(products.length, 8);
  assert.match(content, /Front wall left of door/);
  assert.match(content, /Front wall right of door/);
  assert.match(content, /Front wall over door/);
});
