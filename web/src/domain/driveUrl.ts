/**
 * @file Google Drive / Docs / Slides / Sheets URL preview converter and category detector.
 */
import type { ResourceCategory } from "./types.ts";

/**
 * Validate that a URL uses an explicit safe `http:` or `https:` protocol (blocking `javascript:` / `data:` XSS URIs).
 * @param rawUrl Candidate URL string.
 * @param label Field label for clear validation error message.
 * @returns Normalized safe HTTP/HTTPS URL string.
 */
export function assertSafeHttpUrl(rawUrl: string, label = "連結"): string {
  const trimmed = String(rawUrl ?? "").trim();
  if (!trimmed) throw new Error(`${label} 不可為空白，請填入有效的 http:// 或 https:// 網址。`);
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`${label} URL 格式不合法，僅允許 http:// 或 https:// 安全連結。`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`${label} URL 格式不合法，僅允許 http:// 或 https:// 安全連結。`);
  }
  return trimmed;
}

/**
 * Check whether a URL uses an explicit `http:` or `https:` protocol without throwing.
 * @param rawUrl Candidate URL string.
 * @returns True if safe HTTP/HTTPS URL.
 */
export function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    assertSafeHttpUrl(rawUrl);
    return true;
  } catch {
    return false;
  }
}

/**
 * Convert a Google Docs, Slides, Sheets, or Drive file URL into an embeddable `/preview` URL.
 * @param rawUrl Original sharing or edit URL.
 * @returns Embeddable preview URL when convertible, else original URL.
 */
export function toDriveEmbedUrl(rawUrl: string): string {
  const url = (rawUrl || "").trim();
  if (!url) return "";
  const googleDocMatch = url.match(
    /^https:\/\/docs\.google\.com\/(document|presentation|spreadsheets)\/d\/([a-zA-Z0-9_-]+)/,
  );
  if (googleDocMatch) {
    return `https://docs.google.com/${googleDocMatch[1]}/d/${googleDocMatch[2]}/preview`;
  }
  const driveFileMatch = url.match(/^https:\/\/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (driveFileMatch) {
    return `https://drive.google.com/file/d/${driveFileMatch[1]}/preview`;
  }
  const driveOpenMatch = url.match(/^https:\/\/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/);
  if (driveOpenMatch) {
    return `https://drive.google.com/file/d/${driveOpenMatch[1]}/preview`;
  }
  return url;
}

/**
 * Infer resource category from URL host and path.
 * @param rawUrl Resource URL string.
 * @returns ResourceCategory classification.
 */
export function detectResourceCategory(rawUrl: string): ResourceCategory {
  const lower = (rawUrl || "").toLowerCase();
  if (lower.includes("github.com")) return "github";
  if (lower.includes("/presentation/")) return "slides";
  if (lower.includes("/document/")) return "docs";
  if (lower.includes("/spreadsheets/")) return "sheets";
  if (lower.endsWith(".pdf")) return "pdf";
  return "other";
}
