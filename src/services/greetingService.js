/**
 * @file Services layer: business logic using config values and domain objects.
 */
import { createLogger } from "../config/logger.js";
import { makeGreeting } from "../domain/greeting.js";

const logger = createLogger("services/greetingService");

/**
 * Greet a user in the configured environment.
 * @param {string} userName Name of the user to greet.
 * @param {{appEnv: string}} config Settings from loadConfig().
 * @returns {{message: string, environment: string}} The greeting.
 */
export function greetUser(userName, config) {
  logger.info(`greeting env=${config.appEnv}`);
  return makeGreeting(userName, config.appEnv);
}
