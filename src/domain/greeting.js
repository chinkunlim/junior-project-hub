/**
 * @file Domain layer: pure value objects with no I/O.
 */
import { createLogger } from "../config/logger.js";

const logger = createLogger("domain/greeting");

/**
 * Create an immutable greeting value object.
 * @param {string} userName Name typed by the user; blank falls back to "World".
 * @param {string} environment Environment the greeting is produced in.
 * @returns {{message: string, environment: string}} Frozen greeting.
 */
export function makeGreeting(userName, environment) {
  const clean = String(userName || "").trim() || "World";
  logger.debug(`greeting built for ${clean.length} characters`);
  return Object.freeze({ message: `Hello, ${clean}!`, environment });
}
