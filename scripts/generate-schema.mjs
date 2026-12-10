import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { createHash } from "node:crypto";
import { parseSchema } from "../packages/express-parser/dist/index.js";
import { compileSchema } from "../packages/schema-model/dist/index.js";

const manifest = JSON.parse(await readFile(new URL("../references/manifest.json", import.meta.url), "utf8"));
const root = resolve(import.meta.dirname, "..");
const source = await readFile(resolve(root, manifest.localPath), "utf8");
const sourceHash = createHash("sha256").update(source).digest("hex");
if (sourceHash !== manifest.sha256) throw new Error("Pinned EXPRESS schema hash mismatch");
const model = compileSchema(parseSchema(source));
const output = JSON.stringify({
  source: { schema: manifest.schema, version: manifest.version, sha256: sourceHash },
  ...model,
}) + "\n";
const target = resolve(root, "generated/ifc4.schema.json");
await mkdir(dirname(target), { recursive: true });
await writeFile(target, output, "utf8");
console.log(JSON.stringify({
  output: target,
  entities: model.entities.length,
  types: model.types.length,
  bytes: Buffer.byteLength(output),
  sha256: createHash("sha256").update(output).digest("hex"),
}, null, 2));
