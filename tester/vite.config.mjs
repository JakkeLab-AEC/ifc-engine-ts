import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const testerRoot = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(testerRoot, "..");

export default defineConfig({
  root: testerRoot,
  publicDir: resolve(repoRoot, "fixtures"),
  plugins: [react()],
  resolve: {
    alias: {
      "@jakkelab-aec/ifc-step-inspect/source": resolve(repoRoot, "packages/step-inspect/src/index.ts"),
    },
  },
  server: {
    host: "127.0.0.1",
    port: 5174,
    strictPort: true,
    fs: { allow: [repoRoot] },
  },
  build: {
    outDir: resolve(testerRoot, "dist"),
    emptyOutDir: true,
  },
});
