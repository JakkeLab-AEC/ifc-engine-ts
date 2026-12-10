import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseSchema } from "../packages/express-parser/dist/index.js";

const manifest = JSON.parse(await readFile(new URL("../references/manifest.json", import.meta.url), "utf8"));
const source = await readFile(resolve(import.meta.dirname, "..", manifest.localPath), "utf8");
const schema = parseSchema(source);
const byKind = (kind) => schema.types.filter((type) => type.kind === kind).length;
console.log(JSON.stringify({
  schema: schema.name,
  entities: schema.entities.length,
  types: schema.types.length,
  enumerations: byKind("enumeration"),
  selects: byKind("select"),
  definedTypes: byKind("defined"),
}, null, 2));
