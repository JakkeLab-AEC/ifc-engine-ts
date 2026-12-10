import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const manifest = JSON.parse(await readFile(resolve(root, "references/manifest.json"), "utf8"));
const destination = resolve(root, manifest.localPath);
const expected = manifest.sha256.toLowerCase();

function digest(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

async function verify() {
  const actual = digest(await readFile(destination));
  if (actual !== expected) {
    throw new Error("Reference hash mismatch: expected " + expected + ", got " + actual);
  }
  console.log("Verified " + manifest.schema + " SHA-256 " + actual);
}

if (process.argv[2] === "fetch") {
  const url = "https://raw.githubusercontent.com/buildingSMART/IFC4.x-development/" +
    manifest.sourceCommit + "/" + manifest.sourcePath;
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error("Reference download failed: HTTP " + response.status);
  const chunks = [];
  let total = 0;
  for await (const chunk of response.body) {
    total += chunk.byteLength;
    if (total > 20 * 1024 * 1024) throw new Error("Reference exceeds 20 MiB");
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks);
  const source = bytes.toString("utf8");
  if (!/\bSCHEMA\s+IFC4\s*;/i.test(source) || !/\bEND_SCHEMA\s*;/i.test(source)) {
    throw new Error("Reference is not a complete IFC4 EXPRESS schema");
  }
  const actual = digest(bytes);
  if (actual !== expected) {
    throw new Error("Downloaded reference hash mismatch: " + actual);
  }
  await mkdir(dirname(destination), { recursive: true });
  const temporary = destination + ".tmp";
  await writeFile(temporary, bytes);
  await rename(temporary, destination);
  await verify();
} else if (process.argv[2] === "verify") {
  await verify();
} else {
  throw new Error("Usage: node scripts/references.mjs fetch|verify");
}
