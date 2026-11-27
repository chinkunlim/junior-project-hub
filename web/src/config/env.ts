/**
 * @file Frontend environment loader: the ONLY frontend module allowed to inspect import.meta.env.
 */
import { createLogger } from "./logger.ts";

const logger = createLogger("config/env");
const DEFAULT_PUBLIC_URL = "https://chinkunlim.github.io/junior-project-hub/";

export interface WebEnvConfig {
  readonly mode: "demo" | "live";
  readonly supabaseUrl: string;
  readonly supabaseAnonKey: string;
  readonly publicUrl: string;
}

/**
 * Read optional Vite environment variables to select Demo Mode vs Supabase Live Mode.
 * @param overrideEnv Optional environment map for deterministic testing.
 * @returns Frozen frontend environment configuration object.
 */
export function loadWebEnv(overrideEnv?: Record<string, string | undefined>): WebEnvConfig {
  const metaEnv = (import.meta as { env?: Record<string, string | undefined> }).env ?? {};
  const source = overrideEnv ?? metaEnv;
  const supabaseUrl = (source.VITE_SUPABASE_URL || "").trim();
  const supabaseAnonKey = (source.VITE_SUPABASE_ANON_KEY || "").trim();
  const publicUrl = (source.VITE_APP_PUBLIC_URL || DEFAULT_PUBLIC_URL).trim();
  const mode = supabaseUrl && supabaseAnonKey ? "live" : "demo";
  logger.info(`web env resolved mode=${mode}`);
  return Object.freeze({ mode, supabaseUrl, supabaseAnonKey, publicUrl });
}
