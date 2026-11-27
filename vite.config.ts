/**
 * @file Vite configuration for Junior Project Hub (serves `web/` on 127.0.0.1 and builds to `dist/`).
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: path.resolve(ROOT_DIR, "web"),
  base: "./",
  envDir: ROOT_DIR,
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: 5173,
  },
  preview: {
    host: "127.0.0.1",
    port: 4173,
  },
  build: {
    outDir: path.resolve(ROOT_DIR, "dist"),
    emptyOutDir: true,
  },
  resolve: {
    alias: {
      "@seed": path.resolve(ROOT_DIR, "seed"),
    },
  },
});
