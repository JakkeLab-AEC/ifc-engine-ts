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
const real = (value) => ({ kind: "real", value });
const integer = (value) => ({ kind: "integer", value });
const ref = (id) => ({ kind: "reference", id });
const aggregate = (values) => ({ kind: "aggregate", values });
entities.push(
  { id: 61, type: "IfcColourRgbList", attributes: { ColourList: aggregate([
    [0.92, 0.24, 0.2], [0.16, 0.52, 0.9], [0.94, 0.76, 0.19],
  ].map((color) => aggregate(color.map(real)))) } },
  { id: 62, type: "IfcIndexedColourMap", attributes: {
    MappedTo: ref(56), Colours: ref(61), ColourIndex: aggregate([1, 1, 2, 2, 3, 3, 1, 1, 2, 2, 3, 3].map(integer)),
    Opacity: real(0.9),
  } },
);
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error("Invalid indexed colour fixture");
const content = writeStepFile(model, entities, { fileName: "indexed-colour-building.ifc", timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/indexed-colour-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const scene = resolveIfcProductMeshesReport(readStepFile(content, model).entities);
const roof = scene.meshes.find((mesh) => mesh.productId === 59);
if (scene.issues.length || roof?.faceColors?.length !== 12) throw new Error("Indexed colour scene readback failed");
console.log(JSON.stringify({ output, sha256: createHash("sha256").update(content).digest("hex"),
  records: entities.length, meshes: scene.meshes.length,
  triangles: scene.meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0) }, null, 2));
