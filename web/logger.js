/**
 * @file Browser logger shared by every front-end module: one run id per page load, level, module name.
 *
 * Browsers cannot write to DATA_DIR, so lines go to the developer console; send errors that the
 * team must see to the API (which logs them to DATA_DIR/logs). Debug lines appear after
 * `localStorage.setItem("LOG_LEVEL", "DEBUG")`. Each module creates one:
 * `const logger = createLogger("app");`
 */

const LEVELS = Object.freeze({ DEBUG: 10, INFO: 20, WARNING: 30, ERROR: 40 });
const RUN_ID = Math.random().toString(16).slice(2, 10);

/**
 * Read the minimum level (INFO unless LOG_LEVEL is set in localStorage).
 * @returns {number} Numeric level.
 */
function currentLevel() {
  try {
    return LEVELS[(localStorage.getItem("LOG_LEVEL") || "INFO").toUpperCase()] ?? LEVELS.INFO;
  } catch {
    return LEVELS.INFO;
  }
}

/**
 * Write one line to the browser console.
 * @param {string} level Level name, e.g. "INFO".
 * @param {string} name Logger (module) name.
 * @param {unknown[]} args Message and extra values (never secrets or personal data).
 * @returns {void}
 */
function write(level, name, args) {
  if (LEVELS[level] < currentLevel()) return;
  const prefix = `${new Date().toISOString()} ${level} [${RUN_ID}] ${name} -`;
  const sink = level === "ERROR" ? console.error : level === "WARNING" ? console.warn : console.log;
  sink(prefix, ...args);
}

/**
 * Create a module logger.
 * @param {string} name Module name shown on every line.
 * @returns {{debug: Function, info: Function, warn: Function, error: Function}} Frozen logger.
 */
export function createLogger(name) {
  return Object.freeze({
    debug: (...args) => write("DEBUG", name, args),
    info: (...args) => write("INFO", name, args),
    warn: (...args) => write("WARNING", name, args),
    error: (...args) => write("ERROR", name, args),
  });
}
