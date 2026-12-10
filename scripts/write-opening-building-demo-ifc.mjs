import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { readStepFile } from "../packages/step-reader/dist/index.js";
import { validateIfcRelationships, validateStepEntityValues, writeStepFile } from "../packages/step-writer/dist/index.js";
import { resolveIfcProductMeshesReport } from "../packages/geometry/dist/index.js";

const root = resolve(import.meta.dirname, "..");
const manifest = JSON.parse(await readFile(resolve(root, "references/manifest.json"), "utf8"));
const schema = await readFile(resolve(root, manifest.localPath), "utf8");
if (createHash("sha256").update(schema).digest("hex") !== manifest.sha256) throw new Error("Pinned schema hash mismatch");
const model = compileSchema(parseSchema(schema));
const source = await readFile(resolve(root, "fixtures/semantic-building.ifc"), "utf8");
const ref = (id) => ({ kind: "reference", id });
const list = (...values) => ({ kind: "aggregate", values });
const str = (value) => ({ kind: "string", value });
const guid = (id) => str(id.toString(36).padStart(22, "0"));
const entities = readStepFile(source, model).entities.map((entity) => entity.id === 60 ? {
  ...entity, attributes: { ...entity.attributes, RelatedElements: list(
    ...entity.attributes.RelatedElements.values.filter((value) => ![44, 49, 54].includes(value.id)), ref(75)),
  },
} : entity);
entities.push(
  { id: 75, type: "IfcElementAssembly", attributes: { GlobalId: guid(75), Name: str("Front wall assembly"),
    ObjectPlacement: ref(19), PredefinedType: { kind: "enum", value: "NOTDEFINED" },
  } },
  { id: 76, type: "IfcRelAggregates", attributes: { GlobalId: guid(76), RelatingObject: ref(75),
    RelatedObjects: list(ref(44), ref(49), ref(54)),
  } },
  { id: 77, type: "IfcOpeningElement", attributes: { GlobalId: guid(77), Name: str("Entrance opening"),
    ObjectPlacement: ref(19), PredefinedType: { kind: "enum", value: "OPENING" },
  } },
  { id: 78, type: "IfcRelVoidsElement", attributes: { GlobalId: guid(78),
    RelatingBuildingElement: ref(75), RelatedOpeningElement: ref(77),
  } },
  { id: 79, type: "IfcRelFillsElement", attributes: { GlobalId: guid(79),
    RelatingOpeningElement: ref(77), RelatedBuildingElement: ref(73),
  } },
);
const validation = validateStepEntityValues(model, entities);
const relationships = validateIfcRelationships(entities);
if (validation.issues.length || validation.uncheckedAttributes.length || relationships.length) {
  throw new Error("Invalid opening building: " + JSON.stringify({ validation, relationships }));
}
const content = writeStepFile(model, entities, { fileName: "opening-building.ifc",
  timestamp: "2026-12-11T00:00:00" });
const output = resolve(root, process.argv[2] ?? "generated/opening-building.ifc");
await mkdir(dirname(output), { recursive: true });
await writeFile(output, content);
const report = resolveIfcProductMeshesReport(readStepFile(content, model).entities);
if (report.issues.length || report.meshes.length !== 9 ||
  report.meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0) !== 108) {
  throw new Error("Opening building scene failed: " + JSON.stringify(report.issues));
}
console.log(JSON.stringify({ output, records: entities.length, meshes: report.meshes.length,
  triangles: 108, relationshipIssues: relationships.length }, null, 2));
