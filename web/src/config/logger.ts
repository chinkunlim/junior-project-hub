/**
 * @file Browser logger shared across frontend config, adapters, and UI modules.
 */

export interface ModuleLogger {
  readonly debug: (...args: unknown[]) => void;
  readonly info: (...args: unknown[]) => void;
  readonly warn: (...args: unknown[]) => void;
  readonly error: (...args: unknown[]) => void;
}

const LEVELS: Record<string, number> = {
  DEBUG: 10,
  INFO: 20,
  WARNING: 30,
  ERROR: 40,
};

const RUN_ID = Math.random().toString(16).slice(2, 10);

/**
 * Read active minimum log level from browser storage if available.
 * @returns Numeric log threshold.
 */
function currentLevel(): number {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem("LOG_LEVEL") : null;
    return LEVELS[(raw || "INFO").toUpperCase()] ?? LEVELS.INFO;
  } catch {
    return LEVELS.INFO;
  }
}

/**
 * Emit one formatted log entry to console without leaking secrets or PII.
 * @param level Log level key such as INFO or ERROR.
 * @param name Module logger name.
 * @param args Log message and safe metadata arguments.
 */
function writeLog(level: string, name: string, args: unknown[]): void {
  if ((LEVELS[level] ?? 20) < currentLevel()) return;
  const prefix = `${new Date().toISOString()} ${level} [${RUN_ID}] ${name} -`;
  if (level === "ERROR") {
    console.error(prefix, ...args);
    return;
  }
  if (level === "WARNING") {
    console.warn(prefix, ...args);
    return;
  }
  console.log(prefix, ...args);
}

/**
 * Create a frozen module-scoped logger instance.
 * @param name Module identifier shown on every log line.
 * @returns Frozen logger with debug, info, warn, and error methods.
 */
export function createLogger(name: string): ModuleLogger {
  return Object.freeze({
    debug: (...args: unknown[]) => writeLog("DEBUG", name, args),
    info: (...args: unknown[]) => writeLog("INFO", name, args),
    warn: (...args: unknown[]) => writeLog("WARNING", name, args),
    error: (...args: unknown[]) => writeLog("ERROR", name, args),
  });
}
