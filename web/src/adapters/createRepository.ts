/**
 * @file Repository factory selecting DemoRepository or SupabaseRepository from config/env.
 */
import seedJson from "@seed/project-seed.json";
import { loadWebEnv } from "../config/env.ts";
import { createLogger } from "../config/logger.ts";
import { DemoRepository } from "./demoRepository.ts";
import type { HubRepository } from "./repository.ts";
import { SupabaseRepository } from "./supabaseRepository.ts";

const logger = createLogger("adapters/createRepository");

/**
 * Instantiate the active HubRepository based on Vite environment configuration.
 * @returns DemoRepository when Supabase env vars are absent, otherwise SupabaseRepository.
 */
export function createHubRepository(): HubRepository {
  const env = loadWebEnv();
  const seed = seedJson as unknown as Record<string, unknown>;
  if (env.mode === "live") {
    logger.info("starting in Supabase Live Mode");
    return new SupabaseRepository({ url: env.supabaseUrl, anonKey: env.supabaseAnonKey, seed });
  }
  logger.info("starting in Demo Mode (versioned localStorage + seed/project-seed.json)");
  return new DemoRepository({ seed });
}
