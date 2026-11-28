/**
 * @file Helper that turns a swallowed repository-action failure (boolean result) back into a thrown error,
 * so UI forms can keep unsaved drafts when a Supabase write fails.
 */
import { createLogger } from "../config/logger.ts";

const logger = createLogger("domain/actionResult");

/**
 * Throw when a repository action reported failure.
 * @param ok Result returned by `tryAction` (true when the write succeeded).
 * @param message Error message to throw on failure.
 * @throws Error with `message` when `ok` is false.
 */
export function ensureActionSucceeded(ok: boolean, message: string): void {
  if (ok) return;
  logger.warn(`action failed: ${message}`);
  throw new Error(message);
}
