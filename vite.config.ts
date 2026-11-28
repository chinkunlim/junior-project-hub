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
    rollupOptions: {
      output: {
        // Refs: ISSUE-002 — isolate heavy third-party charts and Supabase SDK into cacheable vendor chunks.
        // Refs: ISSUE-005 — Rolldown groups also capture each matched package's dependencies, so React must be
        // claimed first (highest priority); otherwise React lands in vendor-charts and the 460 KB chart chunk
        // becomes part of every first page load.
        codeSplitting: {
          groups: [
            { name: "vendor-react", test: /[\\/]node_modules[\\/](?:\.pnpm[\\/][^\\/]+[\\/]node_modules[\\/])?(?:react|react-dom|scheduler)[\\/]/, priority: 30 },
            { name: "vendor-supabase", test: /[\\/]node_modules[\\/](?:\.pnpm[\\/][^\\/]+[\\/]node_modules[\\/])?@supabase[\\/]/, priority: 20 },
            { name: "vendor-charts", test: /[\\/]node_modules[\\/](?:\.pnpm[\\/][^\\/]+[\\/]node_modules[\\/])?(?:recharts|d3-[^\\/]+|victory-vendor)[\\/]/, priority: 10 },
          ],
        },
      },
    },
  },
  resolve: {
    alias: {
      "@seed": path.resolve(ROOT_DIR, "seed"),
    },
  },
});
