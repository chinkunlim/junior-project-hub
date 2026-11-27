/**
 * @file Command-line entrypoint: `node src/entrypoints/cli.js Alice`.
 * Loads config, starts logging (run id, files in DATA_DIR/logs) and prints the greeting.
 */
import { pathToFileURL } from "node:url";
import { loadConfig } from "../config/index.js";
import { createLogger, setupLogging } from "../config/logger.js";
import { greetUser } from "../services/greetingService.js";

const logger = createLogger("entrypoints/cli");

/**
 * Run the CLI.
 * @param {string[]} [argv=process.argv.slice(2)] Command-line arguments (first one is the name).
 * @returns {number} Exit code.
 */
export function main(argv = process.argv.slice(2)) {
  const config = loadConfig();
  setupLogging(config);
  logger.info(`cli start args=${argv.length}`);
  console.log(greetUser(argv[0] || "World", config).message);
  logger.info("cli done exit=0");
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  process.exitCode = main();
}
