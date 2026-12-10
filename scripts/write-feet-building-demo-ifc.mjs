import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { readStepFile } from "../packages/step-reader/dist/index.js";
import { validateStepEntityValues, writeStepFile } from "../packages/step-writer/dist/index.js";
import { resolveIfcLengthUnitScale, resolveIfcProductMeshesReport } from "../packages/geometry/dist/index.js";

const root = resolve(import.meta.dirname, "..");
const manifest = JSON.parse(await readFile(resolve(root, "references/manifest.json"), "utf8"));
const schema = await readFile(resolve(root, manifest.localPath), "utf8");
if (createHash("sha256").update(schema).digest("hex") !== manifest.sha256) throw new Error("Pinned schema hash mismatch");
const model = compileSchema(parseSchema(schema));
const source = await readFile(resolve(root, "fixtures/small-building.ifc"), "utf8");
const ref = (id) => ({ kind: "reference", id });
const real = (value) => ({ kind: "real", value });
const integer = (value) => ({ kind: "integer", value });
const aggregate = (values) => ({ kind: "aggregate", values });
const entities = readStepFile(source, model).entities.map((item) => item.id === 8 ? {
  ...item, attributes: { Units: aggregate([ref(63), ref(5), ref(6), ref(7)]) },
} : item);
entities.push(
  { id: 61, type: "IfcDimensionalExponents", attributes: {
    LengthExponent: integer(1), MassExponent: integer(0), TimeExponent: integer(0),
    ElectricCurrentExponent: integer(0), ThermodynamicTemperatureExponent: integer(0),
    AmountOfSubstanceExponent: integer(0), LuminousIntensityExponent: integer(0),
  } },
  { id: 62, type: "IfcMeasureWithUnit", attributes: {
    ValueComponent: { kind: "typed", type: "IfcLengthMeasure", value: real(0.3048) }, UnitComponent: ref(4),
  } },
  { id: 63, type: "IfcConversionBasedUnit", attributes: {
    Dimensions: ref(61), UnitType: { kind: "enum", value: "LENGTHUNIT" },
    Name: { kind: "string", value: "FOOT" }, ConversionFactor: ref(62),
  } },
);
const validation = validateStepEntityValues(model, entities);
if (validation.issues.length || validation.uncheckedAttributes.length) throw new Error("Invalid feet fixture: " + JSON.stringify(validation.issues));
const content = writeStepFile(model, entities, { fileName: "feet-building.ifc", timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/feet-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const roundTrip = readStepFile(content, model).entities;
const scale = resolveIfcLengthUnitScale(roundTrip);
const scene = resolveIfcProductMeshesReport(roundTrip);
if (scale !== 0.3048 || scene.issues.length || scene.meshes.length !== 8) throw new Error("Feet unit readback failed");
console.log(JSON.stringify({ output, sha256: createHash("sha256").update(content).digest("hex"),
  records: entities.length, metreScale: scale, meshes: scene.meshes.length }, null, 2));
