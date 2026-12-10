import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { readStepFile } from "../packages/step-reader/dist/index.js";
import { validateStepEntityValues, writeStepFile } from "../packages/step-writer/dist/index.js";
import { resolveIfcProductMeshesReport } from "../packages/geometry/dist/index.js";

const root = resolve(import.meta.dirname, "..");
const manifest = JSON.parse(await readFile(resolve(root, "references/manifest.json"), "utf8"));
const schema = await readFile(resolve(root, manifest.localPath), "utf8");
if (createHash("sha256").update(schema).digest("hex") !== manifest.sha256) throw new Error("Pinned schema hash mismatch");
const model = compileSchema(parseSchema(schema));
const source = await readFile(resolve(root, "fixtures/small-building.ifc"), "utf8");
const ref = (id) => ({ kind: "reference", id });
const aggregate = (values) => ({ kind: "aggregate", values });
const original = readStepFile(source, model).entities;
const roofPoints = original.find((item) => item.id === 55)?.attributes.CoordList;
if (roofPoints?.kind !== "aggregate" || roofPoints.values.length !== 8) throw new Error("Unexpected roof point list");
const entities = original.map((item) => item.id === 56 ? {
  ...item, type: "IfcFacetedBrep", attributes: { Outer: ref(87) },
} : item);
roofPoints.values.forEach((coordinates, index) => entities.push({
  id: 61 + index, type: "IfcCartesianPoint", attributes: { Coordinates: coordinates },
}));
const faces = [
  [1, 4, 3, 2], [5, 6, 7, 8], [1, 2, 6, 5],
  [2, 3, 7, 6], [3, 4, 8, 7], [4, 1, 5, 8],
];
faces.forEach((row, index) => {
  entities.push({ id: 69 + index, type: "IfcPolyLoop", attributes: {
    Polygon: aggregate(row.map((point) => ref(60 + point))),
  } });
  entities.push({ id: 75 + index, type: "IfcFaceOuterBound", attributes: {
    Bound: ref(69 + index), Orientation: { kind: "enum", value: "T" },
  } });
  entities.push({ id: 81 + index, type: "IfcFace", attributes: { Bounds: aggregate([ref(75 + index)]) } });
});
entities.push({ id: 87, type: "IfcClosedShell", attributes: {
  CfsFaces: aggregate(faces.map((_, index) => ref(81 + index))),
} });
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error("Invalid faceted BRep fixture: " + JSON.stringify(validation));
const content = writeStepFile(model, entities, { fileName: "faceted-brep-building.ifc", timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/faceted-brep-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const report = resolveIfcProductMeshesReport(readStepFile(content, model).entities);
if (report.issues.length || report.meshes.length !== 8 ||
  report.meshes.find((mesh) => mesh.sourceItemId === 56)?.triangles.length !== 12) {
  throw new Error("Faceted BRep scene readback failed: " + JSON.stringify(report.issues));
}
console.log(JSON.stringify({ output, sha256: createHash("sha256").update(content).digest("hex"),
  records: entities.length, meshes: report.meshes.length,
  triangles: report.meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0) }, null, 2));
