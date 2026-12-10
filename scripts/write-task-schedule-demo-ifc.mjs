import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";
import { readIfcTaskSchedules, readStepFile } from "../packages/step-reader/dist/index.js";
import { validateStepEntityValues, validateIfcRelationships, writeStepFile } from "../packages/step-writer/dist/index.js";
import { resolveIfcProductMeshesReport } from "../packages/geometry/dist/index.js";

const root = resolve(import.meta.dirname, "..");
const schema = await readFile(resolve(root, "references/ifc4/IFC4_ADD2_TC1.exp"), "utf8");
const model = compileSchema(parseSchema(schema));
const source = await readFile(resolve(root, "fixtures/resource-assignment-building.ifc"), "utf8");
const entities = readStepFile(source, model).entities;
const ref = (id) => ({ kind: "reference", id });
const str = (value) => ({ kind: "string", value });
const task = entities.find((entity) => entity.id === 103);
if (!task) throw new Error("Installation task #103 is missing");
task.attributes.TaskTime = ref(109);
entities.push({ id: 109, type: "IfcTaskTime", attributes: {
  Name: str("Column installation schedule"), ScheduleDuration: str("P2D"),
  ScheduleStart: str("2026-12-14T09:00:00"), ScheduleFinish: str("2026-12-16T09:00:00"),
} });
const validation = validateStepEntityValues(model, entities);
const relationships = validateIfcRelationships(entities);
if (validation.issues.length || validation.uncheckedAttributes.length || relationships.length) {
  throw new Error(JSON.stringify({ validation, relationships }));
}
const content = writeStepFile(model, entities, { fileName: "task-schedule-building.ifc",
  timestamp: "2026-12-11T00:00:00" });
const reread = readStepFile(content, model).entities;
const schedules = readIfcTaskSchedules(reread);
const expected = [{ taskId: 103, timeId: 109, scheduleStart: "2026-12-14T09:00:00",
  scheduleFinish: "2026-12-16T09:00:00", scheduleDuration: "P2D" }];
if (JSON.stringify(schedules) !== JSON.stringify(expected)) {
  throw new Error("Task schedule round-trip failed: " + JSON.stringify(schedules));
}
const report = resolveIfcProductMeshesReport(reread);
const triangles = report.meshes.reduce((sum, mesh) => sum + mesh.triangles.length, 0);
if (report.issues.length || report.meshes.length !== 10 || triangles !== 232) {
  throw new Error("Task schedule building failed: " + JSON.stringify(report));
}
const output = resolve(root, process.argv[2] ?? "fixtures/task-schedule-building.ifc");
await writeFile(output, content);
console.log(JSON.stringify({ output, records: entities.length, meshes: report.meshes.length,
  triangles, taskTimeId: 109 }, null, 2));
