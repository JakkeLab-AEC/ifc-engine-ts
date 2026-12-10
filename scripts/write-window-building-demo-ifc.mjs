import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { readStepFile } from "../packages/step-reader/dist/index.js";
import { validateIfcRelationships, validateStepEntityValues, writeStepFile } from "../packages/step-writer/dist/index.js";
import { createTriangulatedRepresentation, resolveIfcProductMeshesReport } from "../packages/geometry/dist/index.js";

const root = resolve(import.meta.dirname, "..");
const manifest = JSON.parse(await readFile(resolve(root, "references/manifest.json"), "utf8"));
const schema = await readFile(resolve(root, manifest.localPath), "utf8");
if (createHash("sha256").update(schema).digest("hex") !== manifest.sha256) throw new Error("Pinned schema hash mismatch");
const model = compileSchema(parseSchema(schema));
const source = await readFile(resolve(root, "fixtures/opening-building.ifc"), "utf8");
const ref = (id) => ({ kind: "reference", id });
const list = (...values) => ({ kind: "aggregate", values });
const real = (value) => ({ kind: "real", value });
const str = (value) => ({ kind: "string", value });
const guid = (id) => str(id.toString(36).padStart(22, "0"));
const faces = [[1, 3, 2], [1, 4, 3], [5, 6, 7], [5, 7, 8], [1, 2, 6], [1, 6, 5],
  [2, 3, 7], [2, 7, 6], [3, 4, 8], [3, 8, 7], [4, 1, 5], [4, 5, 8]];
const box = ([x0, y0, z0], [x1, y1, z1]) => [
  [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
  [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1],
];
const regions = [
  [[7.8, 0, 0], [8, 6, 1]], [[7.8, 0, 2.2], [8, 6, 3]],
  [[7.8, 0, 1], [8, 2, 2.2]], [[7.8, 4, 1], [8, 6, 2.2]],
];
const wallPoints = regions.flatMap(([min, max]) => box(min, max));
const wallFaces = regions.flatMap((_, index) => faces.map((face) => face.map((id) => id + index * 8)));
const entities = readStepFile(source, model).entities.map((entity) => entity.id === 35 ? {
  ...entity, attributes: { ...entity.attributes,
    CoordList: list(...wallPoints.map((point) => list(...point.map(real)))),
  },
} : entity.id === 36 ? { ...entity, attributes: { ...entity.attributes,
  CoordIndex: list(...wallFaces.map((face) => list(...face.map((id) => ({ kind: "integer", value: id }))))),
} } : entity.id === 60 ? { ...entity, attributes: { ...entity.attributes,
  RelatedElements: list(...entity.attributes.RelatedElements.values, ref(84)),
} } : entity);
entities.push(...createTriangulatedRepresentation({
  points: box([7.83, 2.05, 1.05], [7.9, 3.95, 2.15]), triangles: faces,
}, { baseId: 80, contextId: 3, closed: true }));
entities.push(
  { id: 84, type: "IfcWindow", attributes: { GlobalId: guid(84), Name: str("Side window"),
    ObjectPlacement: ref(19), Representation: ref(83), OverallHeight: real(1.1), OverallWidth: real(1.9),
    PredefinedType: { kind: "enum", value: "WINDOW" },
  } },
  { id: 85, type: "IfcOpeningElement", attributes: { GlobalId: guid(85), Name: str("Side wall opening"),
    ObjectPlacement: ref(19), PredefinedType: { kind: "enum", value: "OPENING" },
  } },
  { id: 86, type: "IfcRelVoidsElement", attributes: { GlobalId: guid(86),
    RelatingBuildingElement: ref(39), RelatedOpeningElement: ref(85),
  } },
  { id: 87, type: "IfcRelFillsElement", attributes: { GlobalId: guid(87),
    RelatingOpeningElement: ref(85), RelatedBuildingElement: ref(84),
  } },
  { id: 88, type: "IfcColourRgb", attributes: { Name: str("Window blue"),
    Red: real(0.18), Green: real(0.58), Blue: real(0.85),
  } },
  { id: 89, type: "IfcSurfaceStyleShading", attributes: { SurfaceColour: ref(88) } },
  { id: 90, type: "IfcSurfaceStyle", attributes: { Name: str("Window blue"),
    Side: { kind: "enum", value: "BOTH" }, Styles: list(ref(89)),
  } },
  { id: 91, type: "IfcStyledItem", attributes: { Item: ref(81), Styles: list(ref(90)) } },
);
const validation = validateStepEntityValues(model, entities);
const relationships = validateIfcRelationships(entities);
if (validation.issues.length || validation.uncheckedAttributes.length || relationships.length) {
  throw new Error("Invalid window building: " + JSON.stringify({ validation, relationships }));
}
const content = writeStepFile(model, entities, { fileName: "window-building.ifc",
  timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/window-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const report = resolveIfcProductMeshesReport(readStepFile(content, model).entities);
const triangles = report.meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0);
if (report.issues.length || report.meshes.length !== 10 || triangles !== 156) {
  throw new Error("Window building scene failed: " + JSON.stringify(report.issues));
}
console.log(JSON.stringify({ output, records: entities.length, meshes: report.meshes.length,
  triangles, relationshipIssues: relationships.length }, null, 2));
