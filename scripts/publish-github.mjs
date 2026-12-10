import { spawnSync } from "node:child_process";

const order = [
  "express-parser", "step-inspect", "step-codec", "schema-model",
  "step-writer", "step-reader", "geometry", "properties", "engine-ts",
];
for (const part of order) {
  const name = "@jakkelab-aec/ifc-" + part;
  const result = spawnSync("npm", ["publish", "--workspace", name,
    "--registry", "https://npm.pkg.github.com"], { stdio: "inherit", shell: process.platform === "win32" });
  if (result.status !== 0) {
    throw new Error("Publishing stopped at " + name + " (exit " + result.status + ")");
  }
}
