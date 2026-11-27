/**
 * @file Configuration layer: the ONLY module allowed to read process.env.
 * The project's `.env` is loaded when present; variables already set win.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createLogger } from "./logger.js";

const logger = createLogger("config");
export const PROJECT_ROOT = fileURLToPath(new URL("../..", import.meta.url));

/**
 * Read application settings from environment variables.
 * @param {Record<string, string|undefined>} [env=process.env] Environment variables to read.
 * @returns {{appEnv: string, logLevel: string, logToFile: boolean, dataDir: string}} Frozen settings object.
 */
export function loadConfig(env = process.env) {
  const envFile = path.join(PROJECT_ROOT, ".env");
  if (env === process.env && existsSync(envFile) && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(envFile);
  }
  const dataDir = (env.DATA_DIR || "").trim();
  const config = Object.freeze({
    appEnv: (env.APP_ENV || "development").trim(),
    logLevel: (env.LOG_LEVEL || "INFO").trim().toUpperCase(),
    logToFile: /^(1|true|yes|on)$/i.test((env.LOG_TO_FILE || "true").trim()),
    dataDir: dataDir ? path.resolve(PROJECT_ROOT, dataDir) : "",
  });
  logger.debug(`config loaded env=${config.appEnv} dataDir=${config.dataDir}`);
  return config;
}

/**
 * Read optional Supabase credentials for server-side CLI scripts (e.g. publish_meeting.mjs).
 * @param {Record<string, string|undefined>} [env=process.env] Environment variables map.
 * @returns {{supabaseUrl: string, serviceRoleKey: string}} Frozen Supabase script config.
 */
export function loadSupabaseScriptConfig(env = process.env) {
  loadConfig(env);
  return Object.freeze({
    supabaseUrl: (env.VITE_SUPABASE_URL || env.SUPABASE_URL || "").trim(),
    serviceRoleKey: (env.SUPABASE_SERVICE_ROLE_KEY || "").trim(),
  });
}
