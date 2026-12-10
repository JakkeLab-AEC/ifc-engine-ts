import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { writeStepFile } from "../packages/step-writer/dist/index.js";
import { inspectIfc } from "../packages/step-inspect/dist/index.js";

const root = resolve(import.meta.dirname, "..");
const manifest = JSON.parse(await readFile(resolve(root, "references/manifest.json"), "utf8"));
const source = await readFile(resolve(root, manifest.localPath), "utf8");
if (createHash("sha256").update(source).digest("hex") !== manifest.sha256) {
  throw new Error("Pinned EXPRESS schema hash mismatch");
}
const model = compileSchema(parseSchema(source));
const aggregate = (values) => ({ kind: "aggregate", values });
const points = [[0, 0, 0], [2, 0, 0], [2, 2, 0], [0, 2, 0], [1, 1, 1]];
const triangles = [[1, 2, 5], [2, 3, 5], [3, 4, 5], [4, 1, 5], [1, 4, 3], [1, 3, 2]];
const content = writeStepFile(model, [
  { id: 1, type: "IfcCartesianPointList3D", attributes: {
    CoordList: aggregate(points.map((point) => aggregate(point.map((value) => ({ kind: "real", value }))))),
  } },
  { id: 2, type: "IfcTriangulatedFaceSet", attributes: {
    Coordinates: { kind: "reference", id: 1 },
    Closed: { kind: "enum", value: "T" },
    CoordIndex: aggregate(triangles.map((triangle) => aggregate(triangle.map((value) => ({ kind: "integer", value }))))),
  } },
], {
  fileName: "writer-tessellation.ifc",
  timestamp: "2026-12-10T23:30:00",
  descriptions: ["Synthetic Writer and tester smoke fixture; not a complete IFC project"],
});
const inspection = inspectIfc(content);
if (inspection.issues.some((issue) => issue.severity === "error")) {
  throw new Error("Generated IFC has structural errors: " + JSON.stringify(inspection.issues));
}
const target = resolve(root, "generated/writer-tessellation.ifc");
await mkdir(dirname(target), { recursive: true });
await writeFile(target, content, "utf8");
console.log(JSON.stringify({ output: target, records: inspection.records.length, schema: inspection.schemaIdentifiers }, null, 2));
