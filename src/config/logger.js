/**
 * @file Logging shared by every module, built for tracing one run.
 *
 * Every line looks like
 *   2026-10-20T09:15:02.481Z INFO    [3f9a1c2e] scripts/publish_meeting - publish start
 * Console output goes to stderr (stdout stays for the program's real output). After
 * `setupLogging(config)` with `logToFile`, lines are also appended to `<DATA_DIR>/logs/app.log`
 * and WARNING and above to `errors.log` (outside the project). Uncaught errors are logged too.
 * Each module creates its own logger: `const logger = createLogger("scripts/publish_meeting");`
 */
import { appendFileSync, mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import path from "node:path";

const LEVELS = Object.freeze({ DEBUG: 10, INFO: 20, WARNING: 30, ERROR: 40, CRITICAL: 50 });
const state = { runId: "-", level: LEVELS.INFO, logDir: "" };

/**
 * Write one log line to stderr and, when configured, to the log files.
 * @param {string} level Level name, e.g. "INFO".
 * @param {string} name Logger (module) name.
 * @param {string} message Message text (never secrets or personal data).
 * @returns {void}
 */
function write(level, name, message) {
  if (LEVELS[level] < state.level) {
    return;
  }
  const line = `${new Date().toISOString()} ${level.padEnd(7)} [${state.runId}] ${name} - ${message}`;
  console.error(line);
  if (state.logDir) {
    appendFileSync(path.join(state.logDir, "app.log"), line + "\n");
    if (LEVELS[level] >= LEVELS.WARNING) {
      appendFileSync(path.join(state.logDir, "errors.log"), line + "\n");
    }
  }
}

/**
 * Create a module logger.
 * @param {string} name Module name shown on every line, e.g. "scripts/publish_meeting".
 * @returns {{debug: Function, info: Function, warn: Function, error: Function}} Frozen logger.
 */
export function createLogger(name) {
  return Object.freeze({
    debug: (message) => write("DEBUG", name, message),
    info: (message) => write("INFO", name, message),
    warn: (message) => write("WARNING", name, message),
    error: (message) => write("ERROR", name, message),
  });
}

/**
 * Configure logging once per process and start a new run id.
 * @param {{logLevel: string, logToFile: boolean, dataDir: string}} config Settings from loadConfig().
 * @returns {string} The run id written on every line of this run.
 */
export function setupLogging(config) {
  state.runId = randomUUID().slice(0, 8);
  state.level = LEVELS[config.logLevel] ?? LEVELS.INFO;
  state.logDir = config.logToFile && config.dataDir ? path.join(config.dataDir, "logs") : "";
  if (state.logDir) {
    mkdirSync(state.logDir, { recursive: true });
  }
  process.on("uncaughtExceptionMonitor", (err) => write("CRITICAL", "uncaught", err.stack || String(err)));
  write("INFO", "logger", `run started pid=${process.pid} node=${process.version} logDir=${state.logDir}`);
  return state.runId;
}
