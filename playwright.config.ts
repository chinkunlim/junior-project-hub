/**
 * @file Playwright config for browser smoke tests (`pnpm run test:e2e`).
 * Starts Vite in Demo Mode (Supabase env blanked, so no real data or credentials are touched) on 127.0.0.1
 * and runs e2e/*.spec.ts on a desktop and a phone viewport.
 */
import { defineConfig, devices } from "@playwright/test";

const PORT = 5198;

export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  fullyParallel: true,
  reporter: [["list"]],
  // Reduced motion: the login page animates continuously, which keeps elements from becoming "stable".
  // channel "chromium" = full Chromium in new headless mode; the separate headless-shell build never renders
  // frames on recent macOS (requestAnimationFrame stalls), which makes every click wait forever.
  use: { baseURL: `http://127.0.0.1:${PORT}`, trace: "retain-on-failure", channel: "chromium", contextOptions: { reducedMotion: "reduce" } },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: `pnpm exec vite --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: false,
    env: { VITE_SUPABASE_URL: "", VITE_SUPABASE_ANON_KEY: "" },
  },
});
