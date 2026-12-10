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
const source = await readFile(resolve(root, "fixtures/styled-building.ifc"), "utf8");
const ref = (id) => ({ kind: "reference", id });
const list = (...values) => ({ kind: "aggregate", values });
const enumeration = (value) => ({ kind: "enum", value });
const real = (value) => ({ kind: "real", value });
const entities = readStepFile(source, model).entities.map((entity) => {
  if ([24, 59].includes(entity.id)) return { ...entity, type: "IfcSlab", attributes: {
    ...entity.attributes, PredefinedType: enumeration(entity.id === 24 ? "FLOOR" : "ROOF"),
  } };
  if ([29, 34, 39, 44, 49, 54].includes(entity.id)) return { ...entity, type: "IfcWall", attributes: {
    ...entity.attributes, PredefinedType: enumeration("NOTDEFINED"),
  } };
  if (entity.id === 60) return { ...entity, attributes: { ...entity.attributes,
    RelatedElements: list(...entity.attributes.RelatedElements.values, ref(73)),
  } };
  return entity;
});
const min = [3.05, 0.08, 0], max = [4.95, 0.14, 2.15];
const points = [
  [min[0], min[1], min[2]], [max[0], min[1], min[2]], [max[0], max[1], min[2]], [min[0], max[1], min[2]],
  [min[0], min[1], max[2]], [max[0], min[1], max[2]], [max[0], max[1], max[2]], [min[0], max[1], max[2]],
];
const triangles = [[1, 3, 2], [1, 4, 3], [5, 6, 7], [5, 7, 8], [1, 2, 6], [1, 6, 5],
  [2, 3, 7], [2, 7, 6], [3, 4, 8], [3, 8, 7], [4, 1, 5], [4, 5, 8]];
entities.push(...createTriangulatedRepresentation({ points, triangles }, { baseId: 69, contextId: 3, closed: true }));
entities.push({ id: 73, type: "IfcDoor", attributes: {
  GlobalId: { kind: "string", value: (73).toString(36).padStart(22, "0") },
  Name: { kind: "string", value: "Entrance door" }, ObjectPlacement: ref(19), Representation: ref(72),
  OverallHeight: real(2.15), OverallWidth: real(1.9), PredefinedType: enumeration("DOOR"),
} }, { id: 74, type: "IfcStyledItem", attributes: { Item: ref(70), Styles: list(ref(67)) } });
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length || validateIfcRelationships(entities).length) {
  throw new Error("Invalid semantic building: " + JSON.stringify(validation));
}
const content = writeStepFile(model, entities, { fileName: "semantic-building.ifc",
  timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/semantic-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const report = resolveIfcProductMeshesReport(readStepFile(content, model).entities);
if (report.issues.length || report.meshes.length !== 9 ||
  report.meshes.find((mesh) => mesh.productId === 73)?.triangles.length !== 12) {
  throw new Error("Semantic building scene failed: " + JSON.stringify(report.issues));
}
console.log(JSON.stringify({ output, records: entities.length, meshes: report.meshes.length,
  triangles: report.meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0),
  colors: report.meshes.filter((mesh) => mesh.color).length }, null, 2));
