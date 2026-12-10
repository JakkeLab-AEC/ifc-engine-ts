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
const entities = readStepFile(source, model).entities;
const ref = (id) => ({ kind: "reference", id });
const str = (value) => ({ kind: "string", value });
const real = (value) => ({ kind: "real", value });
const aggregate = (values) => ({ kind: "aggregate", values });
const surface = (id, itemId, name, color) => [
  { id, type: "IfcColourRgb", attributes: { Name: str(name), Red: real(color[0]),
    Green: real(color[1]), Blue: real(color[2]) } },
  { id: id + 1, type: "IfcSurfaceStyleShading", attributes: { SurfaceColour: ref(id) } },
  { id: id + 2, type: "IfcSurfaceStyle", attributes: { Name: str(name), Side: { kind: "enum", value: "BOTH" },
    Styles: aggregate([ref(id + 1)]) } },
  { id: id + 3, type: "IfcStyledItem", attributes: { Item: ref(itemId), Styles: aggregate([ref(id + 2)]) } },
];
entities.push(...surface(61, 56, "Roof red", [0.8, 0.2, 0.16]));
entities.push(...surface(65, 51, "Door lintel gold", [0.9, 0.64, 0.15]));
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error("Invalid styled fixture: " + JSON.stringify(validation));
const content = writeStepFile(model, entities, { fileName: "styled-building.ifc", timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/styled-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const report = resolveIfcProductMeshesReport(readStepFile(content, model).entities);
if (report.issues.length || report.meshes.length !== 8 ||
  JSON.stringify(report.meshes.find((mesh) => mesh.sourceItemId === 56)?.color) !== JSON.stringify([0.8, 0.2, 0.16])) {
  throw new Error("Styled scene readback failed");
}
console.log(JSON.stringify({ output, sha256: createHash("sha256").update(content).digest("hex"),
  records: entities.length, meshes: report.meshes.length,
  coloredMeshes: report.meshes.filter((mesh) => mesh.color).length }, null, 2));
