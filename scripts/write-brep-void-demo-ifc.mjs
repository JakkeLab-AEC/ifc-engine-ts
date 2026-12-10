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
const source = await readFile(resolve(root, "fixtures/faceted-brep-building.ifc"), "utf8");
const ref = (id) => ({ kind: "reference", id });
const aggregate = (values) => ({ kind: "aggregate", values });
const real = (value) => ({ kind: "real", value });
const str = (value) => ({ kind: "string", value });
const entities = readStepFile(source, model).entities.map((item) => item.id === 56 ? {
  ...item, type: "IfcFacetedBrepWithVoids", attributes: { Outer: ref(87), Voids: aggregate([ref(114)]) },
} : item.id === 57 ? {
  ...item, attributes: { ...item.attributes, RepresentationType: str("Brep") },
} : item);
const inner = [[0, 0, 3.05], [8, 0, 3.05], [8, 6, 3.05], [0, 6, 3.05],
  [0, 0, 3.25], [8, 0, 3.25], [8, 6, 3.25], [0, 6, 3.25]];
inner.forEach((point, index) => entities.push({ id: 88 + index, type: "IfcCartesianPoint",
  attributes: { Coordinates: aggregate(point.map(real)) } }));
const faces = [[1, 4, 3, 2], [5, 6, 7, 8], [1, 2, 6, 5],
  [2, 3, 7, 6], [3, 4, 8, 7], [4, 1, 5, 8]];
faces.forEach((row, index) => {
  entities.push({ id: 96 + index, type: "IfcPolyLoop", attributes: {
    Polygon: aggregate(row.toReversed().map((point) => ref(87 + point))),
  } });
  entities.push({ id: 102 + index, type: "IfcFaceOuterBound", attributes: {
    Bound: ref(96 + index), Orientation: { kind: "enum", value: "T" },
  } });
  entities.push({ id: 108 + index, type: "IfcFace", attributes: { Bounds: aggregate([ref(102 + index)]) } });
});
entities.push({ id: 114, type: "IfcClosedShell", attributes: {
  CfsFaces: aggregate(faces.map((_, index) => ref(108 + index))),
} });
entities.push(
  { id: 115, type: "IfcColourRgb", attributes: { Name: str("Translucent roof"),
    Red: real(0.25), Green: real(0.7), Blue: real(0.75) } },
  { id: 116, type: "IfcSurfaceStyleShading", attributes: { SurfaceColour: ref(115), Transparency: real(0.55) } },
  { id: 117, type: "IfcSurfaceStyle", attributes: { Name: str("Translucent roof"),
    Side: { kind: "enum", value: "BOTH" }, Styles: aggregate([ref(116)]) } },
  { id: 118, type: "IfcStyledItem", attributes: { Item: ref(56), Styles: aggregate([ref(117)]) } },
);
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error("Invalid BRep void fixture: " + JSON.stringify(validation));
const content = writeStepFile(model, entities, { fileName: "brep-void-building.ifc", timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/brep-void-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const report = resolveIfcProductMeshesReport(readStepFile(content, model).entities);
if (report.issues.length || report.meshes.length !== 8 ||
  report.meshes.find((mesh) => mesh.sourceItemId === 56)?.triangles.length !== 24) {
  throw new Error("BRep void scene readback failed: " + JSON.stringify(report.issues));
}
console.log(JSON.stringify({ output, sha256: createHash("sha256").update(content).digest("hex"),
  records: entities.length, meshes: report.meshes.length,
  triangles: report.meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0) }, null, 2));
