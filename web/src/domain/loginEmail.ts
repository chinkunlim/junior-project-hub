/**
 * @file Normalize student ID or email inputs for LoginGate authentication.
 */
import { createLogger } from "../config/logger.ts";

const logger = createLogger("domain/loginEmail");
export const DEFAULT_STUDENT_EMAIL_DOMAIN = "gms.ndhu.edu.tw";

/**
 * Normalize a login identifier: if no `@` is present, append `@gms.ndhu.edu.tw`.
 * @param rawInput Raw student ID or full email address entered by the user.
 * @returns Trimmed, lowercased email address (or empty string when blank).
 */
export function normalizeLoginEmail(rawInput: string): string {
  const cleaned = String(rawInput ?? "").trim().toLowerCase();
  if (!cleaned) return "";
  if (cleaned.includes("@")) return cleaned;
  logger.info("auto-completing student ID with default domain");
  return `${cleaned}@${DEFAULT_STUDENT_EMAIL_DOMAIN}`;
}
